import path from 'path';
import { findGit, gitState } from '../src/preflight/git';

// feature: setup-wizard-security (SWS-18, audit 2 A2-8)

const w = path.win32;
const APP = 'C:\\Users\\Ana\\app';

function winFs(files: string[]) {
  const set = new Set(files.map((f) => f.toLowerCase()));
  return {
    statSync(file: string) {
      if (!set.has(file.toLowerCase())) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
      return { mode: 0o644, size: 1, isFile: () => true, isDirectory: () => false };
    },
  } as never;
}

describe('git on Windows is started by an absolute path found without the app folder (A2-8)', () => {
  const env = { Path: ['.', 'C:\\Users\\Ana\\app', 'C:\\Users\\Ana\\app\\node_modules\\.bin', 'bin', 'C:\\Program Files\\Git\\cmd'].join(';') };

  it('skips a git.exe planted in the app folder, in a folder inside it and in a relative entry', () => {
    const fs = winFs(['C:\\Users\\Ana\\app\\git.exe', 'C:\\Users\\Ana\\app\\node_modules\\.bin\\git.exe', 'C:\\Users\\Ana\\app\\bin\\git.exe', 'C:\\Program Files\\Git\\cmd\\git.exe']);
    expect(findGit({ platform: 'win32', env, fs, path: w }, APP)).toBe('C:\\Program Files\\Git\\cmd\\git.exe');
  });

  it('never takes a relative entry of the PATH, even one that resolves inside the app folder', () => {
    // Every git.exe exists for this fake, wherever a lookup resolves a relative entry to (the cwd of the process, the app folder or the entry itself).
    const fs = { statSync: () => ({ mode: 0o644, size: 1, isFile: () => true, isDirectory: () => false }) } as never;
    const relative = { Path: ['bin', '.', '..\\app\\bin', 'node_modules\\.bin', 'C:\\Program Files\\Git\\cmd'].join(';') };
    expect(findGit({ platform: 'win32', env: relative, fs, path: w }, APP)).toBe('C:\\Program Files\\Git\\cmd\\git.exe');
    expect(findGit({ platform: 'win32', env: { Path: 'bin;.;..\\app\\bin' }, fs, path: w }, APP)).toBeNull();
  });

  it('answers null (no repository) when only the planted file exists, and never spawns it', async () => {
    const fs = winFs(['C:\\Users\\Ana\\app\\git.exe']);
    const spawn = jest.fn();
    const state = await gitState({ platform: 'win32', env, fs, path: w, spawn } as never, APP);
    expect(state).toEqual({ kind: 'no-repo' });
    expect(spawn).not.toHaveBeenCalled();
  });

  it('spawns the absolute path, never the bare name', async () => {
    const fs = winFs(['C:\\Program Files\\Git\\cmd\\git.exe']);
    const spawn = jest.fn(() => {
      throw new Error('stop');
    });
    await gitState({ platform: 'win32', env, fs, path: w, spawn } as never, APP);
    expect(spawn).toHaveBeenCalledTimes(1);
    expect((spawn.mock.calls[0] as unknown as string[])[0]).toBe('C:\\Program Files\\Git\\cmd\\git.exe');
  });

  it('keeps the bare name off Windows', () => {
    expect(findGit({ platform: 'linux', env: {}, fs: winFs([]), path: path.posix }, '/app')).toBe('git');
  });
});
