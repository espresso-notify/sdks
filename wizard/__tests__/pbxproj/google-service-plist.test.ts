import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { planEntitlementsLink } from '../../src/bare/ios/pbxproj/entitlements-edit';
import { GOOGLE_PLIST, planGoogleServiceLink } from '../../src/bare/ios/pbxproj/google-service-plist';
import { objectId } from '../../src/bare/ios/pbxproj/ids';
import { entryOf, objectsOf, scan, stringOf, stringsOf } from '../../src/bare/ios/pbxproj/scanner';
import { pbxprojUndoHandler, undoItemFor } from '../../src/bare/ios/pbxproj/undo';
import { nodeEngineIo } from '../../src/engine/io';
import { applySplices, diffFromSplices, type EditResult } from '../../src/engine/splice';
import { registerUndoHandler, undo, type UndoIo } from '../../src/engine/undo';
import { RN_APP, RN_IOS_FOUR, onlyAddsLines, rnFixture } from '../helpers/rn';
import { VARIANT_NAMES, variantOf } from '../helpers/variants';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const xcode = require('xcode') as { project(file: string): { parseSync(): { hash: { project: { objects: Record<string, Record<string, Record<string, unknown>>> } } } } };

const FILE = `ios/${RN_APP}.xcodeproj/project.pbxproj`;
const FULL = `${RN_APP}/${GOOGLE_PLIST}`;
const REF = objectId('PBXFileReference', FULL);
const BUILD = objectId('PBXBuildFile', FULL);
const pbx = (version: (typeof RN_IOS_FOUR)[number]): string => rnFixture(version, `ios/${RN_APP}.xcodeproj/project.pbxproj`);

const link = (text: string, present = true) => planGoogleServiceLink(text, { appName: RN_APP, file: FILE, present });
function edit(result: EditResult, before: string): string {
  if (result.kind !== 'edit') throw new Error(`not an edit: ${result.kind} ${'why' in result ? result.why : ''}`);
  return applySplices(Buffer.from(before), result.splices).toString('utf8');
}

function oracle(text: string): { files: string[]; buildFileRef: unknown; refPath: unknown } {
  const dir = mkdtempSync(path.join(tmpdir(), 'wizard-xcode-oracle-'));
  try {
    const file = path.join(dir, 'project.pbxproj');
    writeFileSync(file, text);
    const objects = xcode.project(file).parseSync().hash.project.objects;
    const target = Object.values(objects.PBXNativeTarget).find((t) => typeof t === 'object' && String(t.name).replace(/"/g, '') === RN_APP) as { buildPhases: { value: string }[] };
    const phase = target.buildPhases.map((p) => objects.PBXResourcesBuildPhase[p.value]).find(Boolean) as { files: { value: string }[] };
    const build = objects.PBXBuildFile[BUILD] as { fileRef?: string } | undefined;
    const ref = objects.PBXFileReference[REF] as { path?: string } | undefined;
    return { files: phase.files.map((f) => f.value), buildFileRef: build?.fileRef, refPath: ref?.path };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe.each(RN_IOS_FOUR)('template %s: GoogleService-Info.plist in the Xcode project (SW2-05.9)', (version) => {
  const before = pbx(version);

  it('adds the file reference, the build file, the child of the group and the item of the Resources phase of the app target', () => {
    const result = link(before);
    if (result.kind !== 'edit') throw new Error(`expected an edit, got ${result.kind}`);
    expect(result.splices).toHaveLength(4);
    const after = edit(result, before);
    const project = scan(after);
    expect(project.byId.get(REF)).toMatchObject({ isa: 'PBXFileReference' });
    expect(stringOf(entryOf(project.byId.get(REF)!.dict, 'lastKnownFileType')?.value)).toBe('text.plist.xml');
    expect(stringOf(entryOf(project.byId.get(BUILD)!.dict, 'fileRef')?.value)).toBe(REF);
    const groups = objectsOf(project, 'PBXGroup').filter((g) => stringsOf(entryOf(g.dict, 'children')?.value).includes(REF));
    expect(groups.map((g) => stringOf(entryOf(g.dict, 'name')?.value))).toEqual([RN_APP]);
    const phases = objectsOf(project, 'PBXResourcesBuildPhase').filter((p) => stringsOf(entryOf(p.dict, 'files')?.value).includes(BUILD));
    expect(phases).toHaveLength(1);
    const target = objectsOf(project, 'PBXNativeTarget').find((t) => stringOf(entryOf(t.dict, 'name')?.value) === RN_APP)!;
    expect(stringsOf(entryOf(target.dict, 'buildPhases')?.value)).toContain(phases[0].id);
  });

  it('the diff only adds lines, four of them', () => {
    const result = link(before);
    if (result.kind !== 'edit') throw new Error('expected an edit');
    const changed = diffFromSplices(FILE, Buffer.from(before), result.splices).split('\n').filter((l) => /^[+-]/.test(l) && !/^(\+\+\+|---) /.test(l));
    expect(changed).toHaveLength(4);
    expect(changed.every((l) => l.startsWith('+'))).toBe(true);
    expect(onlyAddsLines(before, edit(result, before))).toBe(true);
  });

  it('the oracle xcode sees the file in the Resources phase of the app target', () => {
    expect(oracle(before).files).not.toContain(BUILD);
    const after = oracle(edit(link(before), before));
    expect(after.files).toContain(BUILD);
    expect(after.buildFileRef).toBe(REF);
    expect(String(after.refPath).replace(/"/g, '')).toBe(FULL);
  });

  it('without the plist in the app nothing changes', () => {
    const result = link(before, false);
    expect(result.kind).toBe('already');
    expect('splices' in result).toBe(false);
  });

  it('a second run is "already"', () => {
    expect(link(edit(link(before), before)).kind).toBe('already');
  });

  it('works next to the entitlements link, and each is undone on its own', () => {
    const withEntitlements = planEntitlementsLink(before, RN_APP, FILE);
    if (withEntitlements.kind !== 'edit') throw new Error('expected an edit');
    const one = applySplices(Buffer.from(before), withEntitlements.splices).toString('utf8');
    const both = edit(link(one), one);
    const item = undoItemFor(both, FILE, FILE)!;
    expect(item.manual).toEqual([]);
    expect(item.asks).toEqual([]);
    expect(applySplices(Buffer.from(both), item.auto).toString('utf8')).toBe(before);
  });

  it.each(VARIANT_NAMES)('variant %s: the same four lines, in the line ending of the file', (name) => {
    const text = variantOf(before, name);
    const after = edit(link(text), text);
    const plain = edit(link(before), before);
    expect(after.replace(/\r\n/g, '\n').replace(/^﻿/, '')).toBe(name === 'no-final-newline' ? plain.replace(/\n$/, '') : plain);
    expect(link(after).kind).toBe('already');
  });

  it('a reference the person made in Xcode is reused: only the build file and the phase item are added', () => {
    const plain = edit(link(before), before);
    // turn the wizard's reference into the person's: another id, same fields
    const theirs = plain.replace(new RegExp(REF, 'g'), 'AAAAAAAA1A68108700A75B9A').replace(new RegExp(`${BUILD}[^\\n]*\\n`, 'g'), '').replace(/(\t+)([0-9A-F]{24}) \/\* GoogleService-Info.plist in Resources \*\/,\n/g, '');
    const result = link(theirs);
    if (result.kind !== 'edit') throw new Error(`expected an edit, got ${result.kind}`);
    expect(result.splices).toHaveLength(2);
    const after = edit(result, theirs);
    expect(after.match(/GoogleService-Info\.plist \*\/ = \{isa = PBXFileReference/g)).toHaveLength(1);
    expect(after).toContain('fileRef = AAAAAAAA1A68108700A75B9A');
  });

  it('a structure without a Resources phase, or that the reader does not know, is a step for the person and no bytes', () => {
    const broken: Record<string, string> = {
      'no Resources phase': before.replace(/PBXResourcesBuildPhase/g, 'PBXCopyFilesBuildPhase'),
      'no application target': before.replace(/com\.apple\.product-type\.application/g, 'com.apple.product-type.tool'),
      truncated: before.slice(0, Math.floor(before.length / 2)),
      empty: '',
      garbage: 'not a project',
    };
    for (const [name, text] of Object.entries(broken)) {
      const result = link(text);
      expect({ name, kind: result.kind }).toEqual({ name, kind: 'manual' });
      expect('splices' in result).toBe(false);
      if (result.kind === 'manual') expect(result.snippet).toContain(GOOGLE_PLIST);
    }
  });
});

describe('--undo takes the plist out of the project and never deletes the plist (SW2-05.9, SW2-06.13)', () => {
  let unregister: () => void;
  let dir: string;
  beforeAll(() => {
    unregister = registerUndoHandler(pbxprojUndoHandler);
  });
  afterAll(() => unregister());
  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'wizard-pbx-plist-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));
  const io = (): UndoIo => ({ ...nodeEngineIo(), cwd: dir, isTTY: false, out: () => undefined, err: () => undefined, confirm: async () => 'no' });

  it.each(RN_IOS_FOUR)('%s: the inverse removes only the four objects and gives back the bytes of before', async (version) => {
    const before = pbx(version);
    const after = edit(link(before), before);
    const item = undoItemFor(after, FILE, FILE)!;
    expect(item.auto).toHaveLength(4);
    expect(item.asks).toEqual([]);
    expect(applySplices(Buffer.from(after), item.auto).toString('utf8')).toBe(before);

    const project = path.join(dir, FILE);
    mkdirSync(path.dirname(project), { recursive: true });
    writeFileSync(project, after);
    const plist = path.join(dir, 'ios', RN_APP, GOOGLE_PLIST);
    mkdirSync(path.dirname(plist), { recursive: true });
    writeFileSync(plist, '<?xml version="1.0"?>\n<plist version="1.0"><dict/></plist>\n');
    expect(await undo(io(), { yes: true, dryRun: false })).toBe(0);
    expect(readFileSync(project, 'utf8')).toBe(before);
    expect(existsSync(plist)).toBe(true);
    expect(readFileSync(plist, 'utf8')).toContain('<dict/>');
  });

  it('an object that was changed is asked about, and the plist stays either way', async () => {
    const before = pbx('0.80.3');
    const after = edit(link(before), before);
    const changed = after.replace(/(C0FFEE01[0-9A-F]{16} \/\* GoogleService-Info\.plist \*\/ = \{[^\n]*)lastKnownFileType = text\.plist\.xml;/, '$1lastKnownFileType = text;');
    expect(changed).not.toBe(after);
    const item = undoItemFor(changed, FILE, FILE)!;
    expect(item.auto).toEqual([]);
    expect(item.asks).toHaveLength(1);
    const project = path.join(dir, FILE);
    mkdirSync(path.dirname(project), { recursive: true });
    writeFileSync(project, changed);
    expect(await undo(io(), { yes: true, dryRun: false })).toBe(2);
    expect(readFileSync(project, 'utf8')).toBe(changed);
  });
});
