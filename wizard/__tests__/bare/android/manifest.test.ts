import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PERMISSION, planManifest } from '../../../src/bare/android/manifest';
import { parse } from '../../../src/bare/ios/plist';
import { nodeEngineIo } from '../../../src/engine/io';
import { MARK_TEXT } from '../../../src/engine/insert';
import { markHash, stripMarkLines } from '../../../src/engine/marks';
import { applySplices, diffFromSplices, type EditResult } from '../../../src/engine/splice';
import { undo, type UndoIo } from '../../../src/engine/undo';
import { RN_IOS_FOUR, addedLines, onlyAddsLines, rnFixture } from '../../helpers/rn';
import { ownedIn, undoOwned } from '../../helpers/owned';
import { VARIANT_NAMES, variantOf } from '../../helpers/variants';

const FILE = 'android/app/src/main/AndroidManifest.xml';
const LINE = `<uses-permission android:name="${PERMISSION}"/>`;

function edit(result: EditResult, before: string): string {
  if (result.kind !== 'edit') throw new Error(`not an edit: ${result.kind} ${'why' in result ? result.why : ''}`);
  return applySplices(Buffer.from(before), result.splices).toString('utf8');
}

describe.each(RN_IOS_FOUR)('AndroidManifest.xml of the template %s (SW2-05.7, .8, SW2-06.1)', (version) => {
  const before = rnFixture(version, FILE);

  it('the permission goes right before <application, with the indentation of that line, and no marker comment', () => {
    const after = edit(planManifest(before, FILE), before);
    expect(addedLines(before, after)).toEqual([`    ${LINE}`]);
    const lines = after.split('\n');
    const at = lines.indexOf(`    ${LINE}`);
    expect(lines[at + 1]).toMatch(/^ {4}<application$/);
    expect(MARK_TEXT.test(after)).toBe(false);
  });

  it('a manifest of 0.2.0 (the line between marks) reads as done; only the mark lines go (WNM-15)', () => {
    const plain = edit(planManifest(before, FILE), before);
    const body = `    ${LINE}`;
    const old = plain.replace(`${body}\n`, `    <!-- @espresso-notify begin android-permission sha:${markHash(body)} -->\n${body}\n    <!-- @espresso-notify end android-permission -->\n`);
    expect(old).not.toBe(plain);
    expect(planManifest(old, FILE).kind).toBe('already');
    expect(applySplices(Buffer.from(old), stripMarkLines(old).splices).toString('utf8')).toBe(plain);
  });

  it('the diff only adds lines and the result is well-formed XML with the permission as a child of <manifest>', () => {
    const result = planManifest(before, FILE);
    if (result.kind !== 'edit') throw new Error('expected an edit');
    const changed = diffFromSplices(FILE, Buffer.from(before), result.splices).split('\n').filter((l) => /^[+-]/.test(l) && !/^(\+\+\+|---) /.test(l));
    expect(changed).toHaveLength(1);
    expect(changed.every((l) => l.startsWith('+'))).toBe(true);
    const after = edit(result, before);
    expect(onlyAddsLines(before, after)).toBe(true);
    const manifest = parse(after)?.find((e) => e.name === 'manifest');
    expect(manifest).toBeDefined();
    const names = manifest!.children.filter((c) => c.name === 'uses-permission').map((c) => /android:name="([^"]*)"/.exec(after.slice(c.start, c.openEnd))![1]);
    expect(names).toContain(PERMISSION);
  });

  it('a second run is "already"', () => {
    const after = edit(planManifest(before, FILE), before);
    expect(planManifest(after, FILE)).toMatchObject({ kind: 'already' });
  });

  it.each(['plain', ...VARIANT_NAMES] as const)('variant %s: the line, recognised from the XML (generic), comes out and gives back the bytes of the manifest', (name) => {
    const text = variantOf(before, name);
    const after = edit(planManifest(text, FILE), text);
    expect(ownedIn(FILE, after).map((o) => `${o.id}:${o.class}`)).toEqual(['android-permission:generic']);
    expect(Buffer.from(undoOwned(after, FILE)).equals(Buffer.from(text))).toBe(true);
    if (name === 'crlf') expect(after.replace(/\r\n/g, '')).not.toContain('\n');
    expect(parse(after)).not.toBeNull();
  });
});

describe('what a manifest may already have (SW2-05.7, .8)', () => {
  const manifest = (inside: string): string => `<manifest xmlns:android="http://schemas.android.com/apk/res/android">\n${inside}\n    <application android:label="x">\n    </application>\n</manifest>\n`;

  it.each([
    ['the usual order of attributes', '    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />'],
    ['another attribute first', '    <uses-permission android:maxSdkVersion="40" android:name="android.permission.POST_NOTIFICATIONS"/>'],
    ['single quotes', "    <uses-permission android:name='android.permission.POST_NOTIFICATIONS'/>"],
    ['an element that is not self-closing', '    <uses-permission android:name="android.permission.POST_NOTIFICATIONS"></uses-permission>'],
  ])('%s: "already", no bytes', (_name, line) => {
    const result = planManifest(manifest(line), FILE);
    expect(result.kind).toBe('already');
    expect('splices' in result).toBe(false);
  });

  it('a permission named only in a comment does not count', () => {
    const text = manifest(`    <!-- <uses-permission android:name="${PERMISSION}"/> -->`);
    const after = edit(planManifest(text, FILE), text);
    expect(after.match(new RegExp(`<uses-permission android:name="${PERMISSION}"/>`, 'g'))).toHaveLength(2);
    expect(ownedIn(FILE, after).map((o) => o.id)).toEqual(['android-permission']);
    expect(MARK_TEXT.test(after)).toBe(false);
  });

  it('another permission does not count', () => {
    expect(planManifest(manifest('    <uses-permission android:name="android.permission.INTERNET"/>'), FILE).kind).toBe('edit');
  });

  it('indentation with tabs is kept', () => {
    const text = '<manifest>\n\t<uses-permission android:name="android.permission.INTERNET"/>\n\t<application>\n\t</application>\n</manifest>\n';
    const added = addedLines(text, edit(planManifest(text, FILE), text));
    expect(added).toEqual([`\t${LINE}`]);
  });

  it.each([
    ['no <application', '<manifest>\n    <uses-permission android:name="android.permission.INTERNET"/>\n</manifest>\n'],
    ['two <application elements', '<manifest>\n    <application>\n    </application>\n    <application>\n    </application>\n</manifest>\n'],
    ['malformed XML (a tag that never closes)', '<manifest>\n    <application>\n</manifest>\n'],
    ['a text that is not XML', 'not a manifest'],
    ['<application in the middle of a line', '<manifest><application></application></manifest>\n'],
  ])('%s: a manual step with the line, and no bytes', (_name, text) => {
    const result = planManifest(text, FILE);
    expect(result.kind).toBe('manual');
    if (result.kind !== 'manual') return;
    expect(result.snippet).toBe(LINE);
    expect(result.file).toBe(FILE);
    expect('splices' in result).toBe(false);
  });

  it('a line the person edited is the person\'s: read as done and not recognised by --undo; a line taken out is added again (WNM-05, WNM-12)', () => {
    const before = rnFixture('0.79.7', FILE);
    const after = edit(planManifest(before, FILE), before);
    const edited = after.replace(LINE, `${LINE} <!-- mine -->`);
    expect(planManifest(edited, FILE)).toMatchObject({ kind: 'already' }); // the permission is declared: nothing to add
    expect(ownedIn(FILE, edited)).toEqual([]);
    expect(planManifest(after.replace(`    ${LINE}\n`, ''), FILE).kind).toBe('edit');
  });
});

describe('--undo over the manifest (SW2-06.3)', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'wizard-manifest-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));
  const io = (answer: 'yes' | 'no' = 'no'): UndoIo => ({ ...nodeEngineIo(), cwd: dir, isTTY: answer === 'yes', out: () => undefined, err: () => undefined, confirm: async () => answer });

  it.each(RN_IOS_FOUR)('%s: on a yes the manifest goes back to the bytes it had', async (version) => {
    const before = rnFixture(version, FILE);
    const file = path.join(dir, FILE);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, edit(planManifest(before, FILE), before));
    expect(await undo(io('yes'), { yes: false, dryRun: false })).toBe(0);
    expect(existsSync(file)).toBe(true);
    expect(readFileSync(file, 'utf8')).toBe(before);
  });

  it('with --yes the permission stays (a person writes it too), is listed, and the exit is 2 (WNM-10)', async () => {
    const before = rnFixture('0.87.1', FILE);
    const file = path.join(dir, FILE);
    mkdirSync(path.dirname(file), { recursive: true });
    const after = edit(planManifest(before, FILE), before);
    writeFileSync(file, after);
    const out: string[] = [];
    expect(await undo({ ...io(), out: (line: string) => out.push(line) }, { yes: true, dryRun: false })).toBe(2);
    expect(readFileSync(file, 'utf8')).toBe(after);
    expect(out.join('\n')).toContain(LINE);
  });
});
