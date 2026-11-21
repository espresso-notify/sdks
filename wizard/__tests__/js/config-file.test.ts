import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { nodeEngineIo } from '../../src/engine/io';
import { MARK_TEXT } from '../../src/engine/insert';
import { createdHeader } from '../helpers/v020';
import '../../src/js/owned';
import { applySplices, diffFromSplices } from '../../src/engine/splice';
import { undo, type UndoIo } from '../../src/engine/undo';
import { configBody, planConfigFile } from '../../src/js/config-file';
import { memfs } from '../helpers/memfs';

const ROOT = '/work/app';
const KEY = 'pk_live_xxxxxxxxxxxx';
const OTHER = 'pk_test_yyyyyyyyyyyy';

function plan(files: Record<string, string>, rootComponent: string | null, key = KEY) {
  const abs: Record<string, string> = {};
  for (const [n, t] of Object.entries(files)) abs[`${ROOT}/${n}`] = t;
  const fs = memfs(abs);
  return planConfigFile({ fs, path: path.posix }, ROOT, { rootComponent, key });
}

const written = (p: ReturnType<typeof plan>): string => {
  if (p.result.kind !== 'edit') throw new Error(`not an edit: ${p.result.kind}`);
  return applySplices(Buffer.alloc(0), p.result.splices).toString('utf8');
};

describe('the file that holds the public key (SW2-03.9 to .11, .17)', () => {
  describe('which folder', () => {
    it.each([
      ['config', 'config'],
      ['configs', 'configs'],
      ['src/config', 'src/config'],
      ['src/configs', 'src/configs'],
      ['Config', 'Config'],
      ['SRC/Configs', 'SRC/Configs'],
    ])('reuses the existing folder %s', (dir, expected) => {
      const p = plan({ 'package.json': '{}', [`${dir}/other.ts`]: 'export {};\n' }, 'App.tsx');
      expect(p.rel).toBe(`${expected}/espresso-notify.js`);
      expect(p.dirNew).toBe(false);
    });

    it('with two folders, the one under the root of the root component wins', () => {
      const files = { 'package.json': '{}', 'config/a.ts': '', 'src/config/b.ts': '' };
      expect(plan(files, 'src/App.tsx').rel).toBe('src/config/espresso-notify.js');
      expect(plan(files, 'App.tsx').rel).toBe('config/espresso-notify.js');
      expect(plan(files, 'src/app/_layout.tsx').rel).toBe('src/config/espresso-notify.js');
    });

    it('with none, creates config/ in the app, or src/config/ when the root component is under src/', () => {
      expect(plan({ 'package.json': '{}', 'src/App.tsx': '' }, 'App.tsx').rel).toBe('config/espresso-notify.js');
      expect(plan({ 'package.json': '{}', 'src/App.tsx': '' }, 'src/App.tsx').rel).toBe('src/config/espresso-notify.js');
      expect(plan({ 'package.json': '{}' }, 'src/app/_layout.tsx').rel).toBe('config/espresso-notify.js');
    });

    it('.ts with a tsconfig.json, .js without', () => {
      expect(plan({ 'package.json': '{}', 'tsconfig.json': '{}' }, 'App.tsx').rel).toBe('config/espresso-notify.ts');
      expect(plan({ 'package.json': '{}' }, 'App.js').rel).toBe('config/espresso-notify.js');
    });
  });

  describe('the file that is created', () => {
    it('is one new file in the same plan as its new folder, holding only its template (no header), and nothing else is created', () => {
      const p = plan({ 'package.json': '{}', 'tsconfig.json': '{}' }, 'App.tsx');
      expect(p.create).toBe(true);
      expect(p.dirNew).toBe(true);
      expect(p.file).toBe(`${ROOT}/config/espresso-notify.ts`);
      const text = written(p);
      expect(text).toBe(configBody(KEY));
      expect(MARK_TEXT.test(text)).toBe(false);
      const diff = diffFromSplices(p.rel, Buffer.alloc(0), p.result.kind === 'edit' ? p.result.splices : []);
      expect(diff).toContain('+export const ESPRESSO_PUBLIC_KEY = \'pk_live_xxxxxxxxxxxx\';');
      expect(diff.split('\n').filter((l) => l.startsWith('-') && !l.startsWith('---'))).toEqual([]);
    });

    it('holds the same template when the folder was already there', () => {
      const p = plan({ 'package.json': '{}', 'config/other.ts': '' }, 'App.tsx');
      expect(p.create).toBe(true);
      expect(p.dirNew).toBe(false);
      expect(written(p)).toBe(configBody(KEY));
    });

    it('says the key is public and the secret one never goes into the app, and keeps it out of .env and app.json', () => {
      const text = written(plan({ 'package.json': '{}' }, 'App.tsx'));
      expect(text).toMatch(/public/);
      expect(text).toMatch(/secret key \(sk_\.\.\.\) never goes into an app/);
      expect(text).not.toMatch(/sk_[a-z]+_/);
      const p = plan({ 'package.json': '{}', '.env': 'A=1\n', 'app.json': '{"expo":{}}\n' }, 'App.tsx');
      expect(p.file).toBe(`${ROOT}/config/espresso-notify.js`);
    });
  });

  describe('a file that is already there', () => {
    const made = (key: string, dirNew = false): string => written(plan({ 'package.json': '{}', ...(dirNew ? {} : { 'config/x.ts': '' }) }, 'App.tsx', key));

    it('with the same key stays as it is', () => {
      const p = plan({ 'package.json': '{}', 'config/espresso-notify.js': made(KEY) }, 'App.tsx');
      expect(p.result.kind).toBe('already');
      expect(p.create).toBe(false);
    });

    it('with another key: the diff shows only the line of the literal (WNM-07)', () => {
      const old = made(OTHER);
      const p = plan({ 'package.json': '{}', 'config/espresso-notify.js': old }, 'App.tsx');
      expect(p.result.kind).toBe('edit');
      if (p.result.kind !== 'edit') return;
      const diff = diffFromSplices(p.rel, Buffer.from(old), p.result.splices);
      const changed = diff.split('\n').filter((l) => /^[-+]/.test(l) && !/^(---|\+\+\+)/.test(l));
      expect(changed).toEqual([`-export const ESPRESSO_PUBLIC_KEY = '${OTHER}';`, `+export const ESPRESSO_PUBLIC_KEY = '${KEY}';`]);
      expect(applySplices(Buffer.from(old), p.result.splices).toString('utf8')).toBe(configBody(KEY));
    });

    it('a file of 0.2.0 (with its header) is still the wizard\'s: same key is done, another key changes only the literal (WNM-15)', () => {
      const body = configBody(OTHER);
      const old = `${createdHeader('//', body, true)}\n${body}`;
      expect(plan({ 'package.json': '{}', 'config/espresso-notify.js': `${createdHeader('//', configBody(KEY), true)}\n${configBody(KEY)}` }, 'App.tsx').result.kind).toBe('already');
      const p = plan({ 'package.json': '{}', 'config/espresso-notify.js': old }, 'App.tsx');
      if (p.result.kind !== 'edit') throw new Error(p.result.kind);
      expect(p.result.splices).toHaveLength(1);
      expect(applySplices(Buffer.from(old), p.result.splices).toString('utf8')).toBe(old.replace(OTHER, KEY));
    });

    it('with content the wizard does not write, or edited after it wrote it, is not overwritten: a snippet and a manual step', () => {
      for (const content of ['export default {};\n', `${made(OTHER)}\nexport const extra = 1;\n`, made(OTHER).replace('It is public', 'It is mine')]) {
        const p = plan({ 'package.json': '{}', 'config/espresso-notify.js': content }, 'App.tsx');
        expect(p.result.kind).toBe('manual');
        if (p.result.kind !== 'manual') return;
        expect(p.result.snippet).toContain(`export const ESPRESSO_PUBLIC_KEY = '${KEY}';`);
        expect(MARK_TEXT.test(p.result.snippet)).toBe(false);
        expect(p.result.file).toBe(p.file);
      }
    });
  });

  describe('undo', () => {
    let dir: string;
    beforeEach(() => {
      dir = mkdtempSync(path.join(tmpdir(), 'wizard-config-'));
    });
    afterEach(() => rmSync(dir, { recursive: true, force: true }));

    function io(): { io: UndoIo; out: string[] } {
      const out: string[] = [];
      return { out, io: { ...nodeEngineIo(), cwd: dir, isTTY: false, out: (t) => void out.push(t), err: (t) => void out.push(t), confirm: async () => 'no' } };
    }

    function install(existingFolder: boolean): string {
      mkdirSync(path.join(dir, 'config'), { recursive: true });
      writeFileSync(path.join(dir, 'package.json'), '{"name":"app"}\n');
      const p = plan({ 'package.json': '{}', ...(existingFolder ? { 'config/x.ts': '' } : {}) }, 'App.tsx');
      const file = path.join(dir, p.rel);
      writeFileSync(file, written(p));
      return file;
    }

    it('deletes the file when it is the template (any key) and its config folder when that is left empty (WNM-11)', async () => {
      const file = install(false);
      const r = io();
      expect(await undo(r.io, { yes: true, dryRun: false })).toBe(0);
      expect(existsSync(file)).toBe(false);
      expect(existsSync(path.join(dir, 'config'))).toBe(false);
    });

    it('never removes a folder that holds anything else', async () => {
      const file = install(true);
      writeFileSync(path.join(dir, 'config', 'x.ts'), 'export {};\n');
      expect(await undo(io().io, { yes: true, dryRun: false })).toBe(0);
      expect(existsSync(file)).toBe(false);
      expect(existsSync(path.join(dir, 'config'))).toBe(true);
    });

    it('a file the person edited stays and the exit is 2 when nobody can answer', async () => {
      const file = install(false);
      writeFileSync(file, `${readFileSync(file, 'utf8')}export const mine = 1;\n`);
      const r = io();
      expect(await undo(r.io, { yes: true, dryRun: false })).toBe(2);
      expect(existsSync(file)).toBe(true);
    });
  });

  it('configBody ends with a line break so the hash covers whole lines', () => {
    expect(configBody(KEY).endsWith('\n')).toBe(true);
  });
});
