/**
 * @jest-environment node
 *
 * WNM-01, WNM-04: no flow of the wizard writes a marker comment. Every flow runs on its fixtures (the Expo app with `app.json`
 * and with a config written as code, the React Native templates, every web recipe); every byte written is scanned for the four
 * patterns of the marks of 0.1.0 and 0.2.0, and a second run writes nothing. The Expo app that keeps `ios/` and `android/` runs
 * on the real output of `expo prebuild` in `expo-cli/native-direct.test.ts`, which checks the same patterns.
 */
import { EventEmitter } from 'events';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { MARK_TEXT } from '../src/engine/insert';
import { run, type RunDeps } from '../src/run';
import { nodeIo, type ChildLike, type Io, type SpawnFn } from '../src/spawn';
import { rig } from './helpers/io';
import { RN_FIXTURES, RN_IOS_FOUR } from './helpers/rn';
import { FAKE_WORKER, webApp, WEB_FRAMEWORK_TEMPLATES, WEB_TEMPLATES } from './helpers/web';

const ENDPOINTS = { api: 'https://api.example.test', panel: 'https://panel.example.test' };
const KEY = 'pk_live_nomarks12345';

/** The files whose bytes differ between two snapshots (added or changed). */
const written = (before: Record<string, string>, after: Record<string, string>): string[] => Object.keys(after).filter((file) => before[file] !== after[file]).sort();
const marked = (files: Record<string, string>, names: string[]): string[] => names.filter((name) => MARK_TEXT.test(files[name]));

// ---- Expo, in memory ------------------------------------------------------------------------------------------------------

const EXPO_PACKAGE = JSON.stringify({
  name: 'a',
  dependencies: {
    expo: '~54.0.0',
    'react-native': '0.81.0',
    '@espresso-notify/react-native': '^0.2.0',
    'expo-notifications': '~0.32.0',
    'expo-constants': '~18.0.0',
    'expo-device': '~8.0.0',
    'expo-application': '~7.0.0',
    'expo-localization': '~17.0.0',
    'expo-secure-store': '~15.0.0',
  },
});
const IDENTITY = { ios: { bundleIdentifier: 'com.example.app' }, android: { package: 'com.example.app' }, extra: { eas: { projectId: 'p' } } };
const EXPO_APPS: Record<string, Record<string, string>> = {
  'app.json': {
    '/work/app/package.json': EXPO_PACKAGE,
    '/work/app/app.json': `${JSON.stringify({ expo: { name: 'A', slug: 'a', ...IDENTITY } }, null, 2)}\n`,
    '/work/app/App.tsx': 'export default function App() {\n  return null;\n}\n',
  },
  'app.config.ts exporting an object': {
    '/work/app/package.json': EXPO_PACKAGE,
    '/work/app/app.config.ts': `export default {\n  expo: {\n    name: 'A',\n    slug: 'a',\n    ios: { bundleIdentifier: 'com.example.app' },\n    android: { package: 'com.example.app' },\n    extra: { eas: { projectId: 'p' } },\n    plugins: [\n      'expo-router',\n    ],\n  },\n};\n`,
    '/work/app/App.tsx': 'export default function App() {\n  return null;\n}\n',
  },
};

const snapshotOf = (files: Map<string, Buffer>): Record<string, string> => Object.fromEntries([...files].map(([file, bytes]) => [file, bytes.toString('utf8')]));

describe.each(Object.keys(EXPO_APPS))('the Expo flow with %s', (name) => {
  it('writes no marker comment, and a second run writes nothing (WNM-01, WNM-04)', async () => {
    const first = rig({ files: EXPO_APPS[name], tty: true, git: '' });
    first.answers.push('y');
    const before = snapshotOf(first.fs.files);
    expect(await run(['--key', KEY, '--yes', '--allow-other-push'], first.io, { endpoints: ENDPOINTS })).toBe(0);
    const after = snapshotOf(first.fs.files);
    const changed = written(before, after);
    expect(changed.length).toBeGreaterThan(0);
    expect(marked(after, changed)).toEqual([]);

    const second = rig({ files: after, tty: true, git: '' });
    expect(await run(['--key', KEY, '--yes', '--allow-other-push'], second.io, { endpoints: ENDPOINTS })).toBe(0);
    expect(snapshotOf(second.fs.files)).toEqual(after);
  });
});

// ---- React Native without Expo, on disk -----------------------------------------------------------------------------------

const scratch = mkdtempSync(path.join(tmpdir(), 'wizard-no-markers-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

function rnRun(dir: string, argv: string[]): Promise<number> {
  const spawn: SpawnFn = () => {
    const child = new EventEmitter() as EventEmitter & ChildLike;
    (child as { stdout: unknown }).stdout = new EventEmitter();
    (child as { stderr: unknown }).stderr = new EventEmitter();
    setImmediate(() => child.emit('close', 0));
    return child;
  };
  const io: Io = nodeIo({
    cwd: dir,
    isTTY: true,
    env: {},
    platform: 'linux',
    tmpdir: () => scratch,
    out: () => undefined,
    err: () => undefined,
    spawn,
    fetch: (async () => {
      throw new Error('the network must not be used');
    }) as unknown as typeof fetch,
    openBrowser: async () => true,
    ask: async () => 'y',
    confirm: async () => 'yes',
  });
  return run(argv, io, { endpoints: ENDPOINTS, login: async (_io, opts) => ({ ok: true, result: { key: opts.key ?? KEY, source: 'flag' as const } }) });
}

const disk = (dir: string): Record<string, string> => {
  const out: Record<string, string> = {};
  const walk = (folder: string): void => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) walk(full);
      else out[path.relative(dir, full)] = readFileSync(full).toString('utf8');
    }
  };
  walk(dir);
  return out;
};

describe.each(RN_IOS_FOUR)('the React Native flow on the template %s', (version) => {
  it('writes no marker comment in any file, and a second run writes nothing (WNM-01, WNM-04)', async () => {
    const dir = mkdtempSync(path.join(scratch, 'rn-'));
    cpSync(path.join(RN_FIXTURES, version), dir, { recursive: true });
    const pkgFile = path.join(dir, 'package.json');
    const pkg = JSON.parse(readFileSync(pkgFile, 'utf8')) as { dependencies: Record<string, string> };
    const major = version === '0.79.7' ? '^25.1.0' : '^26.4.0';
    Object.assign(pkg.dependencies, { '@espresso-notify/react-native': '^0.2.0', '@react-native-firebase/app': major, '@react-native-firebase/messaging': major, 'react-native-notify-kit': '^9.7.0' });
    writeFileSync(pkgFile, `${JSON.stringify(pkg, null, 2)}\n`);
    const before = disk(dir);
    expect([0, 2]).toContain(await rnRun(dir, ['--yes', '--key', KEY, '--allow-dirty', '--allow-other-push']));
    const after = disk(dir);
    const changed = written(before, after);
    expect(changed.length).toBeGreaterThan(0);
    expect(marked(after, changed)).toEqual([]);
    expect([0, 2]).toContain(await rnRun(dir, ['--yes', '--key', KEY, '--allow-dirty', '--allow-other-push']));
    expect(disk(dir)).toEqual(after);
  });
});

// ---- web, in memory -------------------------------------------------------------------------------------------------------

const ROOT = '/work/app';
const PACKAGE = {
  [`${ROOT}/node_modules/@espresso-notify/web/package.json`]: JSON.stringify({ name: '@espresso-notify/web', version: '0.2.0', exports: { './sw.js': './dist/sw.js' } }),
  [`${ROOT}/node_modules/@espresso-notify/web/dist/sw.js`]: FAKE_WORKER,
};
const webDeps: RunDeps = {
  endpoints: ENDPOINTS,
  login: async (_io, _options, _endpoints, _state, config) => ({
    ok: true,
    result: { key: KEY, source: 'browser', organization: 'Acme', project: 'Site', webPush: true, originsAdded: config?.web ? [...config.web.origins] : [] },
  }),
};

describe.each([...WEB_TEMPLATES, ...WEB_FRAMEWORK_TEMPLATES])('the web flow on %s', (template) => {
  it('writes no marker comment, and a second run writes nothing (WNM-01, WNM-04)', async () => {
    const first = rig({ files: { ...PACKAGE, ...webApp(template, ROOT) }, git: '' });
    const before = snapshotOf(first.fs.files);
    expect([0, 2]).toContain(await run(['-i', 'web', '--yes'], first.io, webDeps));
    const after = snapshotOf(first.fs.files);
    const changed = written(before, after);
    expect(changed.length).toBeGreaterThan(0);
    expect(marked(after, changed)).toEqual([]);

    const second = rig({ files: after, git: '' });
    expect([0, 2]).toContain(await run(['-i', 'web', '--yes'], second.io, webDeps));
    expect(snapshotOf(second.fs.files)).toEqual(after);
  });
});
