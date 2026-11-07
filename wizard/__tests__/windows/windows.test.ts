import { EventEmitter } from 'events';
import path from 'path';
import { openBrowserInvocation, nodeIo, invoke, type ChildLike, type SpawnFn } from '../../src/spawn';
import { run } from '../../src/run';
import { rig, type Rig } from '../helpers/io';
import { memfs, type MemFs } from '../helpers/memfs';

// feature: setup-wizard-v2 (SW2-11.4, SW2-07.4, SW2-07.5)
//
// WHAT THIS SUITE DOES NOT PROVE: every test here runs on the machine of the developer with `platform: 'win32'`, `path.win32`
// and a file system in memory that follows the rules of Windows paths. No run on a real Windows or a real Linux was made. That
// sentence goes to the report of the Verifier (SW2-11.4); the real runs are a later step of the owner.

const w = path.win32;
const ROOT = 'C:\\Users\\João Silva\\meu app';
const TEMP = 'C:\\Users\\João Silva\\AppData\\Local\\Temp';
const CMD = 'C:\\Windows\\System32\\cmd.exe';
const ENDPOINTS = { api: 'https://api.example.test', panel: 'https://panel.example.test' };
const KEY = 'pk_live_real1234';
const BOM = '\ufeff';
// The wizard starts git by the absolute path it finds on PATH (audit 2, A2-8), so the machine of these tests has one.
const GIT_DIR = 'C:\\Program Files\\Git\\cmd';
const isGit = (file: string): boolean => file === 'git' || /[\\/]git\.exe$/i.test(file);

const crlf = (text: string): string => `${BOM}${text.replace(/\r?\n/g, '\r\n')}`;

const EXPO_FILES: Record<string, string> = {
  'package.json': crlf(JSON.stringify({ name: 'a', dependencies: { expo: '~53.0.0', 'react-native': '0.79.0' } }, null, 2) + '\n'),
  'app.json': crlf(JSON.stringify({ expo: { name: 'A', slug: 'a', ios: { bundleIdentifier: 'com.example.app' }, android: { package: 'com.example.app' }, extra: { eas: { projectId: 'p' } } } }, null, 2) + '\n'),
  'App.tsx': crlf('export default function App() {\n  return null;\n}\n'),
};
const RN_FILES: Record<string, string> = {
  'package.json': crlf(JSON.stringify({ name: 'a', dependencies: { 'react-native': '0.80.0' } }, null, 2) + '\n'),
  'index.js': crlf("import { AppRegistry } from 'react-native';\nimport App from './App';\n\nAppRegistry.registerComponent('a', () => App);\n"),
  'App.tsx': crlf('export default function App() {\n  return null;\n}\n'),
};

interface Call {
  file: string;
  args: string[];
  cwd?: string;
  env?: Record<string, string | undefined>;
  shell?: boolean;
}

interface Win {
  r: Rig;
  fs: MemFs;
  calls: Call[];
  out: () => string;
  go(argv: string[]): Promise<number>;
  text(rel: string): string;
}

function win(files: Record<string, string>, opts: { env?: Record<string, string>; extra?: Record<string, string> } = {}): Win {
  const r = rig({ files: {}, tty: true, git: '', platform: 'win32', cwd: ROOT, env: { ComSpec: CMD, Path: GIT_DIR, ...(opts.env ?? {}) } });
  const all: Record<string, string> = {};
  for (const [rel, text] of Object.entries({ ...files, ...(opts.extra ?? {}) })) all[w.join(ROOT, rel)] = text;
  all[w.join(GIT_DIR, 'git.exe')] = '';
  const fs = memfs(all, w);
  const calls: Call[] = [];
  const spawn: SpawnFn = (file, args, options) => {
    calls.push({ file, args, cwd: options.cwd, env: options.env as Call['env'], shell: options.shell });
    const child = new EventEmitter() as EventEmitter & ChildLike;
    const stdout = new EventEmitter();
    (child as { stdout: unknown }).stdout = stdout;
    (child as { stderr: unknown }).stderr = new EventEmitter();
    setImmediate(() => {
      if (isGit(file)) stdout.emit('data', Buffer.from(''));
      child.emit('close', 0);
    });
    return child;
  };
  Object.assign(r.io, { fs, path: w, spawn, tmpdir: () => TEMP });
  const text = (rel: string): string => fs.files.get(w.join(ROOT, rel))!.toString('utf8');
  return { r, fs, calls, out: () => r.out.join('') + r.err.join(''), go: (argv) => run(argv, r.io, { endpoints: ENDPOINTS }), text };
}

describe('the Expo flow under win32 with CRLF, a BOM and a folder with a space and an accent (SW2-11.4)', () => {
  it('writes the hook and the plugin, keeps the BOM and the CRLF of each file, and imports with "/"', async () => {
    const x = win(EXPO_FILES);
    x.r.answers.push('y');
    const code = await x.go(['--key', KEY, '--allow-other-push']);
    expect(x.out()).not.toMatch(/Could not|did not finish/);

    const app = x.text('App.tsx');
    expect(app.startsWith(BOM)).toBe(true);
    expect(app.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/); // every line break is CRLF, none is a lone LF or CR
    expect(app).toContain("from './config/espresso-notify'");
    expect(app).not.toMatch(/from '[^']*\\/);
    expect(app).toContain('usePushNotifications');

    const config = x.text('app.json');
    expect(config.startsWith(BOM)).toBe(true);
    expect(config.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
    expect(JSON.parse(config.slice(1)).expo.plugins).toEqual(['@espresso-notify/react-native']);

    const created = x.text('config\\espresso-notify.js');
    expect(created).toContain(KEY);
    expect(code).toBe(0);
  });

  it('puts the folder of the app only in cwd, never in an argument, and never starts a shell with a command line of text', async () => {
    const x = win(EXPO_FILES);
    x.r.answers.push('y');
    await x.go(['--key', KEY, '--allow-other-push']);
    const installs = x.calls.filter((call) => !isGit(call.file));
    expect(installs).toHaveLength(1);
    expect(installs[0].cwd).toBe(ROOT);
    for (const call of x.calls) {
      expect(call.args.join(' ')).not.toContain('João');
      expect(call.args.join(' ')).not.toContain('meu app');
      expect(call.shell).toBe(false);
    }
  });
});

describe('the bare flow under win32 with CRLF and a BOM (SW2-11.4)', () => {
  it('registers the handler and the hook, keeps the BOM and the CRLF, and imports with "/"', async () => {
    const x = win(RN_FILES);
    x.r.answers.push('y');
    await x.go(['--key', KEY, '--allow-other-push']);
    for (const name of ['index.js', 'App.tsx']) {
      const text = x.text(name);
      expect(text.startsWith(BOM)).toBe(true);
      expect(text.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
      expect(text).not.toMatch(/from '[^']*\\/);
    }
    expect(x.text('index.js')).toContain('onBackgroundEvent');
    expect(x.text('App.tsx')).toContain("from './config/espresso-notify'");
  });
});

describe('npx, yarn, pnpm, bun and eas go through cmd.exe /d /s /c with constant arguments (SW2-07.4)', () => {
  const cases: [string, Record<string, string>, Record<string, string>, string[]][] = [
    ['npx', EXPO_FILES, {}, ['npx', 'expo', 'install']],
    ['npm', RN_FILES, {}, ['npm', 'install']],
    ['yarn', RN_FILES, { 'yarn.lock': '' }, ['yarn', 'add']],
    ['pnpm', RN_FILES, { 'pnpm-lock.yaml': '' }, ['pnpm', 'add']],
    ['bun', RN_FILES, { 'bun.lockb': '' }, ['bun', 'add']],
  ];
  it.each(cases)('%s', async (_name, files, extra, head) => {
    const x = win(files, { extra });
    x.r.answers.push('y');
    await x.go(['--key', KEY, '--allow-other-push']);
    const call = x.calls.find((c) => !isGit(c.file))!;
    expect(call.file).toBe(CMD);
    expect(call.args.slice(0, 3)).toEqual(['/d', '/s', '/c']);
    expect(call.args.slice(3, 3 + head.length)).toEqual(head);
    expect(call.env?.NoDefaultCurrentDirectoryInExePath).toBe('1');
    expect(call.cwd).toBe(ROOT);
    expect(call.shell).toBe(false);
    for (const arg of call.args.slice(3)) expect(arg).toMatch(/^[A-Za-z0-9@/._:=~^+,-]+$/);
  });

  it('eas init (npx eas-cli@latest init) goes the same way, after a confirmation', async () => {
    const noEas = { ...EXPO_FILES, 'app.json': crlf(JSON.stringify({ expo: { name: 'A', slug: 'a', ios: { bundleIdentifier: 'com.example.app' }, android: { package: 'com.example.app' } } }, null, 2) + '\n') };
    const x = win(noEas);
    x.r.confirms.push('yes');
    x.r.answers.push('y');
    await x.go(['--key', KEY, '--allow-other-push']);
    const eas = x.calls.find((c) => c.args.includes('eas-cli@latest'))!;
    expect(eas.file).toBe(CMD);
    expect(eas.args).toEqual(['/d', '/s', '/c', 'npx', 'eas-cli@latest', 'init']);
    expect(eas.env?.NoDefaultCurrentDirectoryInExePath).toBe('1');
    expect(eas.cwd).toBe(ROOT);
  });

  it('the tool eas itself, and pod, bundle: the same wrapper; a ComSpec that is not an absolute path is not trusted', () => {
    for (const tool of ['eas', 'pod', 'bundle'] as const) {
      const call = invoke(tool, ['init'], 'win32', { ComSpec: CMD });
      expect(call.file).toBe(CMD);
      expect(call.args).toEqual(['/d', '/s', '/c', tool, 'init']);
      expect(call.env?.NoDefaultCurrentDirectoryInExePath).toBe('1');
    }
    expect(invoke('npm', ['install'], 'win32', { ComSpec: 'cmd.exe' }).file).toBe(CMD);
    expect(invoke('npm', ['install'], 'win32', { ComSpec: '..\\evil.exe' }).file).toBe(CMD);
  });

  it('an argument a command interpreter reads is refused before anything starts', () => {
    for (const bad of ['a&calc', 'a|b', 'a"b', 'a b', '%PATH%', 'a^b&c', '../x;y']) expect(() => invoke('npm', ['install', bad], 'win32', { ComSpec: CMD })).toThrow();
  });
});

describe('the browser opens by rundll32, never by cmd.exe (SW2-07.4)', () => {
  it('the invocation is rundll32 url.dll,FileProtocolHandler with the address as one argument', () => {
    const url = `${ENDPOINTS.panel}/cli-auth#s=${'a'.repeat(43)}`;
    const call = openBrowserInvocation(url, 'win32', ENDPOINTS.panel, {});
    expect(call.file).toBe('C:\\Windows\\System32\\rundll32.exe');
    expect(call.args).toEqual(['url.dll,FileProtocolHandler', new URL(url).href]);
    expect(call.file).not.toMatch(/cmd/i);
  });

  it('nodeIo opens it through spawn with shell false and no cmd.exe', async () => {
    const calls: Call[] = [];
    const spawn: SpawnFn = (file, args, options) => {
      calls.push({ file, args, shell: options.shell });
      const child = new EventEmitter() as EventEmitter & ChildLike;
      setImmediate(() => child.emit('close', 0));
      return child;
    };
    const io = nodeIo({ platform: 'win32', env: { ComSpec: CMD }, spawn });
    const url = `${ENDPOINTS.panel}/cli-auth#s=${'a'.repeat(43)}`;
    expect(await io.openBrowser(url, ENDPOINTS.panel)).toBe(true);
    expect(calls).toEqual([{ file: 'C:\\Windows\\System32\\rundll32.exe', args: ['url.dll,FileProtocolHandler', new URL(url).href], shell: false }]);
  });
});

describe('EPERM on the write: repeats, then fails with the step for the person (SW2-07.5)', () => {
  const perm = (): Error => Object.assign(new Error('EPERM: operation not permitted'), { code: 'EPERM' });

  it('a rename that fails with EPERM every time is tried three more times with waits, then reported; the file keeps its bytes and the run ends with 2', async () => {
    const x = win(EXPO_FILES);
    const original = x.fs.renameSync.bind(x.fs);
    let attempts = 0;
    x.fs.renameSync = (from: string, to: string) => {
      if (to.endsWith('App.tsx')) {
        attempts += 1;
        throw perm();
      }
      original(from, to);
    };
    const before = x.text('App.tsx');
    x.r.answers.push('y');
    const code = await x.go(['--key', KEY, '--allow-other-push']);
    expect(attempts).toBe(4);
    expect(x.r.sleeps.filter((ms) => [50, 100, 200].includes(ms))).toEqual([50, 100, 200]);
    expect(x.text('App.tsx')).toBe(before);
    expect(x.out()).toContain('held by another program (EPERM)');
    expect(x.out()).toContain('close it and run the wizard again');
    expect(code).toBe(2);
    // the temporary file of the failed write is gone
    expect([...x.fs.files.keys()].filter((file) => file.endsWith('.tmp'))).toEqual([]);
  });

  it('an EPERM that goes away on the third try writes the file', async () => {
    const x = win(EXPO_FILES);
    const original = x.fs.renameSync.bind(x.fs);
    let attempts = 0;
    x.fs.renameSync = (from: string, to: string) => {
      if (to.endsWith('App.tsx') && (attempts += 1) <= 2) throw perm();
      original(from, to);
    };
    x.r.answers.push('y');
    await x.go(['--key', KEY, '--allow-other-push']);
    expect(attempts).toBe(3);
    expect(x.text('App.tsx')).toContain('usePushNotifications');
    expect(x.out()).not.toContain('held by another program');
  });
});
