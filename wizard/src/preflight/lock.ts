import { createHash } from 'node:crypto';
import type { Io } from '../spawn';

export type LockResult = { ok: true; release: () => void } | { ok: false; pid: number };

/**
 * The lock of a run on one app folder. It is a file in the temporary folder of the system, named by a hash of the folder, with
 * the process id inside: nothing is created in the project. A lock whose process is gone is ignored. It is deleted when the run
 * ends, also by Ctrl+C or a signal.
 */
export function lockFileFor(io: Pick<Io, 'path' | 'tmpdir' | 'platform'>, appRoot: string): string {
  const resolved = io.path.resolve(appRoot);
  const key = io.platform === 'win32' ? resolved.toLowerCase() : resolved;
  const hash = createHash('sha256').update(key).digest('hex').slice(0, 16);
  return io.path.join(io.tmpdir(), `espresso-notify-wizard-${hash}.lock`);
}

/** The lock file exists and belongs to another user of the machine (the folder is shared); `false` when the system does not say. */
function ownedByAnother(io: Pick<Io, 'fs'>, file: string): boolean {
  try {
    const owner = (io.fs.lstatSync(file) as { uid?: number }).uid;
    const me = process.getuid?.();
    return typeof owner === 'number' && typeof me === 'number' && owner !== me;
  } catch {
    return false;
  }
}

export function acquireLock(
  io: Pick<Io, 'fs' | 'path' | 'tmpdir' | 'platform' | 'pid' | 'isAlive' | 'onInterrupt' | 'onExit'> & { homedir?: () => string },
  appRoot: string,
): LockResult {
  const shared = lockFileFor(io, appRoot);
  // The names in the shared temporary folder are predictable (the hash of the folder, then the user id), so another user can sit on both and block this
  // run for good (audit 2, A2-10, round 3). A lock that is not ours is never read, deleted or taken as ours: the last name is in a folder of the home of
  // the user, made with mode 0700, which no other user can write.
  const candidates: { name: string; private: boolean }[] = [{ name: shared, private: false }];
  if (typeof process.getuid === 'function') candidates.push({ name: shared.replace(/\.lock$/, `-${process.getuid()}.lock`), private: false });
  const home = io.homedir?.();
  if (home) candidates.push({ name: io.path.join(home, '.cache', 'espresso-notify-wizard', io.path.basename(shared)), private: true });
  let file = shared;
  let created = false;
  let usable = false;
  for (const candidate of candidates) {
    file = candidate.name;
    if (candidate.private && io.fs.mkdirSync) {
      try {
        const dir = io.path.dirname(file);
        io.fs.mkdirSync(dir, { recursive: true });
        io.fs.chmodSync(dir, 0o700);
      } catch {
        continue;
      }
    }
    try {
      io.fs.writeFileSync(file, Buffer.from(String(io.pid)), { flag: 'wx', mode: 0o600 });
      created = true;
      usable = true;
      break;
    } catch (error) {
      if ((error as { code?: string }).code !== 'EEXIST') {
        if (candidate === candidates[candidates.length - 1]) throw error;
        continue;
      }
    }
    if (!ownedByAnother(io, file)) {
      usable = true;
      break;
    }
  }
  if (!usable) return { ok: false, pid: 0 };
  const create = (): boolean => {
    try {
      io.fs.writeFileSync(file, Buffer.from(String(io.pid)), { flag: 'wx', mode: 0o600 });
      return true;
    } catch (error) {
      if ((error as { code?: string }).code === 'EEXIST') return false;
      throw error;
    }
  };
  if (!created) {
    let other = NaN;
    try {
      other = parseInt(io.fs.readFileSync(file).toString('utf8').trim(), 10);
    } catch {
      // unreadable: treated as a lock nobody holds
    }
    if (Number.isInteger(other) && other > 0 && other !== io.pid && io.isAlive(other)) return { ok: false, pid: other };
    try {
      io.fs.unlinkSync(file);
    } catch {
      // someone else removed it first
    }
    if (!create()) return { ok: false, pid: 0 };
  }
  let released = false;
  const stops: (() => void)[] = [];
  const release = (): void => {
    if (released) return;
    released = true;
    for (const stop of stops) stop();
    try {
      io.fs.unlinkSync(file);
    } catch {
      // already gone
    }
  };
  stops.push(io.onInterrupt(release), io.onExit(release));
  return { ok: true, release };
}
