// feature: platform.installer
// SWF-10.3, .4: a path from a file of the app stays inside the app folder, and a file is read under a size cap as strict UTF-8.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isUnsafe } from '../../src/js/root-component';
import { nodeEngineIo } from '../../src/engine/io';
import { loadInside, readBounded, readInside, resolveInside } from '../../src/web/safe-path';
import { detectWeb } from '../../src/web/detect';
import { readPackage } from '../../src/detect/fsutil';
import { planEntry } from '../../src/web/entry';
import { memfs } from '../helpers/memfs';
import { webApp } from '../helpers/web';

const ROOT = '/work/app';
const posixIo = (files: Record<string, string> = {}) => ({ fs: memfs({ [`${ROOT}/package.json`]: '{}', ...files }), path: path.posix });

describe('resolveInside', () => {
  it.each(['../x', 'src/../../x', '/etc/passwd', 'C:\\x', '\\\\server\\share\\x', 'src/\0x', ''])('%j is Unsafe', (raw) => {
    expect(isUnsafe(resolveInside(posixIo(), ROOT, ROOT, raw))).toBe(true);
  });

  it('a path that normalizes to a place inside is kept', () => {
    expect(resolveInside(posixIo(), ROOT, ROOT, 'src/../lib/a.ts')).toBe(`${ROOT}/lib/a.ts`);
    expect(resolveInside(posixIo(), ROOT, `${ROOT}/src`, './main.ts')).toBe(`${ROOT}/src/main.ts`);
  });

  it('a start folder inside the app cannot climb out of it', () => {
    expect(isUnsafe(resolveInside(posixIo(), ROOT, `${ROOT}/src`, '../../x'))).toBe(true);
  });

  it('C:\\x is Unsafe on a Windows project too, and a path of the drive is outside', () => {
    const io = { fs: memfs({ 'C:\\work\\app\\package.json': '{}' }, path.win32), path: path.win32 };
    expect(isUnsafe(resolveInside(io, 'C:\\work\\app', 'C:\\work\\app', 'C:\\x'))).toBe(true);
    expect(isUnsafe(resolveInside(io, 'C:\\work\\app', 'C:\\work\\app', '..\\x'))).toBe(true);
    expect(resolveInside(io, 'C:\\work\\app', 'C:\\work\\app', 'src\\main.ts')).toBe('C:\\work\\app\\src\\main.ts');
  });
});

describe('resolveInside on a real folder: symbolic links', () => {
  let dir: string;
  let outside: string;
  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'swf-safe-'));
    outside = fs.mkdtempSync(path.join(os.tmpdir(), 'swf-out-'));
    fs.mkdirSync(path.join(dir, 'src'));
    fs.writeFileSync(path.join(dir, 'src', 'main.ts'), "import './a';\n");
    fs.writeFileSync(path.join(outside, 'secret.ts'), 'secret\n');
    fs.symlinkSync(path.join(outside, 'secret.ts'), path.join(dir, 'src', 'link.ts'));
    fs.symlinkSync(outside, path.join(dir, 'linked'));
    fs.symlinkSync(path.join(dir, 'src', 'main.ts'), path.join(dir, 'src', 'inside.ts'));
  });
  afterAll(() => {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  });
  const io = { fs: nodeEngineIo().fs, path };

  it('a link to a file outside, a folder link and a link that stays inside are all refused', () => {
    for (const raw of ['src/link.ts', 'linked/secret.ts', 'src/inside.ts']) {
      const result = resolveInside(io, dir, dir, raw);
      expect(isUnsafe(result)).toBe(true);
      expect(readInside(io, dir, raw)).toMatchObject({ why: expect.stringContaining('symbolic link') });
    }
  });

  it('SWF-10.3: the entry parser refuses a link to the outside, a folder link and a path outside, and never reads the file behind them', () => {
    for (const file of ['src/link.ts', 'linked/secret.ts', 'src/inside.ts']) {
      expect(loadInside(io, dir, path.join(dir, file))).toMatchObject({ why: expect.stringContaining('symbolic link') });
    }
    expect(isUnsafe(loadInside(io, dir, path.join(outside, 'secret.ts')))).toBe(true);
    expect(loadInside(io, dir, path.join(dir, 'src', 'main.ts'))).not.toHaveProperty('why');
  });

  it('a plain file is resolved and read, and a missing one is only unreadable', () => {
    expect(readInside(io, dir, 'src/main.ts')).toBe("import './a';\n");
    expect(readInside(io, dir, 'src/none.ts')).toMatchObject({ why: expect.stringContaining('could not be read') });
  });

  it('the entry of the wizard does not read through a link', () => {
    fs.writeFileSync(path.join(dir, 'index.html'), '<script type="module" src="/src/link.ts"></script>');
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ dependencies: { vite: '^5.0.0' } }));
    const web = detectWeb(io, dir, readPackage(io, dir), true)!;
    expect(web.entry).not.toBe('src/link.ts');
  });
});

describe('readBounded', () => {
  const read = (bytes: Buffer, max?: number) => {
    const io = { fs: memfs({}), path: path.posix };
    io.fs.files.set('/f', bytes);
    return readBounded(io, '/f', max);
  };

  it('a file of exactly 1 MiB passes; one more byte, a NUL byte and invalid UTF-8 are Unsafe', () => {
    const limit = 1024 * 1024;
    expect(read(Buffer.alloc(limit, 0x61))).toHaveLength(limit);
    expect(read(Buffer.alloc(limit + 1, 0x61))).toMatchObject({ why: expect.stringContaining('larger than 1 MiB') });
    expect(read(Buffer.from([0x61, 0x00, 0x62]))).toMatchObject({ why: expect.stringContaining('not a text file') });
    expect(read(Buffer.from([0x61, 0xff, 0xfe, 0x62]))).toMatchObject({ why: expect.stringContaining('UTF-8') });
  });

  it('keeps a byte order mark and a CRLF, and reads a missing file as Unsafe', () => {
    expect(read(Buffer.from('\uFEFFa\r\nb'))).toBe('\uFEFFa\r\nb');
    expect(isUnsafe(readBounded({ fs: memfs({}), path: path.posix }, '/nope'))).toBe(true);
  });
});

describe('the reads of detect and entry go through these functions', () => {
  it('an index.html that points outside the app is not followed', () => {
    const files = webApp('vite-react-ts', ROOT);
    files[`${ROOT}/index.html`] = '<script type="module" src="../../etc/passwd"></script>';
    const fsx = memfs(files);
    fsx.files.set('/etc/passwd', Buffer.from('x'));
    const io = { fs: fsx, path: path.posix };
    const web = detectWeb(io, ROOT, readPackage(io, ROOT), true)!;
    expect(web.entry).not.toContain('etc');
    expect(fsx.reads).not.toContain('/etc/passwd');
  });

  it('an entry over 1 MiB, or not UTF-8, is a step by hand with no edit', () => {
    for (const bytes of [Buffer.alloc(1024 * 1024 + 1, 0x20), Buffer.from([0x69, 0xff, 0xfe])]) {
      const files = webApp('vite-react-ts', ROOT);
      const fsx = memfs(files);
      fsx.files.set(`${ROOT}/src/main.tsx`, bytes);
      const io = { fs: fsx, path: path.posix };
      const web = detectWeb(io, ROOT, readPackage(io, ROOT), true)!;
      expect(planEntry(io, ROOT, web, `${ROOT}/src/espresso-notify.ts`, 'ts').result.kind).toBe('manual');
    }
  });
});
