import path from 'path';
import type { EngineFs, PathApi } from '../../src/engine/io';

export interface MemFs extends EngineFs {
  files: Map<string, Buffer>;
  /** Every write-like call, in order: `write`, `rename`, `unlink`, `rmdir`, `chmod`. */
  writes: string[];
  /** Every file path read. */
  reads: string[];
}

/** An in-memory file system over `files` (absolute path to text), for the paths of `pathApi`. */
export function memfs(files: Record<string, string>, pathApi: PathApi = path.posix): MemFs {
  const map = new Map<string, Buffer>();
  for (const [file, text] of Object.entries(files)) map.set(pathApi.normalize(file), Buffer.from(text));
  const writes: string[] = [];
  const reads: string[] = [];
  const dirs = (): Set<string> => {
    const set = new Set<string>();
    for (const file of map.keys()) {
      let dir = pathApi.dirname(file);
      while (!set.has(dir)) {
        set.add(dir);
        const parent = pathApi.dirname(dir);
        if (parent === dir) break;
        dir = parent;
      }
    }
    return set;
  };
  const missing = (file: string): Error => Object.assign(new Error(`ENOENT: ${file}`), { code: 'ENOENT' });
  const stat = (file: string) => {
    const key = pathApi.normalize(file);
    if (map.has(key)) {
      const size = map.get(key)!.length;
      return { mode: 0o100644, size, isFile: () => true, isDirectory: () => false, isSymbolicLink: () => false };
    }
    if (dirs().has(key)) return { mode: 0o040755, size: 0, isFile: () => false, isDirectory: () => true, isSymbolicLink: () => false };
    throw missing(file);
  };
  const fs: MemFs = {
    files: map,
    writes,
    reads,
    readFileSync(file) {
      const key = pathApi.normalize(file);
      reads.push(key);
      const data = map.get(key);
      if (!data) throw missing(file);
      return Buffer.from(data);
    },
    writeFileSync(file, data, options) {
      if (options?.flag === 'wx' && map.has(pathApi.normalize(file))) throw Object.assign(new Error(`EEXIST: ${file}`), { code: 'EEXIST' });
      writes.push(`write ${pathApi.normalize(file)}`);
      map.set(pathApi.normalize(file), Buffer.from(data));
    },
    renameSync(from, to) {
      writes.push(`rename ${pathApi.normalize(from)} ${pathApi.normalize(to)}`);
      const data = map.get(pathApi.normalize(from));
      if (!data) throw missing(from);
      map.delete(pathApi.normalize(from));
      map.set(pathApi.normalize(to), data);
    },
    unlinkSync(file) {
      writes.push(`unlink ${pathApi.normalize(file)}`);
      map.delete(pathApi.normalize(file));
    },
    rmdirSync(dir) {
      writes.push(`rmdir ${pathApi.normalize(dir)}`);
    },
    chmodSync(file) {
      writes.push(`chmod ${pathApi.normalize(file)}`);
    },
    statSync: stat,
    lstatSync: stat,
    realpathSync: (file) => pathApi.normalize(file),
    readdirSync(dir) {
      const key = pathApi.normalize(dir);
      if (!dirs().has(key)) throw missing(dir);
      const names = new Map<string, boolean>();
      for (const file of map.keys()) {
        const rel = pathApi.relative(key, file);
        if (rel.startsWith('..') || pathApi.isAbsolute(rel) || rel === '') continue;
        const [first, ...rest] = rel.split(pathApi.sep);
        names.set(first, names.get(first) === true || rest.length > 0);
      }
      return [...names.entries()]
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([name, isDir]) => ({ name, isFile: () => !isDir, isDirectory: () => isDir, isSymbolicLink: () => false }));
    },
  };
  return fs;
}
