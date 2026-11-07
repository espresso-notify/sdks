/**
 * The root guard: whether a path the wizard is about to write is inside the app folder, without a symbolic link on the way.
 * A link is refused wherever it points (inside the app too): the file the wizard shows in the diff is the file it writes.
 */
import type { EngineIo } from './io';
import { WriteError } from './writer';

export type Containment = { ok: true; real: string } | { ok: false; reason: 'outside' | 'symlink' | 'unreadable' };

type ContainIo = Pick<EngineIo, 'fs' | 'path'>;

const codeOf = (error: unknown): string => String((error as { code?: unknown } | null)?.code ?? '');

/**
 * Resolves `file` (absolute, or relative to `root`) against the real path of `root`. Every part of the path that exists is
 * looked at with `lstat`: a symbolic link is refused. The parts that do not exist yet are added as they are, since nothing
 * can point anywhere from a folder that is not there. The root itself may be a link (a folder mounted by link): its real
 * path is the base.
 */
export function resolveWithin(io: ContainIo, root: string, file: string): Containment {
  const { fs, path } = io;
  let realRoot: string;
  try {
    realRoot = fs.realpathSync(root);
  } catch {
    return { ok: false, reason: 'unreadable' };
  }
  const absolute = path.resolve(root, file);
  const under = (base: string): string | null => {
    const rel = path.relative(path.resolve(base), absolute);
    return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel)) ? rel : null;
  };
  const rel = under(root) ?? under(realRoot);
  if (rel === null) return { ok: false, reason: 'outside' };

  let current = realRoot;
  const segments = rel === '' ? [] : rel.split(path.sep).filter((segment) => segment !== '' && segment !== '.');
  let missing = false;
  for (const segment of segments) {
    current = path.join(current, segment);
    if (missing) continue;
    try {
      if (fs.lstatSync(current).isSymbolicLink()) return { ok: false, reason: 'symlink' };
    } catch (error) {
      const code = codeOf(error);
      if (code === 'ENOENT') missing = true;
      else if (code !== 'ENOTDIR') return { ok: false, reason: 'unreadable' };
    }
  }
  return { ok: true, real: current };
}

/** The real path of `file` when it is inside `root`; otherwise a `WriteError` that says why and nothing is written. */
export function assertWithin(io: ContainIo, root: string, file: string): string {
  const result = resolveWithin(io, root, file);
  if (result.ok) return result.real;
  if (result.reason === 'outside') throw new WriteError('Failed', file, `${file} is outside the app folder, so the wizard did not write it.`, 'outside');
  if (result.reason === 'symlink') throw new WriteError('Failed', file, `${file} is, or is inside, a symbolic link, so the wizard did not write it.`, 'symlink');
  throw new WriteError('Failed', file, `Could not check where ${file} is (the app folder cannot be read).`, 'unreadable');
}
