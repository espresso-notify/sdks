import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { planEntitlements, readTopDict } from '../../../src/bare/ios/plist';
import { nodeEngineIo } from '../../../src/engine/io';
import { MARK_TEXT } from '../../../src/engine/insert';
import { ownedIn, undoOwned } from '../../helpers/owned';
import { applySplices, diffFromSplices, type EditResult } from '../../../src/engine/splice';
import { undo, type UndoIo } from '../../../src/engine/undo';
import { VARIANT_NAMES, variantOf } from '../../helpers/variants';

const FILE = 'ios/HelloWorld/HelloWorld.entitlements';
/** What `expo prebuild` writes (SDK 54 and 57): an empty dict, indented by two spaces, no final line break. */
const EXPO = '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n  <dict/>\n</plist>';
const onMac = process.platform === 'darwin';
const EMPTY = { emptyDict: true };

function edit(result: EditResult, before: string): string {
  if (result.kind !== 'edit') throw new Error(`not an edit: ${result.kind} ${'why' in result ? result.why : ''}`);
  return applySplices(Buffer.from(before), result.splices).toString('utf8');
}

describe('an entitlements file that is an empty <dict/> (what expo prebuild writes) (SW2-04.9, SW2-06.1)', () => {
  it('gets a <dict> with aps-environment, at the indentation of the line, with no marker comment', () => {
    const plan = planEntitlements(EXPO, FILE, false, EMPTY);
    expect(plan.create).toBe(false);
    const after = edit(plan.result, EXPO);
    expect(readTopDict(after)?.entries.map((entry) => [entry.key, entry.value.text])).toEqual([['aps-environment', 'development']]);
    const lines = after.split('\n');
    expect(lines.slice(3, 7)).toEqual(['  <dict>', '    <key>aps-environment</key>', '    <string>development</string>', '  </dict>']);
    expect(lines[7]).toBe('</plist>');
    expect(MARK_TEXT.test(after)).toBe(false);
  });

  it('a second run is "already"', () => {
    const after = edit(planEntitlements(EXPO, FILE, false, EMPTY).result, EXPO);
    expect(planEntitlements(after, FILE, false, EMPTY).result).toMatchObject({ kind: 'already' });
  });

  it.each(['plain', ...VARIANT_NAMES] as const)('variant %s: the push key, recognised from the dict, comes out as the empty <dict/> and the bytes of the file (WNM-14)', (name) => {
    const text = variantOf(EXPO, name);
    const after = edit(planEntitlements(text, FILE, false, EMPTY).result, text);
    expect(ownedIn(FILE, after).map((o) => `${o.id}:${o.class}`)).toEqual(['entitlements-aps:generic']);
    expect(Buffer.from(undoOwned(after, FILE)).equals(Buffer.from(text))).toBe(true);
  });

  it('without the option an empty dict stays a step for the person (the bare flow never meets one)', () => {
    const plan = planEntitlements(EXPO, FILE);
    expect(plan.result.kind).toBe('manual');
  });

  it('the diff replaces the one line of <dict/>', () => {
    const result = planEntitlements(EXPO, FILE, false, EMPTY).result;
    if (result.kind !== 'edit') throw new Error('expected an edit');
    const changed = diffFromSplices(FILE, Buffer.from(EXPO), result.splices).split('\n').filter((l) => /^[+-]/.test(l) && !/^(\+\+\+|---) /.test(l));
    expect(changed.filter((l) => l.startsWith('-'))).toEqual(['-  <dict/>']);
  });

  it.each([
    ['the dict shares its line with other tags', '<plist version="1.0"><dict/></plist>\n'],
    ['two values at the top', '<plist version="1.0">\n  <dict/>\n  <dict/>\n</plist>\n'],
  ])('%s: a step for the person and no bytes', (_name, text) => {
    const plan = planEntitlements(text, FILE, false, EMPTY);
    expect(plan.result.kind).toBe('manual');
    expect('splices' in plan.result).toBe(false);
  });

  (onMac ? it : it.skip)('on macOS plutil reads the result and the key is data', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'wizard-empty-ent-'));
    try {
      const file = path.join(dir, 'a.entitlements');
      writeFileSync(file, edit(planEntitlements(EXPO, FILE, false, EMPTY).result, EXPO));
      execFileSync('plutil', ['-lint', file]);
      expect(JSON.parse(execFileSync('plutil', ['-convert', 'json', '-o', '-', file], { encoding: 'utf8' }))).toEqual({ 'aps-environment': 'development' });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('--undo over an empty-dict entitlements file (SW2-06.3)', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'wizard-empty-ent-undo-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));
  const io = (answer: 'yes' | 'no'): UndoIo => ({ ...nodeEngineIo(), cwd: dir, isTTY: answer === 'yes', out: () => undefined, err: () => undefined, confirm: async () => answer });

  it('the file goes back to the <dict/> it had on a yes; with --yes the key stays (generic) and the exit is 2', async () => {
    const file = path.join(dir, FILE);
    mkdirSync(path.dirname(file), { recursive: true });
    const after = edit(planEntitlements(EXPO, FILE, false, EMPTY).result, EXPO);
    writeFileSync(file, after);
    expect(await undo(io('no'), { yes: true, dryRun: false })).toBe(2);
    expect(readFileSync(file, 'utf8')).toBe(after);
    expect(await undo(io('yes'), { yes: false, dryRun: false })).toBe(0);
    expect(readFileSync(file, 'utf8')).toBe(EXPO);
  });
});
