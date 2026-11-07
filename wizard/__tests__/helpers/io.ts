import { EventEmitter } from 'events';
import path from 'path';
import type { Io, ChildLike, SpawnFn } from '../../src/spawn';
import { memfs, type MemFs } from './memfs';

export interface Rig {
  io: Io;
  fs: MemFs;
  out: string[];
  err: string[];
  /** Everything the run did that a test may order: `git`, `fetch`, `browser`, `confirm`, `ask`. */
  trace: string[];
  asked: string[];
  answers: string[];
  confirms: ('yes' | 'no' | 'all')[];
  interrupts: (() => void)[];
  exits: (() => void)[];
  clock: { now: number };
  sleeps: number[];
  spawned: { file: string; args: string[] }[];
  /** The project writes: those not in the temp folder of the system. */
  projectWrites(): string[];
}

export interface RigOptions {
  files?: Record<string, string>;
  cwd?: string;
  tty?: boolean;
  env?: Record<string, string>;
  /** The output of `git status --porcelain`; `null` is no repository. */
  git?: string | null;
  platform?: string;
}

export const TMP = '/sys/tmp';

export function rig(opts: RigOptions = {}): Rig {
  const fs = memfs(opts.files ?? {});
  const out: string[] = [];
  const err: string[] = [];
  const trace: string[] = [];
  const asked: string[] = [];
  const answers: string[] = [];
  const confirms: ('yes' | 'no' | 'all')[] = [];
  const interrupts: (() => void)[] = [];
  const exits: (() => void)[] = [];
  const sleeps: number[] = [];
  const spawned: { file: string; args: string[] }[] = [];
  const clock = { now: 1_000_000 };
  const spawn: SpawnFn = (file, args) => {
    spawned.push({ file, args });
    if (file === 'git') trace.push('git');
    const child = new EventEmitter() as EventEmitter & ChildLike;
    const stdout = new EventEmitter();
    (child as { stdout: unknown }).stdout = stdout;
    (child as { stderr: unknown }).stderr = new EventEmitter();
    setImmediate(() => {
      if (file === 'git') {
        if (opts.git === null) child.emit('close', 128);
        else {
          stdout.emit('data', Buffer.from(opts.git ?? ''));
          child.emit('close', 0);
        }
      } else child.emit('close', 0);
    });
    return child;
  };
  const io: Io = {
    fs,
    path: path.posix,
    platform: opts.platform ?? 'linux',
    sleep: async (ms) => {
      sleeps.push(ms);
      clock.now += ms;
    },
    cwd: opts.cwd ?? '/work/app',
    isTTY: opts.tty ?? false,
    out: (t) => void out.push(t),
    err: (t) => void err.push(t),
    confirm: async (question) => {
      trace.push('confirm');
      asked.push(question);
      return confirms.shift() ?? 'no';
    },
    env: opts.env ?? {},
    spawn,
    now: () => clock.now,
    tmpdir: () => TMP,
    pid: 4242,
    isAlive: () => false,
    onInterrupt: (h) => {
      interrupts.push(h);
      return () => void interrupts.splice(interrupts.indexOf(h), 1);
    },
    onExit: (h) => {
      exits.push(h);
      return () => void exits.splice(exits.indexOf(h), 1);
    },
    fetch: (async () => {
      trace.push('fetch');
      throw new Error('no network in this test');
    }) as unknown as typeof fetch,
    randomBytes: (n) => Buffer.alloc(n, 9),
    openBrowser: async () => {
      trace.push('browser');
      return true;
    },
    ask: async (q) => {
      trace.push('ask');
      asked.push(q);
      return answers.shift() ?? '';
    },
  };
  return {
    io,
    fs,
    out,
    err,
    trace,
    asked,
    answers,
    confirms,
    interrupts,
    exits,
    clock,
    sleeps,
    spawned,
    projectWrites: () => fs.writes.filter((w) => !w.includes(TMP)),
  };
}

export const APP_FILES = {
  '/work/app/package.json': JSON.stringify({ name: 'app', dependencies: { expo: '~53.0.0' } }),
  '/work/app/App.tsx': 'export default function App() {}\n',
  '/work/app/tsconfig.json': '{}',
};
