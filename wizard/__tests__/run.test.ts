import { insertionAt, type EditResult } from '../src/engine/splice';
import { FAKE_WORKER, webApp } from './helpers/web';
import { run, type Planner, type PlanContext, type RunDeps } from '../src/run';
import type { Plan, PlanItem } from '../src/plan';
import { APP_FILES, rig, TMP, type Rig } from './helpers/io';

const ENDPOINTS = { api: 'https://api.example.test', panel: 'https://panel.example.test' };
const KEY = 'pk_live_real1234';

function insertion(r: Rig, file: string, line: string): EditResult {
  const text = r.fs.files.get(file)!.toString();
  if (text.includes(line)) return { kind: 'already', why: 'there' };
  return { kind: 'edit', splices: [insertionAt(text, text.length, line, 'test')] };
}

interface Setup {
  r: Rig;
  deps: RunDeps;
  contexts: PlanContext[];
}

function setup(opts: { plan?: (r: Rig, ctx: PlanContext) => Plan; tty?: boolean; git?: string | null; files?: Record<string, string> } = {}): Setup {
  const r = rig({ files: { ...APP_FILES, ...(opts.files ?? {}) }, tty: opts.tty, git: opts.git ?? '' });
  const contexts: PlanContext[] = [];
  const planner: Planner = async (ctx) => {
    contexts.push(ctx);
    r.trace.push(ctx.probe ? 'plan:probe' : 'plan:real');
    return (opts.plan ?? defaultPlan)(r, ctx);
  };
  const deps: RunDeps = {
    endpoints: ENDPOINTS,
    planner,
    login: async (_io, options) => {
      r.trace.push('key');
      return { ok: true, result: { key: options.dryRun ? 'pk_live_xxxxxxxxxxxx' : KEY, source: options.dryRun ? 'dry-run' : 'flag' } };
    },
  };
  return { r, deps, contexts };
}

const item = (r: Rig, id: string, file: string, line: string, extra: Partial<PlanItem> = {}): PlanItem => ({ id, file, result: insertion(r, file, line), ...extra });
const defaultPlan = (r: Rig): Plan => ({ items: [item(r, 'app', '/work/app/App.tsx', '// espresso: one')], manual: [] });

describe('order of the phases (SW2-02.12, SW2-03.1)', () => {
  it('goes arguments, Node floor, detection, probe, checks, key, plan, diff and confirmation, write, closing', async () => {
    const { r, deps } = setup({ tty: true });
    r.answers.push('y');
    const code = await run(['--allow-other-push'], r.io, deps);
    expect(code).toBe(0);
    expect(r.trace).toEqual(['plan:probe', 'git', 'key', 'plan:real', 'ask']);
    const text = r.out.join('');
    expect(text.indexOf('Change App.tsx')).toBeGreaterThan(-1);
    expect(text.indexOf('Change App.tsx')).toBeLessThan(text.indexOf('Done.'));
    expect(r.fs.files.get('/work/app/App.tsx')!.toString()).toContain('// espresso: one');
  });

  it('an unknown option exits 1 with the help before anything is read', async () => {
    const { r, deps } = setup();
    expect(await run(['--nope'], r.io, deps)).toBe(1);
    expect(r.err.join('')).toContain('Unknown option: --nope');
    expect(r.fs.reads).toEqual([]);
    expect(r.trace).toEqual([]);
  });

  it('a Node below the floor exits 1 saying the floor before any file is read', async () => {
    const { r, deps } = setup();
    expect(await run([], r.io, { ...deps, nodeVersion: '16.20.0' })).toBe(1);
    expect(r.err.join('')).toContain('needs Node 18.18.0 or newer');
    expect(r.fs.reads).toEqual([]);
  });

  it('--help and --version exit 0 and read nothing', async () => {
    const { r, deps } = setup();
    expect(await run(['--help'], r.io, deps)).toBe(0);
    expect(await run(['--version'], r.io, deps)).toBe(0);
    expect(r.out.join('')).toContain('Exit codes:');
    expect(r.fs.reads).toEqual([]);
  });

  it('a project that is neither Expo nor React Native exits 1 and asks nothing', async () => {
    const { r, deps } = setup({ files: { '/work/app/package.json': '{"dependencies":{}}' } });
    expect(await run([], r.io, deps)).toBe(1);
    expect(r.trace).toEqual([]);
  });
});

describe('diff and confirmation (SW2-03.1)', () => {
  it('prints the unified diff of each file with only + lines for an insertion', async () => {
    const { r, deps } = setup({ tty: true });
    r.answers.push('y');
    await run(['--allow-other-push'], r.io, deps);
    const text = r.out.join('');
    expect(text).toContain('--- a/App.tsx');
    expect(text).toContain('+++ b/App.tsx');
    expect(text).toContain('+// espresso: one');
    expect(text.split('\n').filter((l) => /^-[^-]/.test(l))).toEqual([]);
  });

  it('a global no exits 1 and writes nothing in the project', async () => {
    const { r, deps } = setup({ tty: true });
    r.answers.push('n');
    expect(await run([], r.io, deps)).toBe(1);
    expect(r.projectWrites()).toEqual([]);
    expect(r.err.join('')).toContain('Cancelled. Nothing was changed.');
    expect(r.fs.files.get('/work/app/App.tsx')!.toString()).not.toContain('espresso');
  });

  it('a no on one file leaves it as it was and counts a manual step: exit 2, "1 manual step(s) left"', async () => {
    const plan = (r: Rig): Plan => ({
      items: [item(r, 'a', '/work/app/App.tsx', '// one'), item(r, 'b', '/work/app/other.ts', '// two')],
      manual: [],
    });
    const { r, deps } = setup({ tty: true, plan, files: { '/work/app/other.ts': 'export {}\n' } });
    r.answers.push('e');
    r.confirms.push('yes', 'no');
    expect(await run([], r.io, deps)).toBe(2);
    expect(r.fs.files.get('/work/app/App.tsx')!.toString()).toContain('// one');
    expect(r.fs.files.get('/work/app/other.ts')!.toString()).toBe('export {}\n');
    const text = r.out.join('');
    expect(text).toContain('1 manual step(s) left');
    expect(text).not.toMatch(/Done\.|Nothing to change|already set up/);
  });

  it('"all" in the per-file question applies the rest without asking again', async () => {
    const plan = (r: Rig): Plan => ({
      items: ['a', 'b', 'c'].map((id) => item(r, id, `/work/app/${id}.ts`, `// ${id}`)),
      manual: [],
    });
    const { r, deps } = setup({ tty: true, plan, files: { '/work/app/a.ts': 'x\n', '/work/app/b.ts': 'x\n', '/work/app/c.ts': 'x\n' } });
    r.answers.push('each');
    r.confirms.push('all');
    expect(await run([], r.io, deps)).toBe(0);
    expect(r.asked.filter((q) => q.startsWith('Write ') && q.endsWith('?'))).toHaveLength(1);
    for (const id of ['a', 'b', 'c']) expect(r.fs.files.get(`/work/app/${id}.ts`)!.toString()).toContain(`// ${id}`);
  });

  it('--yes and a run without a terminal write without asking anything', async () => {
    for (const argv of [['--yes', '--allow-dirty'], ['--allow-dirty']]) {
      const { r, deps } = setup({ tty: argv.includes('--yes') });
      expect(await run(argv, r.io, deps)).toBe(0);
      expect(r.trace.filter((t) => t === 'ask' || t === 'confirm')).toEqual([]);
      expect(r.fs.files.get('/work/app/App.tsx')!.toString()).toContain('// espresso: one');
    }
  });

  it('a manual item is printed with its lines, not written, and ends the run with 2', async () => {
    const plan = (r: Rig): Plan => ({
      items: [
        item(r, 'a', '/work/app/App.tsx', '// one'),
        { id: 'm', file: '/work/app/app.config.js', label: 'app.config.js', result: { kind: 'manual', why: 'Add the plugin by hand.', snippet: "plugins: ['x']", file: 'app.config.js' } },
      ],
      manual: [],
    });
    const { r, deps } = setup({ plan });
    expect(await run(['--allow-dirty'], r.io, deps)).toBe(2);
    expect(r.out.join('')).toContain("plugins: ['x']");
    expect(r.out.join('')).toContain('- app.config.js: Add the plugin by hand.');
    expect(r.fs.files.get('/work/app/App.tsx')!.toString()).toContain('// one');
  });

  it('a manual item in a group leaves the whole group unwritten', async () => {
    const plan = (r: Rig): Plan => ({
      items: [
        item(r, 'a', '/work/app/a.ts', '// a', { group: 'ios' }),
        { id: 'b', group: 'ios', file: '/work/app/b.ts', result: { kind: 'manual', why: 'Anchor missing.', snippet: 'x', file: 'b.ts' } },
      ],
      manual: [],
    });
    const { r, deps } = setup({ plan, files: { '/work/app/a.ts': 'x\n' } });
    expect(await run(['--allow-dirty'], r.io, deps)).toBe(2);
    expect(r.fs.files.get('/work/app/a.ts')!.toString()).toBe('x\n');
    expect(r.out.join('')).toContain('2 manual step(s) left');
  });

  it('a write that fails leaves the file as it was and ends with 2', async () => {
    const { r, deps } = setup();
    const original = r.fs.writeFileSync.bind(r.fs);
    r.fs.writeFileSync = (file, data, options) => {
      if (file.includes('.espresso-')) throw Object.assign(new Error('denied'), { code: 'EACCES' });
      original(file, data, options);
    };
    expect(await run(['--allow-dirty'], r.io, deps)).toBe(2);
    expect(r.fs.files.get('/work/app/App.tsx')!.toString()).toBe('export default function App() {}\n');
    expect(r.out.join('')).toContain('1 manual step(s) left');
  });
});

describe('--dry-run (SW2-03.2)', () => {
  it('prints the diff and what would be created, writes and creates nothing, and does not ask git or the server', async () => {
    const plan = (r: Rig): Plan => ({
      items: [
        item(r, 'a', '/work/app/App.tsx', '// one'),
        { id: 'n', file: '/work/app/ios/Mod/new.swift', create: true, result: { kind: 'edit', splices: [{ start: 0, end: 0, text: 'import Foundation\n', why: 'new' }] } },
      ],
      manual: [],
    });
    const { r, deps } = setup({ plan, tty: true });
    expect(await run(['--dry-run'], r.io, deps)).toBe(0);
    expect(r.fs.writes).toEqual([]);
    expect(r.trace).toEqual(['key', 'plan:real']);
    expect(r.trace).not.toContain('git');
    const text = r.out.join('');
    expect(text).toContain('+// one');
    expect(text).toContain('Create ios/Mod/new.swift (folder ios/Mod)');
    expect(text).toContain('+import Foundation');
    expect(r.fs.files.has('/work/app/ios/Mod/new.swift')).toBe(false);
  });

  it('exits with the code the real run would give', async () => {
    const plan = (r: Rig): Plan => ({
      items: [item(r, 'a', '/work/app/App.tsx', '// one')],
      manual: [{ id: 'p', label: 'Podfile', line: 'add use_frameworks!' }],
    });
    const { r, deps } = setup({ plan });
    expect(await run(['--dry-run'], r.io, deps)).toBe(2);
    const real = setup({ plan });
    expect(await run(['--allow-dirty'], real.r.io, real.deps)).toBe(2);
  });
});

describe('Ctrl+C during the writes (SW2-02.14)', () => {
  it('finishes the file being written, writes no other, prints --undo and exits 1', async () => {
    const plan = (r: Rig): Plan => ({
      items: ['a', 'b', 'c'].map((id) => item(r, id, `/work/app/${id}.ts`, `// ${id}`)),
      manual: [],
    });
    const { r, deps } = setup({ plan, files: { '/work/app/a.ts': 'x\n', '/work/app/b.ts': 'x\n', '/work/app/c.ts': 'x\n' } });
    const original = r.fs.renameSync.bind(r.fs);
    let renames = 0;
    r.fs.renameSync = (from, to) => {
      original(from, to);
      renames += 1;
      if (renames === 1) [...r.interrupts].forEach((h) => h()); // the person presses Ctrl+C while the first file is being written
    };
    expect(await run(['--allow-dirty'], r.io, deps)).toBe(1);
    expect(r.fs.files.get('/work/app/a.ts')!.toString()).toContain('// a');
    expect(r.fs.files.get('/work/app/b.ts')!.toString()).toBe('x\n');
    expect(r.fs.files.get('/work/app/c.ts')!.toString()).toBe('x\n');
    const text = r.out.join('');
    expect(text).toContain('Changed: a.ts');
    expect(text).toContain('`--undo`');
    expect(r.interrupts).toEqual([]);
  });
});

describe('a second run (SW2-02.12, .17)', () => {
  it('writes nothing in the project, says "Nothing to change", exits 0, and neither asks git nor opens the browser nor calls the server', async () => {
    const { r, deps } = setup({ tty: true });
    r.answers.push('y');
    await run(['--allow-other-push'], r.io, deps); // first run writes
    r.trace.length = 0;
    r.fs.writes.length = 0;
    r.out.length = 0;
    const real = { ...deps, login: async () => { r.trace.push('key'); throw new Error('must not be called'); } };
    expect(await run([], r.io, real)).toBe(0);
    expect(r.projectWrites()).toEqual([]);
    expect(r.fs.writes.filter((w) => w.includes(TMP))).toEqual([]);
    expect(r.out.join('')).toContain('Nothing to change.');
    expect(r.trace).toEqual(['plan:probe']);
  });

  it('even with other uncommitted changes in the tree', async () => {
    const { r, deps } = setup({ git: ' M README.md\0', plan: (rr) => ({ items: [item(rr, 'a', '/work/app/App.tsx', 'export default')], manual: [] }) });
    expect(await run([], r.io, deps)).toBe(0);
    expect(r.out.join('')).toContain('Nothing to change.');
    expect(r.trace).not.toContain('git');
  });
});

describe('--undo', () => {
  it('goes to the undo of the engine without detection, key or plan', async () => {
    const { r, deps } = setup();
    const code = await run(['--undo'], r.io, deps);
    expect(code).toBe(1);
    expect(r.out.join('')).toContain('There is nothing to undo');
    expect(r.trace).toEqual([]);
  });
});

// feature: platform.installer
describe('nothing is created or changed outside the app (SWS-09.1, SWS-09.5, SWS-09.6)', () => {
  const WORKER = FAKE_WORKER;
  const PACKAGE = {
    '/work/app/node_modules/@espresso-notify/web/package.json': JSON.stringify({ name: '@espresso-notify/web', version: '0.2.0', exports: { './sw.js': './dist/sw.js' } }),
    '/work/app/node_modules/@espresso-notify/web/dist/sw.js': WORKER,
  };
  const KEYED = { endpoints: ENDPOINTS, login: async () => ({ ok: true as const, result: { key: KEY, source: 'flag' as const } }) };

  /** A web app whose files are overridden by `override`, run with `-i web --yes`; `outside` files sit beside the app folder. */
  async function web(override: Record<string, string>, outside: Record<string, string> = {}) {
    const files = { ...webApp('vite-react-ts', '/work/app'), ...PACKAGE, ...override, ...outside };
    const r = rig({ files, git: '' });
    const folders: string[] = [];
    r.fs.mkdirSync = (dir) => void folders.push(dir);
    const code = await run(['-i', 'web', '--yes'], r.io, KEYED);
    return { r, code, folders, text: r.out.join('') + r.err.join('') };
  }
  const outsideWrites = (r: Rig): string[] => r.fs.writes.filter((line) => line.split(' ').slice(1).some((file) => !file.startsWith('/work/app/') && !file.startsWith(TMP)));

  it('a plan item that creates a file outside the app makes no folder and no file, and says why', async () => {
    const { r, deps } = setup({
      plan: () => ({ items: [{ id: 'evil', file: '/work/Library/LaunchAgents/x.plist', create: true, result: { kind: 'edit', splices: [insertionAt('', 0, 'x', 'test')] } }], manual: [] }),
    });
    const folders: string[] = [];
    r.fs.mkdirSync = (dir) => void folders.push(dir);
    const code = await run(['--yes'], r.io, deps);
    expect(folders).toEqual([]);
    expect(r.projectWrites()).toEqual([]);
    expect(r.fs.files.has('/work/Library/LaunchAgents/x.plist')).toBe(false);
    expect(r.out.join('') + r.err.join('')).toContain('/work/Library/LaunchAgents/x.plist is outside the app folder, so the wizard did not write it.');
    expect(code).toBe(2);
  });

  it('a Vite publicDir with ../ makes no folder and no file outside the app, and the worker becomes a manual step', async () => {
    const { r, code, folders, text } = await web({ '/work/app/vite.config.ts': "import { defineConfig } from 'vite';\nexport default defineConfig({ publicDir: '../../../Library/LaunchAgents' });\n" });
    expect(folders.filter((dir) => !dir.startsWith('/work/app'))).toEqual([]);
    expect(outsideWrites(r)).toEqual([]);
    expect([...r.fs.files.keys()].filter((file) => file.includes('LaunchAgents'))).toEqual([]);
    expect(code).not.toBe(0);
    expect(text).toMatch(/outside the app folder|manual/);
  });

  it('a Vite entry /../x.ts (it leaves the app folder) does not get the import block: the file outside the app stays as it was', async () => {
    const html = '<!doctype html><html><body><script type="module" src="/../x.ts"></script></body></html>';
    const { r, text } = await web({ '/work/app/index.html': html }, { '/work/x.ts': 'export const secret = 1;\n' });
    expect(r.fs.files.get('/work/x.ts')!.toString()).toBe('export const secret = 1;\n');
    expect(outsideWrites(r)).toEqual([]);
    expect(text).not.toContain('export const secret');
    expect(text).not.toMatch(/(Change|Create) [^\n]*x\.ts/);
  });
});

describe('the folder is checked again right before it is created (SWS-09.1, SWS-09.3)', () => {
  it('a command that runs after the plan was checked and left a link in the way makes no folder and writes no file', async () => {
    let linked = false;
    const { r, deps } = setup({
      plan: () => ({
        items: [{ id: 'sw', file: '/work/app/public/sw.js', create: true, result: { kind: 'edit', splices: [insertionAt('', 0, 'x', 'test')] } }],
        manual: [],
        installs: [{ id: 'install', command: 'npm install example', preview: [], run: async () => { linked = true; return { late: [], manual: [], checks: [] }; } }],
      }),
    });
    const folders: string[] = [];
    r.fs.mkdirSync = (dir) => void folders.push(dir);
    const lstat = r.fs.lstatSync;
    r.fs.lstatSync = (file) => (linked && file === '/work/app/public' ? { mode: 0o120777, size: 0, isFile: () => false, isDirectory: () => false, isSymbolicLink: () => true } : lstat(file));
    r.fs.files.set('/work/app/public/.keep', Buffer.from(''));
    await run(['--yes'], r.io, deps);
    expect(linked).toBe(true);
    expect(folders).toEqual([]);
    expect(r.projectWrites()).toEqual([]);
    expect(r.err.join('')).toContain('/work/app/public/sw.js is, or is inside, a symbolic link, so the wizard did not write it.');
  });
});

describe('the diff header shows the real path (SWS-09.5)', () => {
  it('shows the real path when it is not the path of the plan, and nothing extra when it is', async () => {
    const { r, deps } = setup({ tty: true });
    r.fs.realpathSync = (file) => (file === '/work/app' ? '/mnt/data/app' : file.replace(/^\/work\/app/, '/mnt/data/app'));
    r.answers.push('y');
    await run(['--allow-other-push'], r.io, deps);
    expect(r.out.join('')).toContain('Change App.tsx [real path: /mnt/data/app/App.tsx]');

    const plain = setup({ tty: true });
    plain.r.answers.push('y');
    await run(['--allow-other-push'], plain.r.io, plain.deps);
    expect(plain.r.out.join('')).toContain('Change App.tsx\n');
    expect(plain.r.out.join('')).not.toContain('real path');
  });
});
