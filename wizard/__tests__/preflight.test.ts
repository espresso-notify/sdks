import { EventEmitter } from 'events';
import path from 'path';
import { createHash } from 'crypto';
import { parseArgs } from '../src/args';
import type { Detection } from '../src/detect';
import { pushLibraries } from '../src/detect';
import { canAsk, lockFileFor, parsePorcelain, preflight, type PreflightIo } from '../src/preflight';
import type { ChildLike, SpawnFn } from '../src/spawn';
import { memfs, type MemFs } from './helpers/memfs';

const ROOT = '/work/app';
const TMP = '/sys/tmp';

function detection(deps: Record<string, string> = {}): Detection {
  return {
    root: ROOT,
    kind: 'expo',
    pkg: { dependencies: deps },
    expoSdk: 53,
    reactNative: null,
    packageManager: 'npm',
    language: 'ts',
    rootComponent: 'App.tsx',
    push: pushLibraries(deps),
  };
}

interface Rig {
  io: PreflightIo;
  fs: MemFs;
  out: string[];
  err: string[];
  confirms: string[];
  gitCalls: string[][];
  interrupts: (() => void)[];
  exits: (() => void)[];
  alive: Set<number>;
}

function rig(opts: { git?: string | null; tty?: boolean; env?: Record<string, string>; answers?: ('yes' | 'no')[]; lock?: string } = {}): Rig {
  const fs = memfs(opts.lock !== undefined ? { [`${TMP}/lock-placeholder`]: '' } : { '/work/app/package.json': '{}' });
  const out: string[] = [];
  const err: string[] = [];
  const confirms: string[] = [];
  const gitCalls: string[][] = [];
  const interrupts: (() => void)[] = [];
  const exits: (() => void)[] = [];
  const alive = new Set<number>();
  const answers = [...(opts.answers ?? [])];
  const spawn: SpawnFn = (file, args) => {
    gitCalls.push([file, ...args]);
    const child = new EventEmitter() as EventEmitter & ChildLike;
    const stdout = new EventEmitter();
    (child as { stdout: unknown }).stdout = stdout;
    setImmediate(() => {
      if (opts.git === null || opts.git === undefined) child.emit('close', 128);
      else {
        stdout.emit('data', Buffer.from(opts.git));
        child.emit('close', 0);
      }
    });
    return child;
  };
  const io: PreflightIo = {
    fs,
    path: path.posix,
    spawn,
    platform: 'linux',
    env: opts.env ?? {},
    isTTY: opts.tty ?? false,
    out: (t) => void out.push(t),
    err: (t) => void err.push(t),
    ask: async () => '',
    confirm: async (question) => {
      confirms.push(question);
      return answers.shift() ?? 'no';
    },
    tmpdir: () => TMP,
    pid: 4242,
    isAlive: (pid) => alive.has(pid),
    onInterrupt: (h) => {
      interrupts.push(h);
      return () => void interrupts.splice(interrupts.indexOf(h), 1);
    },
    onExit: (h) => {
      exits.push(h);
      return () => void exits.splice(exits.indexOf(h), 1);
    },
  };
  return { io, fs, out, err, confirms, gitCalls, interrupts, exits, alive };
}

const go = (r: Rig, argv: string[] = [], deps: Record<string, string> = {}) => preflight(r.io, parseArgs(argv), detection(deps));
const lockPath = `${TMP}/espresso-notify-wizard-${createHash('sha256').update(ROOT).digest('hex').slice(0, 16)}.lock`;

describe('other push libraries (SW2-02.9)', () => {
  const conflicting = { 'react-native-onesignal': '5.0.0' };

  it('asks on a terminal with No as the default and stops on No without changing a file', async () => {
    const r = rig({ git: '', tty: true, answers: ['no'] });
    expect(await go(r, [], conflicting)).toEqual({ ok: false, code: 1 });
    expect(r.confirms).toEqual(['Install Espresso Notify next to it anyway?']);
    expect(r.fs.writes.filter((w) => !w.includes(TMP))).toEqual([]);
    expect(r.out.join('')).toContain('react-native-onesignal');
  });

  it('goes on after a yes on a terminal and with --allow-other-push', async () => {
    const yes = rig({ git: '', tty: true, answers: ['yes'] });
    expect((await go(yes, [], conflicting)).ok).toBe(true);
    const flag = rig({ git: '' });
    expect((await go(flag, ['--allow-other-push'], conflicting)).ok).toBe(true);
    expect(flag.confirms).toEqual([]);
  });

  it('without a terminal exits 1 naming --allow-other-push and asks nothing', async () => {
    const r = rig({ git: '' });
    expect(await go(r, [], conflicting)).toEqual({ ok: false, code: 1 });
    expect(r.err.join('')).toContain('--allow-other-push');
    expect(r.confirms).toEqual([]);
  });

  it('a compatible library (expo-notifications, Firebase) never stops the run', async () => {
    const r = rig({ git: '' });
    expect((await go(r, [], { 'expo-notifications': '1.0.0', '@react-native-firebase/messaging': '21.0.0' })).ok).toBe(true);
  });
});

describe('git tree (SW2-02.10, .15)', () => {
  const dirty = ' M App.tsx\0?? new.txt\0R  b.txt\0a.txt\0';

  it('reads git status --porcelain=v1 -z of the app folder, without a shell, and parses renames', async () => {
    expect(parsePorcelain(dirty)).toEqual(['App.tsx', 'new.txt', 'b.txt']);
    const r = rig({ git: dirty, tty: true, answers: ['no'] });
    await go(r);
    expect(r.gitCalls[0]).toEqual(['git', '--no-optional-locks', 'status', '--porcelain=v1', '-z', '--', '.']);
  });

  it('lists the changed and untracked files and asks with No as the default; No exits 1', async () => {
    const r = rig({ git: dirty, tty: true, answers: ['no'] });
    expect(await go(r)).toEqual({ ok: false, code: 1 });
    expect(r.out.join('')).toContain('  App.tsx');
    expect(r.out.join('')).toContain('  new.txt');
    expect(r.confirms).toEqual(['Continue anyway?']);
  });

  it('a yes goes on; --allow-dirty neither asks nor runs git', async () => {
    const yes = rig({ git: dirty, tty: true, answers: ['yes'] });
    expect((await go(yes)).ok).toBe(true);
    const allowed = rig({ git: dirty });
    expect((await go(allowed, ['--allow-dirty'])).ok).toBe(true);
    expect(allowed.gitCalls).toEqual([]);
    expect(allowed.confirms).toEqual([]);
  });

  it('without a terminal, in CI or with --yes a dirty tree exits 1 and nothing is asked', async () => {
    for (const [argv, opts] of [
      [[], {}],
      [[], { tty: true, env: { CI: 'true' } }],
      [['--yes'], { tty: true }],
    ] as const) {
      const r = rig({ git: dirty, ...opts });
      expect(await go(r, [...argv])).toEqual({ ok: false, code: 1 });
      expect(r.err.join('')).toContain('--allow-dirty');
      expect(r.confirms).toEqual([]);
    }
  });

  it('a folder outside git asks (No by default); without a terminal exits 1; --yes goes on with a warning', async () => {
    const asked = rig({ git: null, tty: true, answers: ['no'] });
    expect(await go(asked)).toEqual({ ok: false, code: 1 });
    expect(asked.confirms).toEqual(['Continue without git?']);
    const silent = rig({ git: null });
    expect(await go(silent)).toEqual({ ok: false, code: 1 });
    const yes = rig({ git: null });
    expect((await go(yes, ['--yes'])).ok).toBe(true);
    expect(yes.out.join('')).toContain('not in a git repository');
  });

  it('a clean tree goes on without a question', async () => {
    const r = rig({ git: '', tty: true });
    expect((await go(r)).ok).toBe(true);
    expect(r.confirms).toEqual([]);
  });

  it.each([
    ['ESPRESSO_NO_GIT_STATUS', '1'],
    ['EXPO_NO_GIT_STATUS', '1'],
    ['EXPO_NO_GIT_STATUS', 'true'],
  ])('%s=%s counts as --allow-dirty: git is not run, nothing is asked or refused', async (name, value) => {
    const r = rig({ git: dirty, env: { [name]: value } });
    expect((await go(r)).ok).toBe(true);
    expect(r.gitCalls).toEqual([]);
  });

  it('a dry run does not ask git (nothing will be written)', async () => {
    const r = rig({ git: dirty });
    expect((await go(r, ['--dry-run'])).ok).toBe(true);
    expect(r.gitCalls).toEqual([]);
  });
});

describe('lock (SW2-02.13)', () => {
  it('is a file in the system temp folder named by a hash of the app path, with the pid, and nothing in the project', async () => {
    const r = rig({ git: '' });
    expect(lockFileFor({ path: path.posix, tmpdir: () => TMP, platform: 'linux' }, ROOT)).toBe(lockPath);
    const result = await go(r);
    expect(result.ok).toBe(true);
    expect(r.fs.files.get(lockPath)?.toString()).toBe('4242');
    expect(r.fs.writes.every((w) => w.includes(TMP))).toBe(true);
    expect([...r.fs.files.keys()].filter((f) => f.startsWith(ROOT) && !f.endsWith('package.json'))).toEqual([]);
  });

  it('a live process holding it exits 1 and touches nothing else', async () => {
    const r = rig({ git: '' });
    r.fs.files.set(lockPath, Buffer.from('777'));
    r.alive.add(777);
    expect(await go(r)).toEqual({ ok: false, code: 1 });
    expect(r.err.join('')).toContain('process 777');
    expect(r.fs.files.get(lockPath)?.toString()).toBe('777');
    expect(r.gitCalls).toEqual([]);
  });

  it('a process that is gone is ignored and the lock becomes ours', async () => {
    const r = rig({ git: '' });
    r.fs.files.set(lockPath, Buffer.from('777'));
    expect((await go(r)).ok).toBe(true);
    expect(r.fs.files.get(lockPath)?.toString()).toBe('4242');
  });

  it('is deleted on release, on Ctrl+C and on exit, and by a refusal after it was taken', async () => {
    const released = rig({ git: '' });
    const first = await go(released);
    if (first.ok) first.release();
    expect(released.fs.files.has(lockPath)).toBe(false);
    expect(released.interrupts).toHaveLength(0);

    const ctrlC = rig({ git: '' });
    await go(ctrlC);
    expect(ctrlC.fs.files.has(lockPath)).toBe(true);
    ctrlC.interrupts[0]();
    expect(ctrlC.fs.files.has(lockPath)).toBe(false);

    const exiting = rig({ git: '' });
    await go(exiting);
    exiting.exits[0]();
    expect(exiting.fs.files.has(lockPath)).toBe(false);

    const refused = rig({ git: ' M x\0' });
    await go(refused);
    expect(refused.fs.files.has(lockPath)).toBe(false);
  });
});

describe('non-interactive mode (SW2-02.11)', () => {
  it('canAsk is false without a terminal, in CI and with --yes, true on a terminal', () => {
    expect(canAsk({ isTTY: false, env: {} }, { yes: false })).toBe(false);
    expect(canAsk({ isTTY: true, env: { CI: '1' } }, { yes: false })).toBe(false);
    expect(canAsk({ isTTY: true, env: { CI: 'false' } }, { yes: false })).toBe(true);
    expect(canAsk({ isTTY: true, env: {} }, { yes: true })).toBe(false);
    expect(canAsk({ isTTY: true, env: {} }, { yes: false })).toBe(true);
  });
});
