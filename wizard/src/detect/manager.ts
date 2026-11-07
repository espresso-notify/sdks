import type { Manager } from '../args';
import { findFile } from '../engine/json-insert';
import { isFile, listDir, readPackage, type FsIo } from './fsutil';

const LOCKS: { file: string; manager: Manager }[] = [
  { file: 'package-lock.json', manager: 'npm' },
  { file: 'yarn.lock', manager: 'yarn' },
  { file: 'pnpm-lock.yaml', manager: 'pnpm' },
  { file: 'bun.lock', manager: 'bun' },
  { file: 'bun.lockb', manager: 'bun' },
];

export type ManagerResult =
  | { kind: 'found'; manager: Manager; source: string }
  | { kind: 'ambiguous'; managers: Manager[]; files: string[] }
  | { kind: 'none' };

function fromPackageManagerField(value: unknown): Manager | null {
  const match = /^(npm|yarn|pnpm|bun)(?:@|$)/.exec(String(value ?? ''));
  return match ? (match[1] as Manager) : null;
}

/**
 * The package manager of the app: the lock file or the `packageManager` field of the nearest folder, going up from the
 * app to the root of the file system (a workspace keeps them in its root). Several managers in the same folder are
 * `ambiguous` unless `packageManager` names one of them.
 */
export function findManager(io: FsIo, appRoot: string): ManagerResult {
  let dir = io.path.resolve(appRoot);
  for (;;) {
    const entries = listDir(io, dir);
    const locks = LOCKS.filter((lock) => findFile(entries, [lock.file]) !== undefined && isFile(io, io.path.join(dir, lock.file)));
    const declared = fromPackageManagerField(readPackage(io, dir)?.packageManager);
    const managers = [...new Set(locks.map((lock) => lock.manager))];
    if (managers.length === 1) return { kind: 'found', manager: managers[0], source: locks[0].file };
    if (managers.length > 1) {
      if (declared && managers.includes(declared)) return { kind: 'found', manager: declared, source: 'packageManager' };
      return { kind: 'ambiguous', managers, files: locks.map((lock) => lock.file) };
    }
    if (declared) return { kind: 'found', manager: declared, source: 'packageManager' };
    const parent = io.path.dirname(dir);
    if (parent === dir) return { kind: 'none' };
    dir = parent;
  }
}
