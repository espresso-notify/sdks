import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { planEntitlements, planInfoPlist, readTopDict } from '../../../src/bare/ios/plist';
import { nodeEngineIo } from '../../../src/engine/io';
import { findBlocks, parseCreatedHeader } from '../../../src/engine/marks';
import { removeBlocks } from '../../../src/engine/markers';
import { applySplices, diffFromSplices, type EditResult } from '../../../src/engine/splice';
import { undo, type UndoIo } from '../../../src/engine/undo';
import { RN_APP, RN_IOS_FOUR, addedLines, onlyAddsLines, rnFixture } from '../../helpers/rn';
import { VARIANT_NAMES, variantOf, type VariantName } from '../../helpers/variants';

const INFO = `ios/${RN_APP}/Info.plist`;
const ENT = `${RN_APP}/${RN_APP}.entitlements`;
const onMac = process.platform === 'darwin';

function edit(result: EditResult, before: string): string {
  if (result.kind !== 'edit') throw new Error(`not an edit: ${result.kind} ${'why' in result ? result.why : ''}`);
  return applySplices(Buffer.from(before), result.splices).toString('utf8');
}

/** The values of the array of `UIBackgroundModes`, read back from the text. */
function modesOf(text: string): string[] | null {
  const found = readTopDict(text)?.entries.find((entry) => entry.key === 'UIBackgroundModes');
  return found ? found.value.children.map((child) => child.text) : null;
}

function plutil(text: string, name: string): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'wizard-plutil-'));
  try {
    const file = path.join(dir, name);
    writeFileSync(file, text);
    execFileSync('plutil', ['-lint', file]);
    return execFileSync('plutil', ['-convert', 'json', '-o', '-', file], { encoding: 'utf8' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const withBgModes = (text: string, ...modes: string[]): string =>
  text.replace('</dict>\n</plist>', `\t<key>UIBackgroundModes</key>\n\t<array>\n${modes.map((mode) => `\t\t<string>${mode}</string>\n`).join('')}\t</array>\n</dict>\n</plist>`);

describe('Info.plist: remote-notification in UIBackgroundModes (SW2-05.3, SW2-06.1)', () => {
  describe.each(RN_IOS_FOUR)('template %s', (version) => {
    const before = rnFixture(version, INFO);

    it('adds the key and the array, indented with the tabs of the file, inside the marks of plist-bg-modes', () => {
      const after = edit(planInfoPlist(before, INFO), before);
      expect(addedLines(before, after)).toEqual([
        '\t<!-- @espresso-notify begin plist-bg-modes sha:' + /sha:([0-9a-f]{12})/.exec(after)![1] + ' -->',
        '\t<key>UIBackgroundModes</key>',
        '\t<array>',
        '\t\t<string>remote-notification</string>',
        '\t</array>',
        '\t<!-- @espresso-notify end plist-bg-modes -->',
      ]);
      expect(modesOf(after)).toEqual(['remote-notification']);
    });

    it('the diff has only added lines', () => {
      const result = planInfoPlist(before, INFO);
      if (result.kind !== 'edit') throw new Error('expected an edit');
      const diff = diffFromSplices(INFO, Buffer.from(before), result.splices);
      const changed = diff.split('\n').filter((line) => /^[+-]/.test(line) && !/^(\+\+\+|---) /.test(line));
      expect(changed.length).toBeGreaterThan(0);
      expect(changed.every((line) => line.startsWith('+'))).toBe(true);
      expect(onlyAddsLines(before, edit(result, before))).toBe(true);
    });

    it('a second run finds the mode and writes nothing', () => {
      const after = edit(planInfoPlist(before, INFO), before);
      expect(planInfoPlist(after, INFO)).toEqual({ kind: 'already', why: expect.stringContaining('already has remote-notification') });
    });

    it('an existing array gets one <string> and nothing else', () => {
      const withArray = withBgModes(before, 'fetch');
      const after = edit(planInfoPlist(withArray, INFO), withArray);
      expect(addedLines(withArray, after).filter((line) => !line.includes('@espresso-notify'))).toEqual(['\t\t<string>remote-notification</string>']);
      expect(modesOf(after)).toEqual(['fetch', 'remote-notification']);
    });

    it('an array that already lists the mode is "already", also with other modes around it', () => {
      expect(planInfoPlist(withBgModes(before, 'fetch', 'remote-notification'), INFO).kind).toBe('already');
    });

    it('a key written inside an XML comment is not the key', () => {
      const commented = before.replace(
        '<dict>\n',
        '<dict>\n\t<!-- <key>UIBackgroundModes</key><array><string>remote-notification</string></array> -->\n',
      );
      const after = edit(planInfoPlist(commented, INFO), commented);
      expect(modesOf(after)).toEqual(['remote-notification']);
    });

    it.each(VARIANT_NAMES)('variant %s: the edit is still only added lines, in the line ending of the file', (name: VariantName) => {
      const text = variantOf(before, name);
      const after = edit(planInfoPlist(text, INFO), text);
      const plain = edit(planInfoPlist(before, INFO), before);
      expect(after.replace(/\r?\n/g, '\n').replace(/^﻿/, '')).toBe(name === 'no-final-newline' ? plain.replace(/\n$/, '') : plain);
      if (name === 'crlf') expect(after.replace(/\r\n/g, '')).not.toContain('\n');
      if (name === 'bom') expect(after.startsWith('﻿')).toBe(true);
      if (name === 'no-final-newline') expect(after.endsWith('\n')).toBe(false);
    });

    it('a file indented with spaces gets spaces', () => {
      const spaces = before.replace(/^\t+/gm, (tabs) => '    '.repeat(tabs.length));
      const after = edit(planInfoPlist(spaces, INFO), spaces);
      expect(addedLines(spaces, after)).toContain('    <key>UIBackgroundModes</key>');
      expect(addedLines(spaces, after)).toContain('        <string>remote-notification</string>');
    });

    it('the result reads back as a well formed list with the other keys as they were', () => {
      const after = edit(planInfoPlist(before, INFO), before);
      expect(readTopDict(after)?.entries.map((entry) => entry.key)).toEqual([...readTopDict(before)!.entries.map((entry) => entry.key), 'UIBackgroundModes']);
    });

    (onMac ? it : it.skip)('on macOS plutil reads it: the comments of the marks are not data (E11)', () => {
      const after = edit(planInfoPlist(before, INFO), before);
      const asJson = JSON.parse(plutil(after, 'Info.plist')) as Record<string, unknown>;
      expect(asJson.UIBackgroundModes).toEqual(['remote-notification']);
      const original = JSON.parse(plutil(before, 'Info.plist')) as Record<string, unknown>;
      expect({ ...asJson, UIBackgroundModes: undefined }).toEqual({ ...original, UIBackgroundModes: undefined });
    });

    it.each(['plain', ...VARIANT_NAMES] as const)('undo, variant %s: removeBlocks gives back the bytes of before', (name) => {
      const text = variantOf(before, name);
      for (const start of [text, withBgModes(text.replace(/\r\n/g, '\n'), 'fetch')]) {
        if (name === 'crlf' && start !== text) continue;
        const after = edit(planInfoPlist(start, INFO), start);
        const { blocks, malformed } = findBlocks(after);
        expect(malformed).toEqual([]);
        expect(blocks.map((block) => block.tag)).toEqual(['plist-bg-modes']);
        const { splices, edited } = removeBlocks(after, blocks);
        expect(edited).toEqual([]);
        expect(applySplices(Buffer.from(after), splices).equals(Buffer.from(start))).toBe(true);
      }
    });
  });

  it('a structure the wizard does not know is a manual step and no bytes: not a plist, UIBackgroundModes that is not an array, an array of numbers', () => {
    const base = rnFixture('0.79.7', INFO);
    for (const broken of [
      'not a plist at all',
      base.replace('</plist>', ''),
      base.replace('</dict>\n</plist>', '\t<key>UIBackgroundModes</key>\n\t<string>fetch</string>\n</dict>\n</plist>'),
      base.replace('</dict>\n</plist>', '\t<key>UIBackgroundModes</key>\n\t<array><string>fetch</string></array>\n</dict>\n</plist>'),
      base.replace('<false/>\n</dict>\n</plist>', '<false/></dict>\n</plist>'),
    ]) {
      const result = planInfoPlist(broken, INFO);
      expect(result.kind).toBe('manual');
      if (result.kind === 'manual') {
        expect(result.file).toBe(INFO);
        expect(result.snippet).toContain('remote-notification');
      }
    }
  });
});

describe('the entitlements file: aps-environment (SW2-05.3, SW2-06.2)', () => {
  it('a new file is created from the model with aps-environment set to development and the created header', () => {
    const plan = planEntitlements(null, ENT);
    expect(plan.create).toBe(true);
    const text = edit(plan.result, '');
    expect(text).toContain('\t<key>aps-environment</key>\n\t<string>development</string>\n');
    expect(readTopDict(text)?.entries.map((entry) => [entry.key, entry.value.text])).toEqual([['aps-environment', 'development']]);
    const header = parseCreatedHeader(text);
    expect(header).toMatchObject({ dir: 'existing', intact: true });
    expect(text.indexOf('<!DOCTYPE')).toBeLessThan(header!.start);
    expect(header!.end).toBeLessThanOrEqual(text.indexOf('<plist'));
    expect(parseCreatedHeader(edit(planEntitlements(null, ENT, true).result, ''))).toMatchObject({ dir: 'new', intact: true });
  });

  it('a file that is there and lacks the key receives it, in the marks of entitlements-aps, with its own indentation', () => {
    const existing = '<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0">\n<dict>\n  <key>com.apple.security.application-groups</key>\n  <array/>\n</dict>\n</plist>\n';
    const plan = planEntitlements(existing, ENT);
    expect(plan.create).toBe(false);
    const after = edit(plan.result, existing);
    expect(addedLines(existing, after).filter((line) => !line.includes('@espresso-notify'))).toEqual(['  <key>aps-environment</key>', '  <string>development</string>']);
    expect(onlyAddsLines(existing, after)).toBe(true);
    expect(planEntitlements(after, ENT).result.kind).toBe('already');
  });

  it('a file that has the key with any value is left as it is, and a key inside a comment does not count', () => {
    const production = '<plist version="1.0">\n<dict>\n\t<key>aps-environment</key>\n\t<string>production</string>\n</dict>\n</plist>\n';
    expect(planEntitlements(production, ENT).result.kind).toBe('already');
    const commented = '<plist version="1.0">\n<dict>\n\t<!-- <key>aps-environment</key><string>development</string> -->\n</dict>\n</plist>\n';
    expect(planEntitlements(commented, ENT).result.kind).toBe('edit');
  });

  it('an unexpected structure is a manual step with the lines to add, and no bytes', () => {
    for (const odd of ['<plist version="1.0">\n<dict/>\n</plist>\n', 'garbage', '<plist><array/></plist>\n']) {
      const plan = planEntitlements(odd, ENT);
      expect(plan.create).toBe(false);
      expect(plan.result.kind).toBe('manual');
      if (plan.result.kind === 'manual') expect(plan.result.snippet).toContain('<key>aps-environment</key>');
    }
  });

  it.each(['plain', ...VARIANT_NAMES] as const)('variant %s of an existing file: only added lines, and undo gives back the bytes', (name) => {
    const existing = variantOf('<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0">\n<dict>\n\t<key>keychain-access-groups</key>\n\t<array/>\n</dict>\n</plist>\n', name);
    const after = edit(planEntitlements(existing, ENT).result, existing);
    expect(onlyAddsLines(existing, after)).toBe(true);
    const { splices } = removeBlocks(after, findBlocks(after).blocks);
    expect(applySplices(Buffer.from(after), splices).equals(Buffer.from(existing))).toBe(true);
  });

  (onMac ? it : it.skip)('on macOS plutil reads the created file and the edited one (E11)', () => {
    const created = edit(planEntitlements(null, ENT).result, '');
    expect(JSON.parse(plutil(created, 'x.entitlements'))).toEqual({ 'aps-environment': 'development' });
    const existing = '<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0">\n<dict>\n\t<key>keychain-access-groups</key>\n\t<array/>\n</dict>\n</plist>\n';
    expect(JSON.parse(plutil(edit(planEntitlements(existing, ENT).result, existing), 'y.entitlements'))).toEqual({ 'keychain-access-groups': [], 'aps-environment': 'development' });
  });
});

describe('--undo over the property lists (SW2-06.3, .4)', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'wizard-plist-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const io = (): UndoIo => ({ ...nodeEngineIo(), cwd: dir, isTTY: false, out: () => undefined, err: () => undefined, confirm: async () => 'no' });
  const put = (rel: string, text: string): string => {
    const file = path.join(dir, rel);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, text);
    return file;
  };

  it.each(RN_IOS_FOUR)('%s: the Info.plist and the created entitlements go back to what they were, the entitlements file with an equal hash', async (version) => {
    const before = rnFixture(version, INFO);
    const infoFile = put(INFO, edit(planInfoPlist(before, INFO), before));
    const entFile = put(`ios/${ENT}`, edit(planEntitlements(null, ENT).result, ''));
    expect(await undo(io(), { yes: true, dryRun: false })).toBe(0);
    expect(readFileSync(infoFile, 'utf8')).toBe(before);
    expect(existsSync(entFile)).toBe(false);
  });

  it('a list that Xcode saved again without the comments has no mark, and nothing is removed from it', async () => {
    const before = rnFixture('0.79.7', INFO);
    const rewritten = edit(planInfoPlist(before, INFO), before).replace(/^[ \t]*<!--.*-->\n/gm, '');
    const infoFile = put(INFO, rewritten);
    expect(await undo(io(), { yes: true, dryRun: false })).toBe(1);
    expect(readFileSync(infoFile, 'utf8')).toBe(rewritten);
  });

  it('an entitlements file that Xcode saved again without the header is not deleted', async () => {
    const created = edit(planEntitlements(null, ENT).result, '');
    const entFile = put(`ios/${ENT}`, created.replace(/^<!-- @espresso-notify created.*-->\n/m, ''));
    expect(await undo(io(), { yes: true, dryRun: false })).toBe(1);
    expect(existsSync(entFile)).toBe(true);
  });

  it('a created entitlements file that the person edited stays, and the exit is 2 when nobody can answer', async () => {
    const entFile = put(`ios/${ENT}`, `${edit(planEntitlements(null, ENT).result, '')}<!-- mine -->\n`);
    expect(await undo(io(), { yes: true, dryRun: false })).toBe(2);
    expect(existsSync(entFile)).toBe(true);
  });
});
