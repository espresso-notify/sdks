import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'fs';
import * as realFs from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { nodeEngineIo, type EngineFs, type EngineIo } from '../../src/engine/io';
import { RENAME_RETRY_WAITS_MS, writeFileAtomic, WriteError } from '../../src/engine/writer';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'wizard-writer-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const fail = (code: string): Error => Object.assign(new Error(code), { code });
const ioWith = (overrides: Partial<EngineFs>, extra: Partial<EngineIo> = {}): EngineIo => ({
  ...nodeEngineIo(),
  fs: { ...(realFs as unknown as EngineFs), ...overrides },
  ...extra,
});
const write = (io: EngineIo, file: string, bytes: Uint8Array): Promise<void> => writeFileAtomic(io, file, bytes, { root: dir });
const names = (): string[] => readdirSync(dir).sort();

// feature: platform.installer
describe('writeFileAtomic (SW2-03.14, SWS-09)', () => {
  it('writes a new file and leaves nothing else in the folder', async () => {
    await write(nodeEngineIo(), path.join(dir, 'new.txt'), Buffer.from('hello'));
    expect(readFileSync(path.join(dir, 'new.txt'), 'utf8')).toBe('hello');
    expect(names()).toEqual(['new.txt']);
  });

  it('replaces the bytes of an existing file and keeps its permissions', async () => {
    const file = path.join(dir, 'run.sh');
    writeFileSync(file, 'old');
    chmodSync(file, 0o750);
    await write(nodeEngineIo(), file, Buffer.from('new'));
    expect(readFileSync(file, 'utf8')).toBe('new');
    expect(statSync(file).mode & 0o777).toBe(0o750);
    expect(names()).toEqual(['run.sh']);
  });

  it('leaves the file as it was and no .espresso-*.tmp when the write of the data fails halfway', async () => {
    const file = path.join(dir, 'a.txt');
    writeFileSync(file, 'original');
    const io = ioWith({
      writeFileSync: (target, data, options) => {
        realFs.writeFileSync(target, Buffer.from(data).subarray(0, 2), options);
        throw fail('ENOSPC');
      },
    });
    await expect(write(io, file, Buffer.from('replacement'))).rejects.toMatchObject({ name: 'WriteError', code: 'Failed', reason: 'ENOSPC' });
    expect(readFileSync(file, 'utf8')).toBe('original');
    expect(names()).toEqual(['a.txt']);
  });

  it('leaves the file as it was and no .espresso-*.tmp when the rename fails', async () => {
    const file = path.join(dir, 'a.txt');
    writeFileSync(file, 'original');
    const io = ioWith({
      renameSync: () => {
        throw fail('EIO');
      },
    });
    await expect(write(io, file, Buffer.from('replacement'))).rejects.toBeInstanceOf(WriteError);
    expect(readFileSync(file, 'utf8')).toBe('original');
    expect(names()).toEqual(['a.txt']);
  });

  it('refuses app.json that is a symbolic link and leaves the bytes at the end of the link as they were (SWS-09.2)', async () => {
    mkdirSync(path.join(dir, 'real'));
    const target = path.join(dir, 'real', 'config.json');
    writeFileSync(target, 'old');
    const link = path.join(dir, 'config.json');
    symlinkSync(path.join('real', 'config.json'), link);
    await expect(write(nodeEngineIo(), link, Buffer.from('new'))).rejects.toMatchObject({ name: 'WriteError', code: 'Failed', reason: 'symlink' });
    expect(lstatSync(link).isSymbolicLink()).toBe(true);
    expect(readFileSync(target, 'utf8')).toBe('old');
    expect(names()).toEqual(['config.json', 'real']);
    expect(readdirSync(path.join(dir, 'real'))).toEqual(['config.json']);
  });

  it('refuses a symbolic link to a file outside the app folder and writes nothing there (SWS-09.1, SWS-09.2)', async () => {
    const app = path.join(dir, 'app');
    const other = path.join(dir, 'other');
    mkdirSync(app);
    mkdirSync(other);
    writeFileSync(path.join(other, '.npmrc'), 'token=example');
    symlinkSync(path.join(other, '.npmrc'), path.join(app, 'app.json'));
    await expect(writeFileAtomic(nodeEngineIo(), path.join(app, 'app.json'), Buffer.from('new'), { root: app })).rejects.toMatchObject({ code: 'Failed', reason: 'symlink' });
    expect(readFileSync(path.join(other, '.npmrc'), 'utf8')).toBe('token=example');
    expect(readdirSync(other)).toEqual(['.npmrc']);
  });

  it('refuses a file outside the app folder (SWS-09.1)', async () => {
    const app = path.join(dir, 'app');
    mkdirSync(app);
    const file = path.join(dir, 'outside.txt');
    const created: string[] = [];
    const io = ioWith({
      writeFileSync: (target, data, options) => {
        created.push(target);
        realFs.writeFileSync(target, data, options);
      },
    });
    await expect(writeFileAtomic(io, file, Buffer.from('x'), { root: app })).rejects.toMatchObject({ name: 'WriteError', code: 'Failed', reason: 'outside' });
    expect(created).toEqual([]);
    expect(existsSync(file)).toBe(false);
  });

  it('refuses a new file under a folder that is a symbolic link to a folder outside the app', async () => {
    const app = path.join(dir, 'app');
    const other = path.join(dir, 'other');
    mkdirSync(app);
    mkdirSync(other);
    symlinkSync(other, path.join(app, 'public'));
    await expect(writeFileAtomic(nodeEngineIo(), path.join(app, 'public', 'sw.js'), Buffer.from('x'), { root: app })).rejects.toMatchObject({ code: 'Failed', reason: 'symlink' });
    expect(readdirSync(other)).toEqual([]);
  });

  it('refuses the rename when the destination was swapped for a symbolic link after the first check, and writes no byte to the end of the link (SWS-09.3)', async () => {
    const app = path.join(dir, 'app');
    const other = path.join(dir, 'other');
    mkdirSync(app);
    mkdirSync(other);
    writeFileSync(path.join(other, 'victim.txt'), 'victim');
    const file = path.join(app, 'a.txt');
    writeFileSync(file, 'original');
    const io = ioWith({
      writeFileSync: (target, data, options) => {
        realFs.writeFileSync(target, data, options);
        rmSync(file);
        symlinkSync(path.join(other, 'victim.txt'), file);
      },
    });
    await expect(writeFileAtomic(io, file, Buffer.from('replacement'), { root: app })).rejects.toMatchObject({ name: 'WriteError', code: 'Failed', reason: 'symlink' });
    expect(readFileSync(path.join(other, 'victim.txt'), 'utf8')).toBe('victim');
    expect(lstatSync(file).isSymbolicLink()).toBe(true);
    expect(readdirSync(app)).toEqual(['a.txt']);
  });

  it('refuses the rename when a folder of the path was swapped for a symbolic link outside the app after the first check, and removes the temporary file', async () => {
    const app = path.join(dir, 'app');
    const other = path.join(dir, 'other');
    mkdirSync(path.join(app, 'sub'), { recursive: true });
    mkdirSync(other);
    const file = path.join(app, 'sub', 'a.txt');
    const io = ioWith({
      writeFileSync: (target, data, options) => {
        realFs.writeFileSync(target, data, options);
        rmSync(path.join(app, 'sub'), { recursive: true });
        symlinkSync(other, path.join(app, 'sub'));
      },
    });
    await expect(writeFileAtomic(io, file, Buffer.from('replacement'), { root: app })).rejects.toMatchObject({ code: 'Failed', reason: 'symlink' });
    expect(readdirSync(other)).toEqual([]);
  });

  it('writes inside a root that is itself a symbolic link (a mounted project folder), next to the real folder', async () => {
    const real = path.join(dir, 'real-app');
    mkdirSync(real);
    const mounted = path.join(dir, 'mounted-app');
    symlinkSync(real, mounted);
    await writeFileAtomic(nodeEngineIo(), path.join(mounted, 'app.json'), Buffer.from('{}'), { root: mounted });
    expect(readFileSync(path.join(real, 'app.json'), 'utf8')).toBe('{}');
    expect(readdirSync(real)).toEqual(['app.json']);
  });

  it('writes a file in a folder inside the app that already exists, and keeps the permissions it has', async () => {
    const app = path.join(dir, 'app');
    mkdirSync(path.join(app, 'public'), { recursive: true });
    const file = path.join(app, 'public', 'sw.js');
    writeFileSync(file, 'old');
    chmodSync(file, 0o640);
    await writeFileAtomic(nodeEngineIo(), file, Buffer.from('new'), { root: app });
    expect(readFileSync(file, 'utf8')).toBe('new');
    expect(statSync(file).mode & 0o777).toBe(0o640);
  });

  it.each(['EPERM', 'EBUSY'])('repeats a rename that fails with %s 3 times on Windows, with the clock injected, and then fails with a typed error', async (code) => {
    const file = path.join(dir, 'a.txt');
    writeFileSync(file, 'original');
    let renames = 0;
    const waits: number[] = [];
    const io = ioWith(
      {
        renameSync: () => {
          renames += 1;
          throw fail(code);
        },
      },
      { platform: 'win32', sleep: async (ms) => void waits.push(ms) },
    );
    await expect(write(io, file, Buffer.from('replacement'))).rejects.toMatchObject({ name: 'WriteError', code: 'Busy', reason: code });
    expect(renames).toBe(4);
    expect(waits).toEqual(RENAME_RETRY_WAITS_MS);
    expect(waits).toHaveLength(3);
    expect(readFileSync(file, 'utf8')).toBe('original');
    expect(names()).toEqual(['a.txt']);
  });

  it('succeeds when the rename works on a repeat', async () => {
    const file = path.join(dir, 'a.txt');
    writeFileSync(file, 'original');
    let renames = 0;
    const io = ioWith(
      {
        renameSync: (from, to) => {
          renames += 1;
          if (renames === 1) throw fail('EBUSY');
          realFs.renameSync(from, to);
        },
      },
      { platform: 'win32', sleep: async () => undefined },
    );
    await write(io, file, Buffer.from('replacement'));
    expect(readFileSync(file, 'utf8')).toBe('replacement');
    expect(renames).toBe(2);
    expect(names()).toEqual(['a.txt']);
  });

  it('does not repeat EPERM outside Windows', async () => {
    const file = path.join(dir, 'a.txt');
    writeFileSync(file, 'original');
    let renames = 0;
    const io = ioWith({
      renameSync: () => {
        renames += 1;
        throw fail('EPERM');
      },
    });
    await expect(write(io, file, Buffer.from('x'))).rejects.toMatchObject({ code: 'Failed' });
    expect(renames).toBe(1);
  });

  it('refuses a read-only file with the ReadOnly error and touches nothing', async () => {
    const file = path.join(dir, 'locked.json');
    writeFileSync(file, 'original');
    chmodSync(file, 0o444);
    await expect(write(nodeEngineIo(), file, Buffer.from('new'))).rejects.toMatchObject({ name: 'WriteError', code: 'ReadOnly' });
    expect(readFileSync(file, 'utf8')).toBe('original');
    expect(statSync(file).mode & 0o777).toBe(0o444);
    expect(names()).toEqual(['locked.json']);
  });

  it('answers ReadOnly when the system refuses the write with EACCES, and creates no file in a missing folder', async () => {
    const io = ioWith({
      writeFileSync: () => {
        throw fail('EACCES');
      },
    });
    await expect(write(io, path.join(dir, 'x.txt'), Buffer.from('x'))).rejects.toMatchObject({ code: 'ReadOnly' });
    await expect(write(nodeEngineIo(), path.join(dir, 'missing', 'x.txt'), Buffer.from('x'))).rejects.toMatchObject({ code: 'Failed' });
    expect(existsSync(path.join(dir, 'missing'))).toBe(false);
    expect(names()).toEqual([]);
  });
});
