import { randomBytes } from 'node:crypto';
import { assertWithin } from './contain';
import type { EngineIo } from './io';

export type WriteErrorCode = 'ReadOnly' | 'Busy' | 'Failed';

/** A file the wizard could not write; the file is as it was. */
export class WriteError extends Error {
  constructor(
    readonly code: WriteErrorCode,
    readonly file: string,
    message: string,
    readonly reason?: string,
  ) {
    super(message);
    this.name = 'WriteError';
  }
}

export interface WriteOptions {
  /** The app folder: the file has to be inside it and no part of its path may be a symbolic link. */
  root: string;
  /** The permission bits of the file; the ones the file has when it exists. */
  mode?: number;
}

/** How many times the rename is repeated on Windows after `EPERM` or `EBUSY` (an editor or a scanner holds the file), and the wait before each. */
export const RENAME_RETRY_WAITS_MS = [50, 100, 200];

const codeOf = (error: unknown): string => String((error as { code?: unknown } | null)?.code ?? '');
const reasonOf = (error: unknown): string => codeOf(error) || (error instanceof Error ? error.message : String(error));

/**
 * Writes `bytes` to `file` whole and at once: into a temporary file in the same folder, then a rename over the file. A
 * failure at any point leaves the file as it was and no temporary file behind. The permissions of an existing file are
 * kept. A file outside `options.root` and a path with a symbolic link in it are refused, before anything is written and
 * again right before the rename (a link put there in between is caught), and a file that is read-only is refused (a rename
 * would replace it without asking).
 */
export async function writeFileAtomic(io: EngineIo, file: string, bytes: Uint8Array, options: WriteOptions): Promise<void> {
  const { fs, path } = io;
  const target = assertWithin(io, options.root, file);

  let mode = options.mode;
  try {
    const stat = fs.statSync(target);
    if (!stat.isFile()) throw new WriteError('Failed', file, `${file} is not a regular file.`);
    if ((stat.mode & 0o222) === 0) throw new WriteError('ReadOnly', file, `${file} is read-only.`);
    mode ??= stat.mode & 0o7777;
  } catch (error) {
    if (error instanceof WriteError) throw error;
    if (codeOf(error) !== 'ENOENT') throw new WriteError('Failed', file, `Could not look at ${file} (${reasonOf(error)}).`, reasonOf(error));
  }

  const temporary = path.join(path.dirname(target), `.espresso-${randomBytes(6).toString('hex')}.tmp`);
  try {
    fs.writeFileSync(temporary, bytes, { flag: 'wx' });
    if (mode !== undefined) fs.chmodSync(temporary, mode);
    const retry = io.platform === 'win32';
    for (let attempt = 0; ; attempt += 1) {
      try {
        assertWithin(io, options.root, file);
        fs.renameSync(temporary, target);
        return;
      } catch (error) {
        const busy = codeOf(error) === 'EPERM' || codeOf(error) === 'EBUSY';
        if (!retry || !busy) throw error;
        if (attempt >= RENAME_RETRY_WAITS_MS.length) {
          throw new WriteError('Busy', file, `${file} is held by another program (${codeOf(error)}); close it and run the wizard again.`, codeOf(error));
        }
        await io.sleep(RENAME_RETRY_WAITS_MS[attempt]);
      }
    }
  } catch (error) {
    try {
      fs.unlinkSync(temporary);
    } catch {
      // never created, or already gone
    }
    if (error instanceof WriteError) throw error;
    const code = codeOf(error);
    if (code === 'EACCES' || code === 'EROFS') throw new WriteError('ReadOnly', file, `${file} cannot be written (${code}).`, code);
    throw new WriteError('Failed', file, `Could not write ${file} (${reasonOf(error)}).`, reasonOf(error));
  }
}
