// feature: platform.installer
// SWW-02.1, .7, .9 and the edge case of a package without the export: the install of the web package and the worker it brings.
import { EventEmitter } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from '../../src/args';
import { detectProject } from '../../src/detect';
import { applySplices } from '../../src/engine/splice';
import type { ChildLike, SpawnFn, SpawnOptions } from '../../src/spawn';
import { installCommand, installInvocation, webInstallStep, workerOutcome, workerPath, workerPreview, type WebInstallIo } from '../../src/web/install';
import { memfs } from '../helpers/memfs';
import { FAKE_WORKER } from '../helpers/web';

const ROOT = '/work/app';
const WORKER = FAKE_WORKER;
const PKG = {
  [`${ROOT}/node_modules/@espresso-notify/web/package.json`]: JSON.stringify({ name: '@espresso-notify/web', version: '0.2.0', exports: { './sw.js': './dist/sw.js' } }),
  [`${ROOT}/node_modules/@espresso-notify/web/dist/sw.js`]: WORKER,
};
const WEB = { publicDir: 'public', base: null } as const;

interface Call {
  file: string;
  args: string[];
  options: SpawnOptions;
}

function world(files: Record<string, string>, opts: { exit?: number; spawnError?: Error; platform?: string; installs?: Record<string, string> } = {}) {
  const fs = memfs(files);
  const calls: Call[] = [];
  const out: string[] = [];
  const err: string[] = [];
  const spawn: SpawnFn = (file, args, options) => {
    calls.push({ file, args, options });
    if (opts.spawnError) throw opts.spawnError;
    const child = new EventEmitter() as EventEmitter & ChildLike;
    setImmediate(() => {
      // what the manager does to the project when it works
      if ((opts.exit ?? 0) === 0) for (const [file2, text] of Object.entries(opts.installs ?? {})) fs.writeFileSync(file2, Buffer.from(text));
      child.emit('close', opts.exit ?? 0);
    });
    return child;
  };
  const io: WebInstallIo = { fs, path: path.posix, spawn, platform: opts.platform ?? 'linux', env: {}, out: (t) => void out.push(t), err: (t) => void err.push(t), pid: 1 };
  return { io, fs, calls, out, err };
}

describe('the command of each package manager (SWW-02.1)', () => {
  it.each([
    ['npm', 'npm', ['install', '@espresso-notify/web'], 'npm install @espresso-notify/web'],
    ['yarn', 'yarn', ['add', '@espresso-notify/web'], 'yarn add @espresso-notify/web'],
    ['pnpm', 'pnpm', ['add', '@espresso-notify/web'], 'pnpm add @espresso-notify/web'],
    ['bun', 'bun', ['add', '@espresso-notify/web'], 'bun add @espresso-notify/web'],
  ] as const)('%s', (manager, tool, args, line) => {
    expect(installInvocation(manager)).toEqual({ tool, args });
    expect(installCommand(manager)).toBe(line);
  });

  it('the manager is the one of the lock file, and --pm decides when there are several or none', async () => {
    const detect = async (files: Record<string, string>, argv: string[] = []) => {
      const io = { fs: memfs(files), path: path.posix, cwd: ROOT, isTTY: false, env: {}, out: () => undefined, err: () => undefined, ask: async () => '' };
      const found = await detectProject(io, parseArgs(argv));
      return found.ok ? installCommand(found.detection.packageManager) : null;
    };
    const base = { [`${ROOT}/package.json`]: JSON.stringify({ dependencies: { next: '15.0.0' } }) };
    expect(await detect({ ...base, [`${ROOT}/yarn.lock`]: '' })).toBe('yarn add @espresso-notify/web');
    expect(await detect({ ...base, [`${ROOT}/pnpm-lock.yaml`]: '' })).toBe('pnpm add @espresso-notify/web');
    expect(await detect({ ...base, [`${ROOT}/bun.lock`]: '' })).toBe('bun add @espresso-notify/web');
    expect(await detect({ ...base, [`${ROOT}/package-lock.json`]: '' })).toBe('npm install @espresso-notify/web');
    expect(await detect({ ...base, [`${ROOT}/yarn.lock`]: '', [`${ROOT}/package-lock.json`]: '' }, ['--pm', 'pnpm'])).toBe('pnpm add @espresso-notify/web');
  });
});

describe('running the install (SWW-02.1)', () => {
  it('shows the command, starts the manager as a file with a list of arguments and no shell, in the app folder', async () => {
    const w = world(PKG);
    const step = webInstallStep(w.io, ROOT, 'pnpm', WEB);
    expect(step.command).toBe('pnpm add @espresso-notify/web');
    await step.run();
    expect(w.out.join('')).toContain('Running: pnpm add @espresso-notify/web');
    expect(w.calls).toHaveLength(1);
    expect(w.calls[0]).toMatchObject({ file: 'pnpm', args: ['add', '@espresso-notify/web'] });
    expect(w.calls[0].options).toMatchObject({ cwd: ROOT, shell: false, windowsHide: true, stdio: 'inherit' });
  });

  it('on Windows it goes through cmd.exe with the arguments of the closed list, still without a shell', async () => {
    const w = world(PKG, { platform: 'win32' });
    await webInstallStep(w.io, ROOT, 'npm', WEB).run();
    expect(w.calls[0].file).toMatch(/cmd\.exe$/i);
    expect(w.calls[0].args).toEqual(['/d', '/s', '/c', 'npm', 'install', '@espresso-notify/web']);
    expect(w.calls[0].options.shell).toBe(false);
  });

  it('returns the worker of the installed package as an edit that depends on the install (late), with the report line and no full body', async () => {
    const w = world({}, { installs: PKG });
    const outcome = await webInstallStep(w.io, ROOT, 'npm', WEB).run();
    expect(outcome.stop).toBeUndefined();
    expect(outcome.late).toHaveLength(1);
    const item = outcome.late[0];
    expect(item).toMatchObject({ id: 'web-worker', file: `${ROOT}/public/push/espressonotify/espresso-notify-sw.js`, label: 'public/push/espressonotify/espresso-notify-sw.js', create: true });
    expect(item.result.kind === 'edit' && applySplices(Buffer.alloc(0), item.result.splices).toString()).toContain(WORKER);
    expect(item.summary).toContain('Create public/push/espressonotify/espresso-notify-sw.js');
    expect(outcome.manual).toEqual([]);
  });

  it('a worker the person has that differs becomes a manual step and the checks of the plan come along', async () => {
    const w = world({ [`${ROOT}/public/push/espressonotify/espresso-notify-sw.js`]: 'mine\n', [`${ROOT}/public/sw.js`]: 'other' }, { installs: PKG });
    const outcome = await webInstallStep(w.io, ROOT, 'npm', WEB).run();
    expect(outcome.late).toEqual([]);
    expect(outcome.manual).toHaveLength(1);
    expect(outcome.manual[0].line).toContain('if it is an older copy of the Espresso Notify worker, replace it with this file');
    expect(outcome.checks.join(' ')).toContain('public/sw.js is another service worker');
  });
});

describe('an install that fails (SWW-02.7)', () => {
  it.each([
    ['exit 1', { exit: 1 }, 'exit code 1'],
    ['npm cannot start', { spawnError: new Error('spawn npm ENOENT') }, 'spawn npm ENOENT'],
  ])('%s: stops with the cause, writes no file and offers the command to run by hand', async (_name, opts, cause) => {
    const w = world(PKG, opts);
    const outcome = await webInstallStep(w.io, ROOT, 'npm', WEB).run();
    expect(outcome.stop).toContain(cause);
    expect(outcome.stop).toContain('npm install @espresso-notify/web');
    expect(outcome.late).toEqual([]);
    expect(outcome.manual).toEqual([]);
    expect(w.fs.writes.filter((entry) => !entry.includes('node_modules'))).toEqual([]);
    expect(w.err.join('')).toContain('The install did not finish');
  });

  it('a package without the ./sw.js export asks for an update and stops', async () => {
    const old = { [`${ROOT}/node_modules/@espresso-notify/web/package.json`]: JSON.stringify({ name: '@espresso-notify/web', version: '0.0.9' }) };
    const w = world({}, { installs: old });
    const outcome = await webInstallStep(w.io, ROOT, 'npm', WEB).run();
    expect(outcome.stop).toContain('has no `./sw.js` export');
    expect(outcome.stop).toContain('@espresso-notify/web@latest');
    expect(outcome.late).toEqual([]);
  });

  it('a package that is not in node_modules after a good install stops', async () => {
    const w = world({});
    const outcome = await webInstallStep(w.io, ROOT, 'npm', WEB).run();
    expect(outcome.stop).toContain('is not in node_modules after the install');
  });
});

describe('the dry run and the preview (SWW-02.9)', () => {
  it('the preview names the file that would be created and invents no bytes; nothing is run by the preview', () => {
    const w = world({});
    const step = webInstallStep(w.io, ROOT, 'npm', WEB);
    expect(w.calls).toEqual([]);
    expect(step.preview).toHaveLength(1);
    expect(step.preview[0]).toMatchObject({ id: 'web-worker', create: true, would: 'Would create: public/push/espressonotify/espresso-notify-sw.js' });
    expect(step.preview[0].summary).toContain('copied from the package after it is installed');
    expect(step.preview[0].result.kind === 'edit' && step.preview[0].result.splices.map((s) => s.text)).toEqual(['']);
  });

  it('a public folder that is not known has no preview (the worker is a manual step in the plan)', () => {
    expect(workerPreview({ fs: memfs({}), path: path.posix }, ROOT, { publicDir: null })).toBeNull();
    expect(workerPath({ publicDir: null })).toBeNull();
    expect(workerPath({ publicDir: '.' })).toBe('push/espressonotify/espresso-notify-sw.js');
    expect(workerPath({ publicDir: 'static' })).toBe('static/push/espressonotify/espresso-notify-sw.js');
  });

  it('workerOutcome on a project where the package is already installed plans the file without running anything', () => {
    const w = world(PKG);
    const outcome = workerOutcome(w.io, ROOT, WEB);
    expect(outcome.late[0].file).toBe(`${ROOT}/public/push/espressonotify/espresso-notify-sw.js`);
    expect(w.calls).toEqual([]);
  });
});

describe('the bundle holds no copy of the worker (SWW-02.3)', () => {
  const dist = path.resolve(__dirname, '..', '..', 'dist', 'wizard.js');
  const worker = path.resolve(__dirname, '..', '..', '..', 'sdk-web', 'src', 'sw.ts');

  it('no long line of the worker of the SDK is in dist/wizard.js', () => {
    if (!existsSync(dist) || !existsSync(worker)) return;
    const bundle = readFileSync(dist, 'utf8');
    const lines = readFileSync(worker, 'utf8').split('\n').map((line) => line.trim()).filter((line) => line.length >= 50 && !line.startsWith('//') && !line.startsWith('*') && !line.startsWith('/*'));
    expect(lines.length).toBeGreaterThan(10);
    expect(lines.filter((line) => bundle.includes(line))).toEqual([]);
  });
});
