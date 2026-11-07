import type { EngineFs, PathApi } from '../engine/io';

export interface FsIo {
  fs: EngineFs;
  path: PathApi;
}

/** The text of a file without a byte order mark, or `null` when it cannot be read. */
export function readText(io: FsIo, file: string): string | null {
  try {
    return io.fs.readFileSync(file).toString('utf8').replace(/^﻿/, '');
  } catch {
    return null;
  }
}

export function isFile(io: FsIo, file: string): boolean {
  try {
    return io.fs.statSync(file).isFile();
  } catch {
    return false;
  }
}

export function isDir(io: FsIo, dir: string): boolean {
  try {
    return io.fs.statSync(dir).isDirectory();
  } catch {
    return false;
  }
}

/** The entries of a folder as `{ name, directory }`; empty when it cannot be read. */
export function listDir(io: FsIo, dir: string): { name: string; directory: boolean }[] {
  try {
    return io.fs.readdirSync(dir, { withFileTypes: true }).map((entry) => ({ name: entry.name, directory: entry.isDirectory() }));
  } catch {
    return [];
  }
}

export type PackageJson = Record<string, unknown> & {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};

/** The parsed `package.json` of `dir`, or `null` when it is missing, unreadable or not an object. */
export function readPackage(io: FsIo, dir: string): PackageJson | null {
  const text = readText(io, io.path.join(dir, 'package.json'));
  if (text === null) return null;
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as PackageJson) : null;
  } catch {
    return null;
  }
}

export function allDependencies(pkg: PackageJson): Record<string, string> {
  return { ...(pkg.devDependencies ?? {}), ...(pkg.dependencies ?? {}) };
}

/** The real path of a folder, or the path itself when the system cannot say (a missing folder, a fake file system). */
function real(io: FsIo, file: string): string {
  try {
    return io.fs.realpathSync(file);
  } catch {
    return file;
  }
}

/**
 * Like `isInside`, but both sides are resolved through symbolic links first: a workspace entry that is a link to a folder outside the command's
 * folder is outside, whatever its name says (audit 2, A2-7).
 */
export function isInsideReal(io: FsIo, parent: string, child: string): boolean {
  return isInside(io, real(io, io.path.resolve(parent)), real(io, io.path.resolve(child)));
}

/** True when `child` is `parent` or is inside it, comparing normalized paths. */
export function isInside(io: FsIo, parent: string, child: string): boolean {
  const rel = io.path.relative(io.path.resolve(parent), io.path.resolve(child));
  return rel === '' || (!rel.startsWith('..') && !io.path.isAbsolute(rel));
}
