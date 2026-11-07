import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { planEntitlementsLink } from '../../src/bare/ios/pbxproj/entitlements-edit';
import { ESPRESSO_ID_PREFIX, objectId } from '../../src/bare/ios/pbxproj/ids';
import { scan, entryOf, stringOf, stringsOf, objectsOf } from '../../src/bare/ios/pbxproj/scanner';
import { pbxprojUndoHandler, undoItemFor } from '../../src/bare/ios/pbxproj/undo';
import { nodeEngineIo } from '../../src/engine/io';
import { applySplices, diffFromSplices } from '../../src/engine/splice';
import { registerUndoHandler, undo, type UndoIo } from '../../src/engine/undo';
import { RN_APP, RN_IOS_FOUR, onlyAddsLines, rnFixture } from '../helpers/rn';
import { VARIANT_NAMES, variantOf } from '../helpers/variants';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const xcode = require('xcode') as { project(file: string): { parseSync(): { hash: { project: { objects: Record<string, Record<string, Record<string, unknown>>> } } } } };

const FILE = `ios/${RN_APP}.xcodeproj/project.pbxproj`;
const PATH = `${RN_APP}/${RN_APP}.entitlements`;
const REF = objectId('PBXFileReference', PATH);
const onMac = process.platform === 'darwin';
const pbx = (version: (typeof RN_IOS_FOUR)[number]): string => rnFixture(version, `ios/${RN_APP}.xcodeproj/project.pbxproj`);

function link(text: string) {
  return planEntitlementsLink(text, RN_APP, FILE);
}
function applied(text: string): { after: string; plan: ReturnType<typeof link> & { kind: 'edit' } } {
  const plan = link(text);
  if (plan.kind !== 'edit') throw new Error(`not an edit: ${plan.kind} ${plan.why}`);
  return { after: applySplices(Buffer.from(text), plan.splices).toString('utf8'), plan };
}

/** The app target, the settings of its configurations, as the oracle `xcode` reads them. */
function oracleSettings(text: string): { config: string; entitlements: unknown }[] {
  const dir = mkdtempSync(path.join(tmpdir(), 'wizard-xcode-oracle-'));
  try {
    const file = path.join(dir, 'project.pbxproj');
    writeFileSync(file, text);
    const objects = xcode.project(file).parseSync().hash.project.objects;
    const target = Object.values(objects.PBXNativeTarget).find((t) => typeof t === 'object' && String(t.name).replace(/"/g, '') === RN_APP) as { buildConfigurationList: string };
    const list = objects.XCConfigurationList[target.buildConfigurationList] as { buildConfigurations: { value: string }[] };
    return list.buildConfigurations.map((c) => {
      const config = objects.XCBuildConfiguration[c.value] as { name: string; buildSettings: Record<string, unknown> };
      return { config: String(config.name).replace(/"/g, ''), entitlements: typeof config.buildSettings.CODE_SIGN_ENTITLEMENTS === 'string' ? String(config.buildSettings.CODE_SIGN_ENTITLEMENTS).replace(/"/g, '') : undefined };
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function buildSettings(text: string, configuration: 'Debug' | 'Release'): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'wizard-xcodebuild-'));
  try {
    mkdirSync(path.join(dir, `${RN_APP}.xcodeproj`));
    writeFileSync(path.join(dir, `${RN_APP}.xcodeproj`, 'project.pbxproj'), text);
    return execFileSync('xcodebuild', ['-project', path.join(dir, `${RN_APP}.xcodeproj`), '-target', RN_APP, '-configuration', configuration, '-showBuildSettings'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe.each(RN_IOS_FOUR)('template %s: entitlements in the Xcode project (SW2-05.3, .4)', (version) => {
  const before = pbx(version);

  it('makes four insertions, only in the app target (not Pods, not the tests), in both configurations', () => {
    const { after, plan } = applied(before);
    expect(plan.splices).toHaveLength(4);
    expect(plan.entitlements).toBe(PATH);
    const project = scan(after);
    expect(project.byId.get(REF)).toMatchObject({ isa: 'PBXFileReference' });
    const groups = objectsOf(project, 'PBXGroup').filter((g) => stringsOf(entryOf(g.dict, 'children')?.value).includes(REF));
    expect(groups).toHaveLength(1);
    expect(stringOf(entryOf(groups[0].dict, 'name')?.value)).toBe(RN_APP);
    expect(after.match(/CODE_SIGN_ENTITLEMENTS/g)).toHaveLength(2);
    expect(after.match(new RegExp(ESPRESSO_ID_PREFIX, 'g'))).toHaveLength(2); // the object line and the group item name the id; the settings do not
    // every configuration that got the setting belongs to the list of the app target
    const target = objectsOf(project, 'PBXNativeTarget').find((t) => stringOf(entryOf(t.dict, 'name')?.value) === RN_APP)!;
    const list = project.byId.get(stringOf(entryOf(target.dict, 'buildConfigurationList')?.value) ?? '')!;
    const own = stringsOf(entryOf(list.dict, 'buildConfigurations')?.value);
    const withSetting = objectsOf(project, 'XCBuildConfiguration').filter((c) => /CODE_SIGN_ENTITLEMENTS/.test(after.slice(c.entry.start, c.entry.end)));
    expect(withSetting.map((c) => c.id).sort()).toEqual([...own].sort());
  });

  it('the diff has only added lines, and the file reference sits in the order of the ids', () => {
    const { after, plan } = applied(before);
    const diff = diffFromSplices(FILE, Buffer.from(before), plan.splices);
    const changed = diff.split('\n').filter((line) => /^[+-]/.test(line) && !/^(\+\+\+|---) /.test(line));
    expect(changed.every((line) => line.startsWith('+'))).toBe(true);
    expect(changed).toHaveLength(4);
    expect(onlyAddsLines(before, after)).toBe(true);
    const refs = objectsOf(scan(after), 'PBXFileReference').map((o) => o.id);
    expect(refs).toEqual([...refs].sort());
  });

  it('the oracle xcode reads the result: the file reference and CODE_SIGN_ENTITLEMENTS in both configurations', () => {
    const { after } = applied(before);
    expect(oracleSettings(before).map((c) => c.entitlements)).toEqual([undefined, undefined]);
    expect(oracleSettings(after)).toEqual([
      { config: 'Debug', entitlements: PATH },
      { config: 'Release', entitlements: PATH },
    ]);
  });

  (onMac ? it : it.skip)('on macOS xcodebuild -showBuildSettings shows the path in both configurations, and not before', () => {
    const { after } = applied(before);
    for (const configuration of ['Debug', 'Release'] as const) {
      expect(buildSettings(before, configuration)).not.toContain('CODE_SIGN_ENTITLEMENTS');
      expect(buildSettings(after, configuration)).toMatch(new RegExp(`CODE_SIGN_ENTITLEMENTS = ${PATH}\\n`));
    }
  });

  it('a second run inserts nothing', () => {
    const { after } = applied(before);
    const again = link(after);
    expect(again).toMatchObject({ kind: 'already', entitlements: PATH, existing: false });
  });

  it('a target that already points at another entitlements file is not changed, and the answer names that file', () => {
    const other = before.replace(/(\t\t\t\tCODE_SIGN_IDENTITY|\t\t\t\tCLANG_ENABLE_MODULES = YES;)/g, (m, g: string) => (g.includes('CLANG_ENABLE_MODULES') ? `${g}\n\t\t\t\tCODE_SIGN_ENTITLEMENTS = Other/Other.entitlements;` : m));
    expect(other).toContain('Other/Other.entitlements');
    const plan = link(other);
    expect(plan).toMatchObject({ kind: 'already', entitlements: 'Other/Other.entitlements', existing: true });
    expect('splices' in plan).toBe(false);
  });

  it.each(VARIANT_NAMES)('variant %s: the same four lines, in the line ending of the file', (name) => {
    const text = variantOf(before, name);
    const { after } = applied(text);
    const plain = applied(before).after;
    expect(after.replace(/\r\n/g, '\n').replace(/^﻿/, '')).toBe(name === 'no-final-newline' ? plain.replace(/\n$/, '') : plain);
    if (name === 'crlf') expect(after.replace(/\r\n/g, '')).not.toContain('\n');
    expect(link(after).kind).toBe('already');
  });

  it('a structure the reader does not recognize is a step for the person and no bytes', () => {
    const broken: Record<string, string> = {
      'no application target': before.replace(/com\.apple\.product-type\.application/g, 'com.apple.product-type.tool'),
      'no list of configurations': before.replace(/buildConfigurationList = [0-9A-F]{24} \/\* Build configuration list for PBXNativeTarget "HelloWorld" \*\//, 'buildConfigurationList = 000000000000000000000000 /* x */'),
      'no group of the app': before.replace(/INFOPLIST_FILE = [^;]+;/g, 'INFOPLIST_FILE = Missing/Info.plist;').replace(/name = HelloWorld;/, 'name = Else;'),
      truncated: before.slice(0, Math.floor(before.length / 2)),
      empty: '',
      garbage: 'this is not a project',
    };
    for (const [name, text] of Object.entries(broken)) {
      const plan = link(text);
      expect({ name, kind: plan.kind }).toEqual({ name, kind: 'manual' });
      if (plan.kind === 'manual') {
        expect(plan.file).toBe(FILE);
        expect(plan.snippet).toContain('CODE_SIGN_ENTITLEMENTS');
      }
      expect('splices' in plan).toBe(false);
    }
  });

  it('two entries on one line are refused instead of guessed at', () => {
    const joined = before.replace(/(\t\t[0-9A-F]{24} \/\* [^\n]*\*\/ = \{isa = PBXFileReference;[^\n]*\};)\n/, '$1 /* same line */\n');
    expect(link(joined).kind).toBe('manual');
  });

  it('a file cut or shuffled at random never makes it throw', () => {
    let seed = 7;
    const random = (): number => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    const lines = before.split('\n');
    for (let round = 0; round < 40; round += 1) {
      const copy = [...lines];
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      for (const text of [copy.join('\n'), before.slice(0, Math.floor(random() * before.length))]) {
        expect(() => link(text)).not.toThrow();
        expect(['edit', 'already', 'manual']).toContain(link(text).kind);
      }
    }
  });
});

describe('--undo over the Xcode project (SW2-06.13)', () => {
  let unregister: () => void;
  let dir: string;
  beforeAll(() => {
    unregister = registerUndoHandler(pbxprojUndoHandler);
  });
  afterAll(() => unregister());
  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'wizard-pbx-undo-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const io = (): UndoIo => ({ ...nodeEngineIo(), cwd: dir, isTTY: false, out: () => undefined, err: () => undefined, confirm: async () => 'no' });
  const put = (text: string): string => {
    const file = path.join(dir, FILE);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, text);
    return file;
  };

  describe.each(RN_IOS_FOUR)('template %s', (version) => {
    const before = pbx(version);

    it.each(['plain', ...VARIANT_NAMES] as const)('variant %s: the inverse gives back the bytes of before', (name) => {
      const text = variantOf(before, name);
      const { after } = applied(text);
      const item = undoItemFor(after, FILE, FILE)!;
      expect(item.manual).toEqual([]);
      expect(item.asks).toEqual([]);
      expect(applySplices(Buffer.from(after), item.auto).equals(Buffer.from(text))).toBe(true);
    });

    it('through undo(): the file is back byte for byte, and xcodebuild no longer shows the path', async () => {
      const { after } = applied(before);
      const file = put(after);
      expect(await undo(io(), { yes: true, dryRun: false })).toBe(0);
      expect(readFileSync(file, 'utf8')).toBe(before);
      if (onMac) expect(buildSettings(readFileSync(file, 'utf8'), 'Release')).not.toContain('CODE_SIGN_ENTITLEMENTS');
    });
  });

  it('removes only what has the prefix: the setting of another entitlements file stays', () => {
    const before = pbx('0.79.7');
    const { after } = applied(before);
    const mine = after.replace(/\t\t\t\tCODE_SIGN_ENTITLEMENTS = HelloWorld\/HelloWorld.entitlements;\n/, '\t\t\t\tCODE_SIGN_ENTITLEMENTS = Mine/Mine.entitlements;\n');
    const item = undoItemFor(mine, FILE, FILE)!;
    const result = applySplices(Buffer.from(mine), item.auto).toString('utf8');
    expect(result).toContain('CODE_SIGN_ENTITLEMENTS = Mine/Mine.entitlements;');
    expect(result).not.toContain(ESPRESSO_ID_PREFIX);
  });

  it('an object of the prefix whose fields were changed is asked about, not removed', async () => {
    const before = pbx('0.87.1');
    const { after } = applied(before);
    const changed = after.replace(/(C0FFEE01[0-9A-F]{16} \/\* HelloWorld\.entitlements \*\/ = \{[^\n]*)sourceTree = "<group>";/, '$1sourceTree = SOURCE_ROOT;');
    expect(changed).not.toBe(after);
    const item = undoItemFor(changed, FILE, FILE)!;
    expect(item.auto).toEqual([]);
    expect(item.asks).toHaveLength(1);
    expect(item.asks[0].why).toContain('was changed after the wizard wrote it');
    const file = put(changed);
    expect(await undo(io(), { yes: true, dryRun: false })).toBe(2);
    expect(readFileSync(file, 'utf8')).toBe(changed);
    const yes: UndoIo = { ...io(), isTTY: true, confirm: async () => 'yes' };
    expect(await undo(yes, { yes: false, dryRun: false })).toBe(0);
    expect(readFileSync(file, 'utf8')).toBe(before);
  });

  it('a project the reader does not recognize leaves zero bytes written and a step for the person', async () => {
    const before = pbx('0.80.3');
    const { after } = applied(before);
    for (const damaged of [after.slice(0, after.length - 40), after.replace(/(C0FFEE01[0-9A-F]{16} \/\* HelloWorld\.entitlements \*\/,)\n/, '$1 /* x */ other,\n')]) {
      const item = undoItemFor(damaged, FILE, FILE)!;
      expect(item.auto).toEqual([]);
      expect(item.asks).toEqual([]);
      expect(item.manual).toHaveLength(1);
      const file = put(damaged);
      expect(await undo(io(), { yes: true, dryRun: false })).toBe(2);
      expect(readFileSync(file, 'utf8')).toBe(damaged);
      expect(existsSync(file)).toBe(true);
    }
  });

  it('a project with no object of the prefix has nothing to undo', () => {
    expect(undoItemFor(pbx('0.79.7'), FILE, FILE)).toBeNull();
  });
});
