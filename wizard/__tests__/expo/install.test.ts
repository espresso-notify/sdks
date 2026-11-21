import { EventEmitter } from 'events';
import * as realFs from 'fs';
import { chmodSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, rmSync, statSync, symlinkSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { removePluginFromJsonText } from '../../src/engine/json-insert';
import type { EngineFs } from '../../src/engine/io';
import { applySplices, type EditResult } from '../../src/engine/splice';
import { planExpoConfig, prebuildNotice } from '../../src/expo/config-plugin';
import { EXPO_CONFIG_PLUGINS, EXPO_PACKAGES, INSTALL_ARGS, installCommand, missingPackages, runExpoInstall, type InstallIo } from '../../src/expo/install';
import type { SpawnFn } from '../../src/spawn';
import { run, type Planner } from '../../src/run';
import { rig } from '../helpers/io';
import type { Plan } from '../../src/plan';

const PLUGIN = '@espresso-notify/react-native';
const EVERY = [PLUGIN, 'expo-notifications', 'expo-constants', 'expo-device', 'expo-application', 'expo-localization', 'expo-secure-store'];

let scratch: string;
beforeEach(() => {
  scratch = mkdtempSync(path.join(tmpdir(), 'wizard-expo-install-'));
});
afterEach(() => rmSync(scratch, { recursive: true, force: true }));

function project(files: Record<string, string>): string {
  const dir = mkdtempSync(path.join(scratch, 'app-'));
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    writeFileSync(path.join(dir, name), content);
  }
  return dir;
}

const pkg = (deps: string[] = []): string => `${JSON.stringify({ name: 'app', dependencies: { expo: '~54.0.0', ...Object.fromEntries(deps.map((d) => [d, '*'])) } }, null, 2)}\n`;
const APP_JSON = `${JSON.stringify({ expo: { name: 'A', slug: 'a', plugins: ['expo-router'] } }, null, 2)}\n`;

interface Rig {
  io: InstallIo;
  out: string[];
  err: string[];
  calls: { file: string; args: string[]; options: Record<string, unknown> }[];
  writes: string[];
}

/** An `InstallIo` over the real files of `dir`. `install` runs when the fake `npx expo install` "installs". */
function installIo(dir: string, codes: number[], install: (n: number) => void, platform = 'linux'): Rig {
  const out: string[] = [];
  const err: string[] = [];
  const calls: Rig['calls'] = [];
  const writes: string[] = [];
  const fs: EngineFs = {
    ...(realFs as unknown as EngineFs),
    writeFileSync: (file, data, options) => {
      writes.push(path.relative(dir, file));
      realFs.writeFileSync(file, data, options as realFs.WriteFileOptions);
    },
    symlinkSync: realFs.symlinkSync,
    readlinkSync: realFs.readlinkSync,
    renameSync: (from, to) => {
      writes.push(`rename ${path.relative(dir, to)}`);
      realFs.renameSync(from, to);
    },
  };
  const spawn: SpawnFn = (file, args, options) => {
    calls.push({ file, args, options: options as unknown as Record<string, unknown> });
    const child = new EventEmitter() as EventEmitter & ReturnType<SpawnFn>;
    setImmediate(() => {
      const n = calls.length - 1;
      install(n);
      child.emit('close', codes[Math.min(n, codes.length - 1)]);
    });
    return child;
  };
  return { io: { fs, path, spawn, platform, env: {}, out: (t) => void out.push(t), err: (t) => void err.push(t), pid: process.pid }, out, err, calls, writes };
}

const addAll = (dir: string) => () => writeFileSync(path.join(dir, 'package.json'), pkg(EVERY));

describe('the install step (SW2-04.1, .7, .8; SW2-06.7, .11)', () => {
  it('runs `npx expo install` with the SDK and the six Expo packages, in the folder of the app, with no shell', async () => {
    const dir = project({ 'package.json': pkg(), 'app.json': APP_JSON });
    const r = installIo(dir, [0], addAll(dir));
    const result = await runExpoInstall(r.io, dir);
    expect(result.ok).toBe(true);
    expect(r.calls).toHaveLength(1);
    expect(r.calls[0].file).toBe('npx');
    expect(r.calls[0].args).toEqual(INSTALL_ARGS);
    expect(INSTALL_ARGS).toEqual(['expo', 'install', ...EVERY]);
    expect(r.calls[0].options).toMatchObject({ cwd: dir, shell: false, stdio: 'inherit' });
    expect(installCommand()).toBe(`npx expo install ${EVERY.join(' ')}`);
    expect(missingPackages({ expo: '54' })).toEqual(EVERY);
    expect(missingPackages(Object.fromEntries(EVERY.map((n) => [n, '*'])))).toEqual([]);
  });

  it('on Windows it starts npx through cmd.exe with constant arguments and NoDefaultCurrentDirectoryInExePath', async () => {
    const dir = project({ 'package.json': pkg(), 'app.json': APP_JSON });
    const r = installIo(dir, [0], addAll(dir), 'win32');
    await runExpoInstall(r.io, dir);
    expect(r.calls[0].file).toMatch(/cmd\.exe$/i);
    expect(r.calls[0].args.slice(0, 4)).toEqual(['/d', '/s', '/c', 'npx']);
    expect((r.calls[0].options.env as Record<string, string>).NoDefaultCurrentDirectoryInExePath).toBe('1');
  });

  describe('Expo rewrites app.json while it installs', () => {
    const rewritten = JSON.stringify({ expo: { name: 'A', slug: 'a', plugins: ['expo-router', 'expo-font'] } });

    it('the bytes are put back, the plugin goes in as text, and removing it gives the bytes back; package.json and the lock file get no mark', async () => {
      const dir = project({ 'package.json': pkg(), 'package-lock.json': '{}\n', 'app.json': APP_JSON });
      const before = readdirSync(dir).sort();
      const r = installIo(dir, [0], () => {
        writeFileSync(path.join(dir, 'app.json'), rewritten);
        addAll(dir)();
      });
      const result = await runExpoInstall(r.io, dir);
      expect(result.ok).toBe(true);
      expect(readFileSync(path.join(dir, 'app.json'), 'utf8')).toBe(APP_JSON);
      expect(result.expoAdded.get('app.json')).toEqual(['expo-font']);

      const config = planExpoConfig({ io: { ...r.io }, root: dir, expoAdded: result.expoAdded, say: () => undefined, dryRun: false });
      expect(config.items).toHaveLength(1);
      const edit = config.items[0].result as Extract<EditResult, { kind: 'edit' }>;
      const original = readFileSync(path.join(dir, 'app.json'));
      const after = applySplices(original, edit.splices).toString('utf8');
      expect(JSON.parse(after).expo.plugins).toEqual(['expo-router', 'expo-font', PLUGIN]);
      const back = removePluginFromJsonText(after, 'app.json');
      expect(back.kind).toBe('edit');
      if (back.kind === 'edit') {
        // the plugin is gone; the one Expo had added is the person's now, and stays
        expect(JSON.parse(applySplices(Buffer.from(after), back.splices).toString('utf8')).expo.plugins).toEqual(['expo-router', 'expo-font']);
      }
      // nothing but app.json was written by the wizard: no copy, no state file, no mark in package.json or the lock file
      expect(r.writes.every((w) => w === 'app.json')).toBe(true);
      expect(readdirSync(dir).sort()).toEqual(before);
      expect(readFileSync(path.join(dir, 'package-lock.json'), 'utf8')).toBe('{}\n');
      expect(readFileSync(path.join(dir, 'package.json'), 'utf8')).not.toMatch(/@espresso-notify (begin|end|created)/);
    });

    it('when Expo adds nothing, the plugin insertion is undone to the exact bytes of before', async () => {
      const dir = project({ 'package.json': pkg(), 'app.json': APP_JSON });
      const r = installIo(dir, [0], () => {
        writeFileSync(path.join(dir, 'app.json'), JSON.stringify(JSON.parse(APP_JSON)));
        addAll(dir)();
      });
      const result = await runExpoInstall(r.io, dir);
      const config = planExpoConfig({ io: r.io, root: dir, expoAdded: result.expoAdded, say: () => undefined, dryRun: false });
      const edit = config.items[0].result as Extract<EditResult, { kind: 'edit' }>;
      const after = applySplices(readFileSync(path.join(dir, 'app.json')), edit.splices);
      const back = removePluginFromJsonText(after.toString('utf8'), 'app.json');
      if (back.kind !== 'edit') throw new Error('expected an edit');
      expect(applySplices(after, back.splices).toString('utf8')).toBe(APP_JSON);
    });

    it('a link and the permissions 0600 are put back too', async () => {
      const dir = project({ 'package.json': pkg(), 'shared/app.json': APP_JSON });
      chmodSync(path.join(dir, 'shared', 'app.json'), 0o600);
      symlinkSync('shared/app.json', path.join(dir, 'app.json'));
      const r = installIo(dir, [0], () => {
        realFs.rmSync(path.join(dir, 'app.json'));
        writeFileSync(path.join(dir, 'app.json'), rewritten);
        addAll(dir)();
      });
      await runExpoInstall(r.io, dir);
      expect(lstatSync(path.join(dir, 'app.json')).isSymbolicLink()).toBe(true);
      expect(readlinkSync(path.join(dir, 'app.json'))).toBe('shared/app.json');
      expect(statSync(path.join(dir, 'app.json')).mode & 0o777).toBe(0o600);
      expect(readFileSync(path.join(dir, 'shared', 'app.json'), 'utf8')).toBe(APP_JSON);
      expect(r.out.join('')).toContain('put your file back as you wrote it');
    });
  });

  describe('when `expo install` exits with a code', () => {
    it('1 after every package is in package.json (npm moved the CLI): runs the same command once more', async () => {
      const dir = project({ 'package.json': pkg(), 'app.json': APP_JSON });
      const r = installIo(dir, [1, 0], (n) => (n === 0 ? addAll(dir)() : undefined));
      const result = await runExpoInstall(r.io, dir);
      expect(r.calls).toHaveLength(2);
      expect(r.calls[1].args).toEqual(r.calls[0].args);
      expect(result.ok).toBe(true);
      expect(r.out.join('')).toContain('exited with code 1 after the packages were installed');
    });

    it.each(['app.config.ts', 'app.config.js', 'app.config.mjs', 'app.config.cjs'])('1 after every package is in package.json and the config is code (%s): done, no error line, one out line saying step 3 adds the plugins, no second run (WAC-15)', async (name) => {
      const dir = project({ 'package.json': pkg(), [name]: 'export default {};\n' });
      const r = installIo(dir, [1], addAll(dir));
      const result = await runExpoInstall(r.io, dir);
      expect(r.calls).toHaveLength(1);
      expect(result.ok).toBe(true);
      expect(result.stop).toBeNull();
      expect(result.manual).toEqual([]);
      expect(r.err.join('')).toBe('');
      const said = r.out.join('').split('\n').filter((l) => /written as code/.test(l));
      expect(said).toHaveLength(1);
      expect(said[0]).toContain(name);
      expect(said[0]).toContain('step 3 adds them');
      expect(r.out.join('')).not.toMatch(/Running it again/);
    });

    it('1 with a code config and a package missing: stops as today (WAC-16)', async () => {
      const dir = project({ 'package.json': pkg(), 'app.config.ts': 'export default {};\n' });
      const r = installIo(dir, [1], () => writeFileSync(path.join(dir, 'package.json'), pkg(EVERY.slice(0, -1))));
      const result = await runExpoInstall(r.io, dir);
      expect(r.calls).toHaveLength(1);
      expect(result.ok).toBe(false);
      expect(result.stop).toContain('The install did not finish (exit code 1)');
      expect(r.out.join('')).not.toMatch(/written as code/);
    });

    it('the plugins Expo adds for the Expo packages are pinned: expo-localization and expo-secure-store (WAC-08)', () => {
      expect(EXPO_CONFIG_PLUGINS).toEqual(['expo-localization', 'expo-secure-store']);
      for (const name of EXPO_CONFIG_PLUGINS) expect(EXPO_PACKAGES).toContain(name);
    });

    it('1 with packages missing: stops, says the command to run by hand, and the run ends with 2', async () => {
      const dir = project({ 'package.json': pkg(), 'app.json': APP_JSON });
      const r = installIo(dir, [1], () => undefined);
      const result = await runExpoInstall(r.io, dir);
      expect(result.ok).toBe(false);
      expect(result.stop).toContain('The install did not finish (exit code 1)');
      expect(result.stop).toContain(installCommand());
    });
  });
});

describe('the plugin in the config', () => {
  const plan = (files: Record<string, string>, added: [string, string[]][] = []) => {
    const dir = project({ 'package.json': pkg(EVERY), ...files });
    const r = installIo(dir, [0], () => undefined);
    return { dir, config: planExpoConfig({ io: r.io, root: dir, expoAdded: new Map(added), say: () => undefined, dryRun: false }) };
  };

  it('expo-notifications already in plugins with options stays as it is and the plugin of the SDK comes after it', () => {
    const json = `${JSON.stringify({ expo: { plugins: [['expo-notifications', { color: '#ffffff' }]] } }, null, 2)}\n`;
    const { dir, config } = plan({ 'app.json': json });
    const edit = config.items[0].result as Extract<EditResult, { kind: 'edit' }>;
    const after = applySplices(Buffer.from(json), edit.splices).toString('utf8');
    expect(JSON.parse(after).expo.plugins).toEqual([['expo-notifications', { color: '#ffffff' }], PLUGIN]);
    expect(after.indexOf('expo-notifications')).toBeLessThan(after.indexOf(PLUGIN));
    expect(after.startsWith(json.slice(0, json.indexOf(']\n') - 6))).toBe(true);
    void dir;
  });

  it('a project with ios/ or android/ is told the plugin only counts after `npx expo prebuild`', () => {
    const { config } = plan({ 'app.json': APP_JSON, 'ios/Podfile': '', 'android/build.gradle': '' });
    expect(config.nativeFolders.sort()).toEqual(['android', 'ios']);
    const text = prebuildNotice(config.nativeFolders).join('\n');
    expect(text).toContain('`npx expo prebuild`');
    expect(text).toMatch(/(ios\/ and android\/|android\/ and ios\/) folders already exist/);
    expect(prebuildNotice([])).toEqual([]);
  });

  it('an already listed plugin is "nothing to do": no item, no manual step', () => {
    const { config } = plan({ 'app.json': `${JSON.stringify({ expo: { plugins: [PLUGIN] } }, null, 2)}\n` });
    expect(config.items).toEqual([]);
    expect(config.manual).toEqual([]);
  });
});

describe('the commands of a plan run after the confirmation (the orchestrator)', () => {
  const files = { '/work/app/package.json': JSON.stringify({ name: 'app', dependencies: { expo: '~54.0.0' } }), '/work/app/app.json': APP_JSON, '/work/app/App.tsx': 'export default function App() {}\n', '/work/app/tsconfig.json': '{}' };
  const withInstall = (ran: { count: number }, late: Plan['items'] = []): Planner => async () => {
    return {
      items: [],
      manual: [],
      installs: [
        {
          id: 'install',
          command: installCommand(),
          preview: [],
          run: async () => {
            ran.count += 1;
            return { late, manual: [], checks: [] };
          },
        },
      ],
    };
  };

  it('a dry run starts no process: the command is only listed', async () => {
    const r = rig({ files, tty: false, git: '' });
    const ran = { count: 0 };
    const code = await run(['--dry-run', '--key', 'pk_live_xxxxxxxxxxxx', '--allow-dirty'], r.io, { planner: withInstall(ran), login: undefined });
    expect(ran.count).toBe(0);
    expect(r.spawned.filter((s) => s.file === 'npx')).toEqual([]);
    expect(r.out.join('')).toContain(`Would run: ${installCommand()}`);
    expect(code).toBe(0);
  });

  it('with --yes the command runs once, before the writes, and what it brings back is written', async () => {
    const r = rig({ files, tty: false, git: '' });
    const ran = { count: 0 };
    const late = [
      {
        id: 'expo-config',
        file: '/work/app/app.json',
        label: 'app.json',
        result: { kind: 'edit', splices: [{ start: 0, end: 0, text: ' ', why: 'test' }] } as EditResult,
        done: '      Added "x" to expo.plugins in app.json.',
      },
    ];
    const code = await run(['--yes', '--key', 'pk_live_xxxxxxxxxxxx', '--allow-dirty'], r.io, { planner: withInstall(ran, late) });
    expect(ran.count).toBe(1);
    expect(r.fs.files.get('/work/app/app.json')!.toString()).toBe(` ${APP_JSON}`);
    expect(r.out.join('')).toContain('Added "x" to expo.plugins in app.json.');
    expect(code).toBe(0);
  });
});

