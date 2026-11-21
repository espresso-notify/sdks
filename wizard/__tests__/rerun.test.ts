import { EventEmitter } from 'events';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { run, type RunDeps } from '../src/run';
import { nodeIo, type ChildLike, type Io, type SpawnFn } from '../src/spawn';
import { rig, type Rig } from './helpers/io';
import { RN_FIXTURES } from './helpers/rn';

// feature: setup-wizard-v2 (SW2-02.12, SW2-02.17, SW2-07.1)
// Running again: the wizard decides, by reading only, whether the app has anything left to change before git, the browser or
// the server; if nothing is left it says "Nothing to change." and exits 0.

const ENDPOINTS = { api: 'https://api.example.test', panel: 'https://panel.example.test' };
const KEY = 'pk_live_real1234';
const OTHER = 'pk_live_other9999';
const LEGACY = path.resolve(__dirname, '..', 'fixtures', 'rn-legacy');

// ---- Expo, on an in-memory app ------------------------------------------------------------------------------------------

const EXPO_APP = (config = true): Record<string, string> => ({
  '/work/app/package.json': JSON.stringify({
    name: 'a',
    dependencies: {
      expo: '~53.0.0',
      'react-native': '0.79.0',
      '@espresso-notify/react-native': '^0.2.0',
      'expo-notifications': '~0.31.0',
      'expo-constants': '~17.1.0',
      'expo-device': '~7.1.0',
      'expo-application': '~6.1.0',
      'expo-localization': '~16.1.0',
      'expo-secure-store': '~14.2.0',
    },
  }),
  ...(config
    ? { '/work/app/app.json': JSON.stringify({ expo: { name: 'A', slug: 'a', ios: { bundleIdentifier: 'com.example.app' }, android: { package: 'com.example.app' }, extra: { eas: { projectId: 'p' } } } }, null, 2) }
    : { '/work/app/app.config.ts': 'export default ({ config }) => ({ ...config, name: "A", plugins: [] });\n' }),
  '/work/app/App.tsx': 'export default function App() {\n  return null;\n}\n',
});

interface Spy {
  fetched: string[];
  opened: string[];
  logins: number;
}

function expoRig(files: Record<string, string>): { r: Rig; spy: Spy; deps: RunDeps } {
  const r = rig({ files, tty: true, git: '' });
  const spy: Spy = { fetched: [], opened: [], logins: 0 };
  r.io.fetch = (async (url: string) => {
    spy.fetched.push(String(url));
    throw new Error('the network must not be used');
  }) as unknown as typeof fetch;
  r.io.openBrowser = async (url) => {
    spy.opened.push(url);
    return true;
  };
  return { r, spy, deps: { endpoints: ENDPOINTS } };
}

describe('the second run on an Expo app that is already set up', () => {
  async function twice(files: Record<string, string>, secondArgv: string[] = [], env: Record<string, string> = {}) {
    const first = expoRig(files);
    first.r.answers.push('y');
    const code1 = await run(['--key', KEY, '--allow-other-push'], first.r.io, first.deps);
    // The second run starts from the files the first one left.
    const second = rig({ files: Object.fromEntries([...first.r.fs.files].map(([file, bytes]) => [file, bytes.toString('utf8')])), tty: true, git: '', env });
    const spy: Spy = { fetched: [], opened: [], logins: 0 };
    second.io.fetch = (async (url: string) => {
      spy.fetched.push(String(url));
      throw new Error('the network must not be used');
    }) as unknown as typeof fetch;
    second.io.openBrowser = async (url) => {
      spy.opened.push(url);
      return true;
    };
    const code2 = await run([...secondArgv, '--allow-other-push'], second.io, { endpoints: ENDPOINTS, login: async () => (spy.logins += 1, { ok: false, code: 1 }) });
    return { code1, code2, second, spy };
  }

  it('does not call the network, does not open a browser, does not run git, writes nothing, says "Nothing to change." and exits 0', async () => {
    const { code1, code2, second, spy } = await twice(EXPO_APP());
    expect(code1).toBe(0);
    expect(code2).toBe(0);
    const out = second.out.join('');
    expect(out).toContain('Nothing to change.');
    expect(spy).toEqual({ fetched: [], opened: [], logins: 0 });
    expect(second.trace).toEqual([]);
    expect(second.spawned).toEqual([]);
    expect(second.projectWrites()).toEqual([]);
    expect(second.asked).toEqual([]);
  });

  it('a local credential that is missing is not a missing step: google-services.json stays on the list and the run says nothing to change', async () => {
    const { code2, second } = await twice(EXPO_APP());
    expect(code2).toBe(0);
    const out = second.out.join('');
    expect(out).toContain('Nothing to change.');
    expect(out).toContain('google-services.json: the Android build needs it');
    expect(out).toContain('The project is connected; it only receives push after these credentials.');
  });

  it('with the key file gone the login starts as in a first run', async () => {
    const first = expoRig(EXPO_APP());
    first.r.answers.push('y');
    await run(['--key', KEY, '--allow-other-push'], first.r.io, first.deps);
    const files = Object.fromEntries([...first.r.fs.files].map(([file, bytes]) => [file, bytes.toString('utf8')]));
    delete files['/work/app/config/espresso-notify.js'];
    const second = rig({ files, tty: true, git: '' });
    let logins = 0;
    await run(['--allow-other-push'], second.io, { endpoints: ENDPOINTS, login: async () => (logins += 1, { ok: false, code: 1 }) });
    expect(logins).toBe(1);
    expect(second.out.join('')).not.toContain('Nothing to change');
    expect(second.trace[0]).toBe('git');
  });

  it('a step left to the person is never "Nothing to change" (SW2-07.1): the plugin line of an app.config.ts the wizard cannot reach stays a manual step, exit 2, no login', async () => {
    const { code2, second, spy } = await twice({ ...EXPO_APP(false), '/work/app/app.config.ts': "export default require('./base-config');\n" });
    expect(code2).toBe(2);
    const out = second.out.join('');
    expect(out).not.toContain('Nothing to change');
    expect(out).not.toMatch(/^Done\.$/m);
    expect(out).toMatch(/1 manual step\(s\) left/);
    expect(spy.logins).toBe(0);
    expect(spy.opened).toEqual([]);
  });

  it('a key in the code other than the one given with --key is a note after "Nothing to change.", not a reason to log in', async () => {
    const { code2, second, spy } = await twice(EXPO_APP(), ['--key', OTHER]);
    expect(code2).toBe(0);
    const out = second.out.join('');
    expect(out).toContain('Nothing to change.');
    expect(out).toContain('Check config/espresso-notify.js: it holds a public key other than the one you gave with --key or ESPRESSO_PUBLIC_KEY. The wizard did not change it.');
    expect(out).not.toContain(OTHER);
    expect(out).not.toContain(KEY);
    expect(spy.logins).toBe(0);
    expect(second.projectWrites()).toEqual([]);
  });

  it('the same note when the key comes from ESPRESSO_PUBLIC_KEY, and the variable wins over --key', async () => {
    const viaEnv = await twice(EXPO_APP(), [], { ESPRESSO_PUBLIC_KEY: OTHER });
    expect(viaEnv.second.out.join('')).toContain('it holds a public key other than the one you gave');
    const same = await twice(EXPO_APP(), ['--key', OTHER], { ESPRESSO_PUBLIC_KEY: KEY });
    expect(same.second.out.join('')).not.toContain('other than the one you gave');
    expect(same.second.out.join('')).toContain('Nothing to change.');
  });

  it('with no key given there is no note: the key of the code is not compared with anything', async () => {
    const { second } = await twice(EXPO_APP());
    expect(second.out.join('')).not.toContain('other than the one you gave');
  });
});

// ---- React Native without Expo, on the real templates ------------------------------------------------------------------------

let scratch: string;
beforeAll(() => {
  scratch = mkdtempSync(path.join(tmpdir(), 'wizard-rerun-'));
});
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

interface Disk {
  dir: string;
  out: string[];
  err: string[];
  spawned: string[];
  fetched: string[];
  opened: string[];
  logins: { n: number };
  go(argv?: string[], env?: Record<string, string>): Promise<number>;
}

function disk(dir: string): Disk {
  const d: Disk = { dir, out: [], err: [], spawned: [], fetched: [], opened: [], logins: { n: 0 }, go: undefined as never };
  const spawn: SpawnFn = (file, args) => {
    d.spawned.push([file, ...args].join(' '));
    const child = new EventEmitter() as EventEmitter & ChildLike;
    (child as { stdout: unknown }).stdout = new EventEmitter();
    (child as { stderr: unknown }).stderr = new EventEmitter();
    setImmediate(() => child.emit('close', 0));
    return child;
  };
  d.go = (argv = [], env = {}) => {
    d.out.length = 0;
    d.err.length = 0;
    d.spawned.length = 0;
    d.fetched.length = 0;
    d.opened.length = 0;
    d.logins.n = 0;
    const io: Io = nodeIo({
      cwd: dir,
      isTTY: true,
      env,
      platform: 'linux',
      tmpdir: () => scratch,
      out: (t) => void d.out.push(t),
      err: (t) => void d.err.push(t),
      spawn,
      fetch: (async (url: string) => {
        d.fetched.push(String(url));
        throw new Error('the network must not be used');
      }) as unknown as typeof fetch,
      openBrowser: async (url) => (d.opened.push(url), true),
      ask: async () => 'y',
      confirm: async () => 'yes',
    });
    return run(argv, io, { endpoints: ENDPOINTS, login: async (_io, opts) => (d.logins.n += 1, { ok: true, result: { key: opts.key ?? KEY, source: 'flag' as const } }) });
  };
  return d;
}

function configured(version: '0.79.7' | '0.87.1'): Disk {
  const dir = mkdtempSync(path.join(scratch, 'app-'));
  cpSync(path.join(RN_FIXTURES, version), dir, { recursive: true });
  const pkgFile = path.join(dir, 'package.json');
  const pkg = JSON.parse(readFileSync(pkgFile, 'utf8')) as { dependencies: Record<string, string> };
  const major = version === '0.79.7' ? '^25.1.0' : '^26.4.0';
  Object.assign(pkg.dependencies, { '@espresso-notify/react-native': '^0.2.0', '@react-native-firebase/app': major, '@react-native-firebase/messaging': major, 'react-native-notify-kit': '^9.7.0' });
  writeFileSync(pkgFile, `${JSON.stringify(pkg, null, 2)}\n`);
  return disk(dir);
}

const snapshot = (dir: string): Record<string, string> => {
  const out: Record<string, string> = {};
  const walk = (folder: string): void => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) walk(full);
      else out[path.relative(dir, full)] = readFileSync(full).toString('base64');
    }
  };
  walk(dir);
  return out;
};

describe.each(['0.79.7', '0.87.1'] as const)('the second run on the React Native template %s that is already set up', (version) => {
  it('does not call the network, does not open a browser, does not log in, writes no file and starts no process', async () => {
    const a = configured(version);
    expect(await a.go(['--yes', '--key', KEY, '--allow-dirty', '--allow-other-push'])).toBe(0);
    const before = snapshot(a.dir);
    expect(await a.go(['--allow-other-push'])).toBe(0);
    const out = a.out.join('');
    expect(out).toContain('Nothing to change.');
    expect(a.fetched).toEqual([]);
    expect(a.opened).toEqual([]);
    expect(a.logins.n).toBe(0);
    expect(a.spawned).toEqual([]);
    expect(snapshot(a.dir)).toEqual(before);
    expect(out).toContain('google-services.json');
  });

  it('with the entitlements file gone (a native file missing) the login starts normally', async () => {
    const a = configured(version);
    expect(await a.go(['--yes', '--key', KEY, '--allow-dirty', '--allow-other-push'])).toBe(0);
    rmSync(path.join(a.dir, 'ios', 'HelloWorld', 'HelloWorld.entitlements'));
    await a.go(['--allow-other-push', '--allow-dirty']);
    expect(a.logins.n).toBe(1);
    expect(a.out.join('')).not.toContain('Nothing to change');
  });

  it('with the key file gone the login starts normally', async () => {
    const a = configured(version);
    expect(await a.go(['--yes', '--key', KEY, '--allow-dirty', '--allow-other-push'])).toBe(0);
    const config = ['ts', 'js'].map((ext) => path.join(a.dir, 'config', `espresso-notify.${ext}`)).find((file) => existsSync(file))!;
    rmSync(config);
    await a.go(['--allow-other-push', '--allow-dirty']);
    expect(a.logins.n).toBe(1);
  });

  it('a different key in the code does not stop "Nothing to change." and is a note only when --key gives one', async () => {
    const a = configured(version);
    expect(await a.go(['--yes', '--key', KEY, '--allow-dirty', '--allow-other-push'])).toBe(0);
    expect(await a.go(['--allow-other-push'])).toBe(0);
    expect(a.out.join('')).toContain('Nothing to change.');
    expect(a.out.join('')).not.toContain('other than the one you gave');
    expect(await a.go(['--allow-other-push', '--key', OTHER])).toBe(0);
    expect(a.out.join('')).toContain('Nothing to change.');
    expect(a.out.join('')).toMatch(/Check config\/espresso-notify\.(?:ts|js): it holds a public key other than the one you gave/);
    expect(a.logins.n).toBe(0);
  });

  it('the blocks of the wizard of 0.1.0 count as done: no login, no file written, no manual step', async () => {
    const a = configured(version);
    expect(await a.go(['--yes', '--key', KEY, '--allow-dirty', '--allow-other-push'])).toBe(0);
    // put back the files as the old wizard left them
    const old = path.join(LEGACY, version);
    cpSync(path.join(old, 'Podfile'), path.join(a.dir, 'ios', 'Podfile'));
    cpSync(path.join(old, 'AppDelegate.swift'), path.join(a.dir, 'ios', 'HelloWorld', 'AppDelegate.swift'));
    cpSync(path.join(old, 'build.gradle'), path.join(a.dir, 'android', 'build.gradle'));
    cpSync(path.join(old, 'app-build.gradle'), path.join(a.dir, 'android', 'app', 'build.gradle'));
    const before = snapshot(a.dir);
    const code = await a.go(['--allow-other-push']);
    expect(code).toBe(0);
    const out = a.out.join('');
    expect(out).toContain('from the previous version of the wizard');
    expect(out).not.toContain('manual step');
    expect(a.logins.n).toBe(0);
    expect(a.fetched).toEqual([]);
    expect(snapshot(a.dir)).toEqual(before);
  });
});

