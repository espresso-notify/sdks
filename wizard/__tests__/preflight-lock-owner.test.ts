import path from 'path';
import { acquireLock, lockFileFor } from '../src/preflight/lock';
import { memfs } from './helpers/memfs';

// feature: setup-wizard-security (SWS-18, audit 2 A2-10)

describe('a lock file held by another user does not block the run (A2-10)', () => {
  it('uses a lock named with the user id when the shared name belongs to someone else', () => {
    const fs = memfs({});
    const base = lockFileFor({ path: path.posix, tmpdir: () => '/tmp', platform: 'linux' }, '/work/app');
    fs.files.set(base, Buffer.from('1'));
    const real = fs.lstatSync.bind(fs);
    (fs as { lstatSync: unknown }).lstatSync = (p: string) => ({ ...real(p), uid: p === base ? 0 : 501 });
    const spy = jest.spyOn(process, 'getuid').mockReturnValue(501);
    try {
      const result = acquireLock(
        { fs, path: path.posix, tmpdir: () => '/tmp', platform: 'linux', pid: 4242, isAlive: () => true, onInterrupt: () => () => undefined, onExit: () => () => undefined },
        '/work/app',
      );
      expect(result.ok).toBe(true);
      expect(fs.files.get(base)?.toString()).toBe('1');
      expect(fs.files.get(base.replace(/\.lock$/, '-501.lock'))?.toString()).toBe('4242');
    } finally {
      spy.mockRestore();
    }
  });
});

// A2-10 (round 3): the fallback name with the user id is as predictable as the first, so both can be held by another user.
describe('both shared lock names held by another user (A2-10, round 3)', () => {
  const mk = () => {
    const fs = memfs({});
    const tmp = (p: string) => lockFileFor({ path: path.posix, tmpdir: () => '/tmp', platform: 'linux' }, '/work/app') === p || p.startsWith('/tmp/');
    const base = lockFileFor({ path: path.posix, tmpdir: () => '/tmp', platform: 'linux' }, '/work/app');
    const second = base.replace(/\.lock$/, '-501.lock');
    fs.files.set(base, Buffer.from('1'));
    fs.files.set(second, Buffer.from('1'));
    const real = fs.lstatSync.bind(fs);
    (fs as { lstatSync: unknown }).lstatSync = (p: string) => ({ ...real(p), uid: tmp(p) ? 0 : 501 });
    const io = (alive: boolean) => ({ fs, path: path.posix, tmpdir: () => '/tmp', homedir: () => '/home/ana', platform: 'linux' as const, pid: 4242, isAlive: () => alive, onInterrupt: () => () => undefined, onExit: () => () => undefined });
    return { fs, base, second, io };
  };

  it('takes its lock in a folder of the home of the user and never reads or deletes the files of the other user', () => {
    const { fs, base, second, io } = mk();
    const spy = jest.spyOn(process, 'getuid').mockReturnValue(501);
    try {
      const result = acquireLock(io(true), '/work/app');
      expect(result.ok).toBe(true);
      expect(fs.files.get(base)?.toString()).toBe('1');
      expect(fs.files.get(second)?.toString()).toBe('1');
      expect(fs.files.get(`/home/ana/.cache/espresso-notify-wizard/${path.posix.basename(base)}`)?.toString()).toBe('4242');
    } finally {
      spy.mockRestore();
    }
  });

  it('refuses without touching the shared names when there is no home folder to use', () => {
    const { fs, base, second, io } = mk();
    const spy = jest.spyOn(process, 'getuid').mockReturnValue(501);
    try {
      const result = acquireLock({ ...io(true), homedir: undefined }, '/work/app');
      expect(result).toEqual({ ok: false, pid: 0 });
      expect(fs.files.get(base)?.toString()).toBe('1');
      expect(fs.files.get(second)?.toString()).toBe('1');
    } finally {
      spy.mockRestore();
    }
  });
});

// Round 4: the folder of the home is private only if it is created and set to 0700 before the lock is written in it.
describe('the private lock folder (SWS-18, round 4)', () => {
  const setup = (chmodFails = false) => {
    const fs = memfs({});
    const base = lockFileFor({ path: path.posix, tmpdir: () => '/tmp', platform: 'linux' }, '/work/app');
    fs.files.set(base, Buffer.from('1'));
    fs.files.set(base.replace(/\.lock$/, '-501.lock'), Buffer.from('1'));
    const real = fs.lstatSync.bind(fs);
    (fs as { lstatSync: unknown }).lstatSync = (p: string) => ({ ...real(p), uid: p.startsWith('/tmp/') ? 0 : 501 });
    const calls: string[] = [];
    const writeReal = fs.writeFileSync.bind(fs);
    (fs as { mkdirSync: unknown }).mkdirSync = (dir: string, opts: unknown) => void calls.push(`mkdir ${dir} ${JSON.stringify(opts)}`);
    (fs as { chmodSync: unknown }).chmodSync = (dir: string, mode: number) => {
      calls.push(`chmod ${dir} ${mode.toString(8)}`);
      if (chmodFails) throw new Error('EPERM');
    };
    (fs as { writeFileSync: unknown }).writeFileSync = (p: string, ...rest: unknown[]) => {
      calls.push(`write ${p}`);
      return (writeReal as (...a: unknown[]) => unknown)(p, ...rest);
    };
    const io = { fs, path: path.posix, tmpdir: () => '/tmp', homedir: () => '/home/ana', platform: 'linux' as const, pid: 4242, isAlive: () => true, onInterrupt: () => () => undefined, onExit: () => () => undefined };
    return { calls, io };
  };

  it('creates the folder and sets it to 0700 before writing the lock in it, and only for the private name', () => {
    const { calls, io } = setup();
    const spy = jest.spyOn(process, 'getuid').mockReturnValue(501);
    try {
      expect(acquireLock(io, '/work/app').ok).toBe(true);
      const dir = '/home/ana/.cache/espresso-notify-wizard';
      const mkdir = calls.indexOf(`mkdir ${dir} {"recursive":true}`);
      const chmod = calls.indexOf(`chmod ${dir} 700`);
      const write = calls.findIndex((c) => c.startsWith(`write ${dir}/`));
      expect(mkdir).toBeGreaterThanOrEqual(0);
      expect(chmod).toBeGreaterThan(mkdir);
      expect(write).toBeGreaterThan(chmod);
      expect(calls.filter((c) => c.startsWith('mkdir') || c.startsWith('chmod'))).toHaveLength(2);
    } finally {
      spy.mockRestore();
    }
  });

  it('does not use the folder when it cannot be made private', () => {
    const { calls, io } = setup(true);
    const spy = jest.spyOn(process, 'getuid').mockReturnValue(501);
    try {
      expect(acquireLock(io, '/work/app')).toEqual({ ok: false, pid: 0 });
      expect(calls.some((c) => c.startsWith('write /home/ana/'))).toBe(false);
    } finally {
      spy.mockRestore();
    }
  });
});
