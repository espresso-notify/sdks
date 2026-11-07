import { EventEmitter } from 'node:events';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { planGradleApp, planGradleRoot } from '../../src/bare/android/gradle';
import { planAppDelegate } from '../../src/bare/ios/appdelegate';
import { planPodfile } from '../../src/bare/ios/podfile';
import { planBare } from '../../src/bare';
import { findLegacyBlocks, LEGACY_COPIES_FOLDER, LEGACY_NOTICE } from '../../src/engine/legacy-marks';
import { undo } from '../../src/engine/undo';
import { run, type RunDeps } from '../../src/run';
import { nodeIo, type ChildLike, type SpawnFn } from '../../src/spawn';
import { rig } from '../helpers/io';
import { RN_FIXTURES, rnFixture, type RnVersion } from '../helpers/rn';

const LEGACY = path.resolve(__dirname, '..', '..', 'fixtures', 'rn-legacy');
const VERSIONS = ['0.79.7', '0.87.1'] as const;
const legacyFile = (version: string, name: string): string => readFileSync(path.join(LEGACY, version, name), 'utf8');
const KEY = 'pk_live_real1234';

describe.each(VERSIONS)('files that the wizard of 0.1.0 left in the template %s (SW2-06.14)', (version) => {
  const podfile = legacyFile(version, 'Podfile');
  const root = legacyFile(version, 'build.gradle');
  const app = legacyFile(version, 'app-build.gradle');
  const delegate = legacyFile(version, 'AppDelegate.swift');

  it('the fixtures carry the blocks of the old wizard, with no hash', () => {
    expect(findLegacyBlocks(podfile).blocks.map((b) => b.name)).toEqual(['use-frameworks']);
    expect(findLegacyBlocks(root).blocks.map((b) => b.name)).toEqual(['google-services']);
    expect(findLegacyBlocks(app).blocks.map((b) => b.name)).toEqual(['google-services']);
    expect(findLegacyBlocks(delegate).blocks.map((b) => b.name)).toEqual(['firebase-import', 'firebase-configure']);
    for (const text of [podfile, root, app, delegate]) expect(text).not.toContain('@espresso-notify');
  });

  it.each([
    ['the Podfile', () => planPodfile(podfile, 'ios/Podfile', 26)],
    ['the root Gradle file', () => planGradleRoot(root, 'android/build.gradle')],
    ['the app Gradle file', () => planGradleApp(app, 'android/app/build.gradle')],
    ['the app delegate', () => planAppDelegate(delegate, 'ios/HelloWorld/AppDelegate.swift')],
  ])('%s counts as done, writes nothing and says the block comes from the previous version', (_name, plan) => {
    const result = plan();
    expect(result.kind).toBe('already');
    if (result.kind !== 'already') return;
    expect(result.why).toContain(LEGACY_NOTICE);
    expect(result.why).toContain('without a hash');
    expect('splices' in result).toBe(false);
  });

  it('a block of the old wizard and a block of this version for the same item are marks that cannot be trusted: a step, nothing inserted', () => {
    const mixed = podfile.replace('  # espresso-notify:end\n', '  # espresso-notify:end\n  # @espresso-notify begin podfile-frameworks sha:000000000000\n  use_frameworks! :linkage => :dynamic\n  # @espresso-notify end podfile-frameworks\n');
    const result = planPodfile(mixed, 'ios/Podfile', 26);
    expect(result.kind).toBe('manual');
    if (result.kind === 'manual') {
      expect(result.why).toContain(LEGACY_NOTICE);
      expect(result.why).toContain('inserted nothing');
      expect(result.snippet).toContain('use_frameworks!');
    }
    expect(planGradleRoot(`${root}\n// @espresso-notify begin gradle-root sha:000000000000\n// @espresso-notify end gradle-root\n`, 'android/build.gradle').kind).toBe('manual');
    expect(planGradleApp(`${app}\n// @espresso-notify begin gradle-app sha:000000000000\n// @espresso-notify end gradle-app\n`, 'android/app/build.gradle').kind).toBe('manual');
    const both = delegate.replace('// espresso-notify:end\n', '// espresso-notify:end\n// @espresso-notify begin appdelegate-import sha:000000000000\n// @espresso-notify end appdelegate-import\n');
    expect(planAppDelegate(both, 'ios/HelloWorld/AppDelegate.swift').kind).toBe('manual');
  });

  it('an app delegate with only one of the two old blocks is a step, not a half edit', () => {
    const onlyImport = delegate.replace(/ *\/\/ espresso-notify:begin firebase-configure[\s\S]*?\/\/ espresso-notify:end\n/, '');
    const result = planAppDelegate(onlyImport, 'ios/HelloWorld/AppDelegate.swift');
    expect(result.kind).toBe('manual');
    if (result.kind === 'manual') expect(result.why).toContain('firebase-configure');
  });
});

describe('what a legacy block is', () => {
  it('reads the name after begin, the unnamed end and the three comment styles', () => {
    const text = '# espresso-notify:begin a\nx\n# espresso-notify:end\n// espresso-notify:begin b-c\ny\n// espresso-notify:end\n<!-- espresso-notify:begin d -->\nz\n<!-- espresso-notify:end -->\n';
    expect(findLegacyBlocks(text).blocks.map((b) => b.name)).toEqual(['a', 'b-c', 'd']);
  });
  it('a begin that never ends and an end with no begin are problems', () => {
    expect(findLegacyBlocks('# espresso-notify:begin a\nx\n').problems).toHaveLength(1);
    expect(findLegacyBlocks('# espresso-notify:end\n').problems).toHaveLength(1);
  });
});

// --- the whole flow and --undo over a project the old wizard configured ------------------------------------------------------

let scratch: string;
beforeAll(() => {
  scratch = mkdtempSync(path.join(tmpdir(), 'wizard-legacy-marks-'));
});
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

function legacyApp(version: RnVersion & ('0.79.7' | '0.87.1')) {
  const dir = mkdtempSync(path.join(scratch, 'app-'));
  cpSync(path.join(RN_FIXTURES, version), dir, { recursive: true });
  const put = (rel: string, name: string): void => writeFileSync(path.join(dir, rel), legacyFile(version, name));
  put('ios/Podfile', 'Podfile');
  put('android/build.gradle', 'build.gradle');
  put('android/app/build.gradle', 'app-build.gradle');
  put('ios/HelloWorld/AppDelegate.swift', 'AppDelegate.swift');
  const out: string[] = [];
  const err: string[] = [];
  const spawn: SpawnFn = () => {
    const child = new EventEmitter() as EventEmitter & ChildLike;
    (child as { stdout: unknown }).stdout = new EventEmitter();
    (child as { stderr: unknown }).stderr = new EventEmitter();
    setImmediate(() => child.emit('close', 0));
    return child;
  };
  const io = nodeIo({ cwd: dir, isTTY: false, env: {}, platform: 'linux', tmpdir: () => scratch, out: (t) => void out.push(t), err: (t) => void err.push(t), spawn });
  const deps: RunDeps = {
    endpoints: { api: 'https://api.example.test', panel: 'https://panel.example.test' },
    planner: planBare,
    login: async (_io, opts) => ({ ok: true, result: { key: opts.dryRun ? 'pk_live_xxxxxxxxxxxx' : KEY, source: opts.dryRun ? 'dry-run' : 'flag' } }),
  };
  return { dir, out, err, go: (argv: string[] = []) => run(['--yes', ...argv], io, deps), text: () => out.join('') + err.join('') };
}

const tree = (dir: string): Record<string, string> => {
  const result: Record<string, string> = {};
  const walk = (folder: string): void => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) walk(full);
      else result[path.relative(dir, full)] = readFileSync(full).toString('base64');
    }
  };
  walk(dir);
  return result;
};

describe.each(VERSIONS)('the new wizard over a project the old one configured, template %s (SW2-06.14)', (version) => {
  const FILES = ['ios/Podfile', 'android/build.gradle', 'android/app/build.gradle', 'ios/HelloWorld/AppDelegate.swift'];

  it('leaves the four files with old blocks as they are, says the blocks are from the previous version and ends with 0', async () => {
    const a = legacyApp(version);
    const before = tree(a.dir);
    expect(await a.go()).toBe(0);
    const after = tree(a.dir);
    for (const file of FILES) expect(after[file]).toBe(before[file]);
    expect(a.text()).toContain(LEGACY_NOTICE);
    expect(a.text()).toContain('without a hash');
  });

  it('a second run writes nothing at all', async () => {
    const a = legacyApp(version);
    expect(await a.go()).toBe(0);
    const done = tree(a.dir);
    expect(await a.go()).toBe(0);
    expect(tree(a.dir)).toEqual(done);
  });

  it('adds no second copy of the block: the old blocks are still the only ones of their items', async () => {
    const a = legacyApp(version);
    await a.go();
    for (const file of FILES) {
      const text = readFileSync(path.join(a.dir, file), 'utf8');
      expect(findLegacyBlocks(text).blocks.length).toBeGreaterThan(0);
      expect(text).not.toMatch(/@espresso-notify begin (podfile-frameworks|gradle-root|gradle-app|appdelegate-)/);
    }
  });

  it('--undo without a terminal, or with --yes, leaves the old blocks, counts a step and ends with 2', async () => {
    const a = legacyApp(version);
    await a.go();
    const done = tree(a.dir);
    expect(await a.go(['--undo'])).toBe(2);
    for (const file of FILES) expect(tree(a.dir)[file]).toBe(done[file]);
    expect(a.text()).toContain('previous version of the wizard');
  });
});

describe('--undo over old blocks, with a terminal (SW2-06.15)', () => {
  const files = (version: string): Record<string, string> => ({
    '/work/app/package.json': '{"name":"a","dependencies":{"react-native":"0.79.7"}}',
    '/work/app/ios/Podfile': legacyFile(version, 'Podfile'),
    '/work/app/android/app/build.gradle': legacyFile(version, 'app-build.gradle'),
  });

  it.each(VERSIONS)('%s: shows the diff and asks, default no; a no keeps the file', async (version) => {
    const r = rig({ files: files(version), tty: true, cwd: '/work/app' });
    r.confirms.push('no', 'no');
    expect(await undo(r.io, { yes: false, dryRun: false })).toBe(2);
    expect(r.out.join('')).toContain('-  # espresso-notify:begin use-frameworks');
    expect(r.asked.length).toBe(2);
    expect(r.asked.every((q) => q.includes('Remove it anyway?'))).toBe(true);
    expect(r.fs.files.get('/work/app/ios/Podfile')!.toString()).toBe(legacyFile(version, 'Podfile'));
  });

  it.each(VERSIONS)('%s: a yes takes the block out and gives back the Podfile of the template', async (version) => {
    const r = rig({ files: files(version), tty: true, cwd: '/work/app' });
    r.confirms.push('yes', 'yes');
    expect(await undo(r.io, { yes: false, dryRun: false })).toBe(0);
    expect(r.fs.files.get('/work/app/ios/Podfile')!.toString()).toBe(rnFixture(version, 'ios/Podfile'));
    // the old wizard wrote one blank line before its block, outside its marks: it stays
    expect(r.fs.files.get('/work/app/android/app/build.gradle')!.toString().replace(/\n+$/, '\n')).toBe(rnFixture(version, 'android/app/build.gradle'));
  });

  it('the folder of copies of the old wizard is not read, not changed, and the report says where it is', async () => {
    const copy = '# espresso-notify:begin use-frameworks\nuse_frameworks!\n# espresso-notify:end\n';
    const r = rig({
      files: { ...files('0.79.7'), [`/work/app/${LEGACY_COPIES_FOLDER}/20261101T101010/ios/Podfile`]: copy },
      tty: true,
      cwd: '/work/app',
    });
    r.confirms.push('yes', 'yes');
    await undo(r.io, { yes: false, dryRun: false });
    expect(r.fs.reads.filter((file) => file.includes(LEGACY_COPIES_FOLDER))).toEqual([]);
    expect(r.fs.files.get(`/work/app/${LEGACY_COPIES_FOLDER}/20261101T101010/ios/Podfile`)!.toString()).toBe(copy);
    expect(r.fs.writes.filter((w) => w.includes(LEGACY_COPIES_FOLDER))).toEqual([]);
    expect(r.out.join('')).toContain(`${LEGACY_COPIES_FOLDER}/`);
    expect(r.out.join('')).toContain('did not read or change it');
  });

  it('a block that does not close is a step and the file is left', async () => {
    const r = rig({ files: { '/work/app/package.json': '{}', '/work/app/ios/Podfile': '# espresso-notify:begin use-frameworks\nuse_frameworks!\n' }, tty: true, cwd: '/work/app' });
    expect(await undo(r.io, { yes: false, dryRun: false })).toBe(2);
    expect(r.out.join('')).toContain('never ends');
    expect(r.fs.files.get('/work/app/ios/Podfile')!.toString()).toContain('use_frameworks!');
  });

});
