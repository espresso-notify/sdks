/**
 * Reading what the app declares (SWF-10.3, .4): a path that comes from a file of the app (`src` of a `<script>`, `browser` of
 * `angular.json`) is resolved inside the app folder before anything opens it, and a file is read under a size cap as strict
 * UTF-8 text. The containment is the root guard of the engine: a path outside the folder, an absolute path, a `..` that
 * leaves it and a symbolic link anywhere on the way are refused, wherever the link points. Nothing here writes or runs a file.
 */
import nodePath from 'node:path';
import type { FsIo } from '../detect/fsutil';
import { isInside } from '../detect/fsutil';
import { resolveWithin } from '../engine/contain';
import { load, MAX_SOURCE_BYTES, unsafe, type Source, type Unsafe } from '../js/root-component';

/** A path that names a place on its own, on any system: `/x`, `\x`, `C:\x`, `C:x`, `\\server\share`. */
const isForeignAbsolute = (raw: string): boolean => nodePath.posix.isAbsolute(raw) || nodePath.win32.isAbsolute(raw) || /^[A-Za-z]:/.test(raw);

/**
 * `raw` (written in a file of the app) as an absolute path inside `root`, starting from the folder `base`; why not otherwise.
 * It does not say the file exists.
 */
export function resolveInside(io: FsIo, root: string, base: string, raw: string): string | Unsafe {
  if (raw === '' || raw.includes('\0')) return unsafe('the path is empty or has a null byte');
  if (isForeignAbsolute(raw) || io.path.isAbsolute(raw)) return unsafe(`${raw} is an absolute path, not a file of the app`);
  const absolute = io.path.resolve(base, raw);
  if (!isInside(io, root, absolute)) return unsafe(`${raw} leaves the app folder`);
  const within = resolveWithin(io, root, absolute);
  if (within.ok) return absolute;
  if (within.reason === 'symlink') return unsafe(`${raw} is, or is inside, a symbolic link`);
  if (within.reason === 'outside') return unsafe(`${raw} leaves the app folder`);
  return unsafe('the app folder cannot be read');
}

/** The text of `file` when it is at most `max` bytes, has no NUL byte and is strict UTF-8 (a BOM is kept); why not otherwise. */
export function readBounded(io: FsIo, file: string, max: number = MAX_SOURCE_BYTES): string | Unsafe {
  const name = io.path.basename(file);
  let bytes: Buffer;
  try {
    if (io.fs.statSync(file).size > max) return unsafe(`${name} is larger than 1 MiB`);
    bytes = io.fs.readFileSync(file);
  } catch {
    return unsafe(`${name} could not be read`);
  }
  if (bytes.length > max) return unsafe(`${name} is larger than 1 MiB`);
  if (bytes.includes(0)) return unsafe(`${name} is not a text file`);
  const text = bytes.toString('utf8');
  if (!Buffer.from(text, 'utf8').equals(bytes)) return unsafe(`${name} is not saved as UTF-8 text`);
  return text;
}

/** A file of the app by its path from `root` (written with `/`), read by the two functions above. */
export function readInside(io: FsIo, root: string, rel: string): string | Unsafe {
  const file = resolveInside(io, root, root, rel);
  return typeof file === 'string' ? readBounded(io, file) : file;
}

/** The entry file parsed for an edit: inside the app folder and under the cap first, then the parser of the engine. */
export function loadInside(io: FsIo, root: string, file: string): Source | Unsafe {
  const rel = io.path.relative(root, file).split(io.path.sep).join('/');
  const inside = resolveInside(io, root, root, rel === '' ? file : rel);
  if (typeof inside !== 'string') return inside;
  const text = readBounded(io, inside);
  if (typeof text !== 'string') return text;
  return load(io, root, inside);
}
