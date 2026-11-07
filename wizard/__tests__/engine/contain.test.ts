import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { assertWithin, resolveWithin } from '../../src/engine/contain';
import { nodeEngineIo, type EngineFs } from '../../src/engine/io';
import { WriteError } from '../../src/engine/writer';

let base: string;
let root: string;
let outside: string;
const io = nodeEngineIo();

beforeEach(() => {
  base = realpathSync(mkdtempSync(path.join(tmpdir(), 'wizard-contain-')));
  root = path.join(base, 'app');
  outside = path.join(base, 'elsewhere');
  mkdirSync(path.join(root, 'src'), { recursive: true });
  mkdirSync(outside);
  writeFileSync(path.join(root, 'app.json'), '{}');
  writeFileSync(path.join(outside, 'secret.txt'), 'x');
});
afterEach(() => rmSync(base, { recursive: true, force: true }));

// feature: platform.installer
describe('resolveWithin (SWS-09.1, SWS-09.2)', () => {
  it('accepts an existing file inside the root and returns its real path', () => {
    expect(resolveWithin(io, root, path.join(root, 'app.json'))).toEqual({ ok: true, real: path.join(root, 'app.json') });
  });

  it('accepts a new file in a new folder inside the root', () => {
    expect(resolveWithin(io, root, path.join(root, 'public', 'deep', 'sw.js'))).toEqual({ ok: true, real: path.join(root, 'public', 'deep', 'sw.js') });
  });

  it('reads a relative file against the root', () => {
    expect(resolveWithin(io, root, 'src/a.ts')).toEqual({ ok: true, real: path.join(root, 'src', 'a.ts') });
  });

  it('accepts the root itself', () => {
    expect(resolveWithin(io, root, root)).toEqual({ ok: true, real: root });
  });

  it('refuses a path that leaves the root with ..', () => {
    expect(resolveWithin(io, root, path.join(root, '..', 'elsewhere', 'secret.txt'))).toEqual({ ok: false, reason: 'outside' });
    expect(resolveWithin(io, root, '../../x.ts')).toEqual({ ok: false, reason: 'outside' });
  });

  it('refuses a folder next to the root whose name starts with the name of the root', () => {
    expect(resolveWithin(io, root, path.join(base, 'app-evil', 'x.ts'))).toEqual({ ok: false, reason: 'outside' });
  });

  it('refuses a file that is a symbolic link to a file outside the root', () => {
    symlinkSync(path.join(outside, 'secret.txt'), path.join(root, 'link.json'));
    expect(resolveWithin(io, root, path.join(root, 'link.json'))).toEqual({ ok: false, reason: 'symlink' });
  });

  it('refuses a new file whose nearest existing ancestor is a symbolic link to a folder outside the root', () => {
    symlinkSync(outside, path.join(root, 'public'));
    expect(resolveWithin(io, root, path.join(root, 'public', 'new', 'sw.js'))).toEqual({ ok: false, reason: 'symlink' });
    expect(resolveWithin(io, root, path.join(root, 'public', 'secret.txt'))).toEqual({ ok: false, reason: 'symlink' });
  });

  it('refuses a symbolic link that points to a file inside the root (SWS-D3)', () => {
    symlinkSync(path.join(root, 'app.json'), path.join(root, 'alias.json'));
    expect(resolveWithin(io, root, path.join(root, 'alias.json'))).toEqual({ ok: false, reason: 'symlink' });
  });

  it('refuses a broken symbolic link', () => {
    symlinkSync(path.join(root, 'nothing'), path.join(root, 'broken.json'));
    expect(resolveWithin(io, root, path.join(root, 'broken.json'))).toEqual({ ok: false, reason: 'symlink' });
  });

  it('uses the real path of a root that is itself a symbolic link and does not refuse the root', () => {
    const mounted = path.join(base, 'mounted');
    symlinkSync(root, mounted);
    expect(resolveWithin(io, mounted, path.join(mounted, 'src', 'a.ts'))).toEqual({ ok: true, real: path.join(root, 'src', 'a.ts') });
    expect(resolveWithin(io, mounted, path.join(root, 'app.json'))).toEqual({ ok: true, real: path.join(root, 'app.json') });
    expect(resolveWithin(io, mounted, path.join(mounted, '..', 'elsewhere', 'x'))).toEqual({ ok: false, reason: 'outside' });
  });

  it('answers unreadable when the root cannot be resolved', () => {
    expect(resolveWithin(io, path.join(base, 'missing'), 'a.ts')).toEqual({ ok: false, reason: 'unreadable' });
  });

  it('answers unreadable when a part of the path cannot be looked at', () => {
    const fs = { ...(io.fs as EngineFs), lstatSync: () => {
        throw Object.assign(new Error('EACCES'), { code: 'EACCES' });
      },
    };
    expect(resolveWithin({ ...io, fs }, root, path.join(root, 'src', 'a.ts'))).toEqual({ ok: false, reason: 'unreadable' });
  });

  it('never resolves outside the real root, for random paths with .., . and doubled separators', () => {
    symlinkSync(outside, path.join(root, 'public'));
    let seed = 20261105;
    const next = (): number => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed;
    };
    const parts = ['..', '.', '', 'src', 'public', 'a', 'app', 'elsewhere', 'app.json', '...'];
    for (let i = 0; i < 400; i += 1) {
      const count = 1 + (next() % 6);
      const text = Array.from({ length: count }, () => parts[next() % parts.length]).join(next() % 2 === 0 ? '/' : '//');
      const result = resolveWithin(io, root, next() % 2 === 0 ? text : path.join(root, text));
      if (result.ok) {
        const rel = path.relative(realpathSync(root), result.real);
        expect(rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))).toBe(true);
        expect(result.real.startsWith(path.join(root, 'public'))).toBe(false);
      }
    }
  });
});

describe('assertWithin (SWS-09.1, SWS-09.2)', () => {
  it('returns the real path of a file inside the root', () => {
    expect(assertWithin(io, root, path.join(root, 'src', 'a.ts'))).toBe(path.join(root, 'src', 'a.ts'));
  });

  it('throws a WriteError that says the file is outside the app folder', () => {
    const file = path.join(outside, 'x.ts');
    expect(() => assertWithin(io, root, file)).toThrow(WriteError);
    expect(() => assertWithin(io, root, file)).toThrow(`${file} is outside the app folder, so the wizard did not write it.`);
  });

  it('throws a WriteError that says the file is a symbolic link', () => {
    symlinkSync(outside, path.join(root, 'public'));
    const file = path.join(root, 'public', 'sw.js');
    expect(() => assertWithin(io, root, file)).toThrow(`${file} is, or is inside, a symbolic link, so the wizard did not write it.`);
  });
});
