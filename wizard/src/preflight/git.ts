import type { Io } from '../spawn';

type GitIo = Pick<Io, 'spawn' | 'platform' | 'env' | 'fs' | 'path'>;

export type GitState =
  | { kind: 'clean' }
  | { kind: 'dirty'; files: string[] }
  /** Not a work tree, git is missing, or git failed: the wizard cannot tell, which is the same as no safety net. */
  | { kind: 'no-repo' };

/** `1` and `true` (any case), the values of `ESPRESSO_NO_GIT_STATUS` and `EXPO_NO_GIT_STATUS`. */
export function gitCheckDisabled(env: Io['env']): boolean {
  return [env.ESPRESSO_NO_GIT_STATUS, env.EXPO_NO_GIT_STATUS].some((value) => value === '1' || value?.toLowerCase() === 'true');
}

/**
 * On Windows a program started by its bare name is looked up in the folder the process starts in before the `PATH`, and the variable that
 * turns this off is only read from the environment of the parent, so a `git.exe` planted in the app folder would run before any question
 * (audit 2, A2-8). The wizard finds git itself: the first `git.exe` (or `git.com`) in an absolute `PATH` entry that is not the app folder
 * or inside it, and starts it by that full path. `null` when there is none, which reads as no repository. Off Windows the name is safe.
 */
export function findGit(io: Pick<Io, 'platform' | 'env' | 'fs' | 'path'>, appRoot: string): string | null {
  if (io.platform !== 'win32') return 'git';
  const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();
  const root = io.path.resolve(appRoot);
  const pathKey = Object.keys(io.env).find((name) => name.toLowerCase() === 'path');
  const entries = (pathKey ? io.env[pathKey] ?? '' : '').split(';');
  for (const raw of entries) {
    const entry = raw.trim().replace(/^"|"$/g, '');
    if (!entry || !io.path.isAbsolute(entry)) continue;
    const dir = io.path.resolve(entry);
    const rel = io.path.relative(root, dir);
    if (same(dir, root) || (rel !== '' && !rel.startsWith('..') && !io.path.isAbsolute(rel))) continue;
    for (const name of ['git.exe', 'git.com']) {
      const file = io.path.join(dir, name);
      try {
        if (io.fs.statSync(file).isFile()) return file;
      } catch {
        // not in this folder
      }
    }
  }
  return null;
}

/** Runs `git` without a shell and answers with its stdout, or `null` when it did not finish well. */
function capture(io: GitIo, args: string[], cwd: string): Promise<string | null> {
  return new Promise((resolve) => {
    let text = '';
    let done = false;
    const finish = (value: string | null): void => {
      if (!done) {
        done = true;
        resolve(value);
      }
    };
    const file = findGit(io, cwd);
    if (file === null) {
      finish(null);
      return;
    }
    try {
      const env = io.platform === 'win32' ? { ...io.env, NoDefaultCurrentDirectoryInExePath: '1' } : undefined;
      const child = io.spawn(file, args, { cwd, ...(env ? { env } : {}), shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      child.stdout?.on('data', (chunk) => (text += chunk.toString()));
      child.on('error', () => finish(null));
      child.on('close', (code) => finish(code === 0 ? text : null));
    } catch {
      finish(null);
    }
  });
}

/** The entries of `git status --porcelain=v1 -z`: `XY path`, and for a rename or a copy the old path as the next field. */
export function parsePorcelain(output: string): string[] {
  const fields = output.split('\0');
  const files: string[] = [];
  for (let i = 0; i < fields.length; i += 1) {
    const field = fields[i];
    if (field.length < 4) continue;
    files.push(field.slice(3));
    if (field[0] === 'R' || field[0] === 'C') i += 1;
  }
  return files;
}

/** What git says about the app folder: nothing changed, the changed and untracked files, or no repository. */
export async function gitState(io: GitIo, appRoot: string): Promise<GitState> {
  const output = await capture(io, ['--no-optional-locks', 'status', '--porcelain=v1', '-z', '--', '.'], appRoot);
  if (output === null) return { kind: 'no-repo' };
  const files = parsePorcelain(output);
  return files.length === 0 ? { kind: 'clean' } : { kind: 'dirty', files };
}
