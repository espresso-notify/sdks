// feature: platform.installer
// SWW-05.1, .2: `--undo` after the web flow gives the tree back, asks before it deletes what the person edited, and prints the
// command that removes the package without running it.
import { undo } from '../../src/engine/undo';
import { run, type RunDeps } from '../../src/run';
import { rig, type Rig } from '../helpers/io';
import { VARIANT_NAMES, variantOf } from '../helpers/variants';
import { FAKE_WORKER, webApp, WEB_TEMPLATES, type WebTemplate } from '../helpers/web';

const ROOT = '/work/app';
const KEY = 'pk_live_abcdefghijkl';
const PACKAGE = {
  [`${ROOT}/node_modules/@espresso-notify/web/package.json`]: JSON.stringify({ name: '@espresso-notify/web', version: '0.2.0', exports: { './sw.js': './dist/sw.js' } }),
  [`${ROOT}/node_modules/@espresso-notify/web/dist/sw.js`]: FAKE_WORKER,
};
const ENTRIES: Partial<Record<WebTemplate, string[]>> = {
  'vite-react-ts': ['src/main.tsx'],
  'vite-vanilla': ['src/main.js'],
  'next-app': ['app/layout.tsx'],
  'next-pages': ['pages/_app.tsx'],
  cra: ['src/index.tsx'],
  angular: ['src/main.ts'],
  remix: ['app/entry.client.tsx'],
};

const deps: RunDeps = {
  endpoints: { api: 'https://api.example.test', panel: 'https://panel.example.test' },
  login: async (_io, _options, _endpoints, _state, config) => ({
    ok: true,
    result: { key: KEY, source: 'browser', organization: 'Acme', project: 'Site', webPush: true, originsAdded: config?.web ? [...config.web.origins] : [] },
  }),
};

/**
 * The entry.client of the Remix fixture is the default of the framework byte for byte. With no marker comment nothing tells it
 * from the file the wizard creates when an app has none (the same default plus the import), so --undo deletes it; the app does
 * not change, because Remix uses that same default when the file is absent.
 */
const withoutDefaultEntry = (template: string, tree: Record<string, string>): Record<string, string> =>
  template === 'remix' ? Object.fromEntries(Object.entries(tree).filter(([file]) => !file.endsWith('/app/entry.client.tsx'))) : tree;
const snapshot = (r: Rig): Record<string, string> => Object.fromEntries([...r.fs.files].map(([file, bytes]) => [file, bytes.toString('utf8')]));
const sameTree = (after: Record<string, string>, before: Record<string, string>): void => {
  expect(Object.keys(after).sort()).toEqual(Object.keys(before).sort());
  for (const [file, text] of Object.entries(before)) expect([file, after[file]]).toEqual([file, text]);
};

async function applied(files: Record<string, string>, tty = false) {
  const r = rig({ files: { ...PACKAGE, ...files }, git: '', tty });
  const before = snapshot(r);
  const code = await run(['-i', 'web', '--yes'], r.io, deps);
  expect([0, 2]).toContain(code);
  return { r, before, after: snapshot(r) };
}
const runUndo = (r: Rig, args: Partial<Parameters<typeof undo>[1]> = {}) => undo(r.io, { yes: true, dryRun: false, ...args });

describe('apply and undo give the tree back, byte for byte (SWW-05.1)', () => {
  it.each(WEB_TEMPLATES)('%s', async (template) => {
    const { r, before, after } = await applied(webApp(template, ROOT));
    expect(Object.keys(after).length).toBeGreaterThanOrEqual(Object.keys(before).length);
    const code = await runUndo(r);
    expect([0, 1]).toContain(code);
    sameTree(snapshot(r), withoutDefaultEntry(template, before));
  });

  it.each(VARIANT_NAMES)('the entry file in the variant %s', async (variant) => {
    for (const [template, entries] of Object.entries(ENTRIES) as [WebTemplate, string[]][]) {
      const files = webApp(template, ROOT);
      for (const entry of entries) files[`${ROOT}/${entry}`] = variantOf(files[`${ROOT}/${entry}`], variant);
      const { r, before, after } = await applied(files);
      for (const entry of entries) expect(after[`${ROOT}/${entry}`]).not.toBe(before[`${ROOT}/${entry}`]);
      expect(await runUndo(r)).toBe(0);
      sameTree(snapshot(r), before);
    }
  });

  it('the worker folder the wizard made goes away with the folder that held it, and nothing else of public/ does', async () => {
    const { r } = await applied(webApp('vite-react-ts', ROOT));
    expect(await runUndo(r)).toBe(0);
    expect(r.fs.writes.filter((w) => w.startsWith('rmdir'))).toEqual([`rmdir ${ROOT}/public/push/espressonotify`, `rmdir ${ROOT}/public/push`]);
    expect(r.fs.files.has(`${ROOT}/public/favicon.svg`)).toBe(true);
  });

  it('a folder of the worker that holds a file of the person is never removed', async () => {
    const files = webApp('vite-react-ts', ROOT, { 'public/push/espressonotify/readme.txt': 'mine\n' });
    const { r, before } = await applied(files);
    expect(r.fs.files.get(`${ROOT}/public/push/espressonotify/espresso-notify-sw.js`)!.toString()).not.toMatch(/@espresso-notify created/);
    expect(await runUndo(r)).toBe(0);
    expect(r.fs.writes.filter((w) => w.startsWith('rmdir'))).toEqual([]);
    sameTree(snapshot(r), before);
  });

  it('a dry run changes and deletes nothing', async () => {
    const { r, after } = await applied(webApp('next-app', ROOT));
    expect(await runUndo(r, { dryRun: true })).toBe(0);
    sameTree(snapshot(r), after);
    expect(r.out.join('')).toContain('Would delete');
  });
});

describe('a file the person edited (SWW-05.2)', () => {
  it('without a terminal it stays and is listed as a step by hand; the rest is undone', async () => {
    const { r, before } = await applied(webApp('vite-react-ts', ROOT));
    const mine = `${ROOT}/src/espresso-notify.ts`;
    r.fs.files.set(mine, Buffer.from(`${r.fs.files.get(mine)!.toString()}// mine\n`));
    const code = await runUndo(r);
    expect(code).toBe(2);
    expect(r.fs.files.has(mine)).toBe(true);
    expect(r.out.join('')).toContain('was edited after the wizard created it, so it was kept');
    expect(r.fs.files.get(`${ROOT}/src/main.tsx`)!.toString()).toBe(before[`${ROOT}/src/main.tsx`]);
    expect(r.fs.files.has(`${ROOT}/public/push/espressonotify/espresso-notify-sw.js`)).toBe(false);
  });

  it('with a terminal it asks first, and a no keeps the file', async () => {
    const { r } = await applied(webApp('vite-react-ts', ROOT), true);
    const mine = `${ROOT}/src/espresso-notify.ts`;
    r.fs.files.set(mine, Buffer.from(`${r.fs.files.get(mine)!.toString()}// mine\n`));
    r.confirms.push('no');
    expect(await undo(r.io, { yes: false, dryRun: false })).toBe(2);
    expect(r.asked.some((q) => q.includes('was edited after the wizard created it. Delete it anyway?'))).toBe(true);
    expect(r.fs.files.has(mine)).toBe(true);
  });

  it('an import of the client module counts as the wizard\'s (it names the module the wizard deletes), so --undo takes it out with the module (WNM-09)', async () => {
    const files = webApp('vite-react-ts', ROOT);
    files[`${ROOT}/src/main.tsx`] = files[`${ROOT}/src/main.tsx`].replace("import App from './App.tsx'", "import App from './App.tsx'\nimport './espresso-notify'");
    const { r, after } = await applied(files);
    expect(after[`${ROOT}/src/main.tsx`]).toContain("import './espresso-notify'");
    expect(after[`${ROOT}/src/main.tsx`]).not.toContain('@espresso-notify begin');
    await runUndo(r);
    expect(r.fs.files.get(`${ROOT}/src/main.tsx`)!.toString()).not.toContain("import './espresso-notify'");
  });
});

describe('confirmation and what does not match (owner answer B, WNM-08, WNM-12)', () => {
  it('at a terminal it shows each removal and asks before it writes; yes to each gives the tree back', async () => {
    const { r, before } = await applied(webApp('vite-react-ts', ROOT), true);
    const asked = r.asked.length;
    for (let i = 0; i < 10; i += 1) r.confirms.push('yes');
    expect(await undo(r.io, { yes: false, dryRun: false })).toBe(0);
    expect(r.asked.length).toBeGreaterThan(asked);
    expect(r.out.join('')).toContain("-import './espresso-notify'");
    sameTree(snapshot(r), before);
  });

  it('an import of the client module in another form is never removed, even with --yes: it is listed as a line to remove by hand', async () => {
    const { r } = await applied(webApp('vite-react-ts', ROOT));
    const main = `${ROOT}/src/main.tsx`;
    const text = r.fs.files.get(main)!.toString().replace("import './espresso-notify'", "import { espresso } from './espresso-notify'");
    r.fs.files.set(main, Buffer.from(text));
    expect(await runUndo(r)).toBe(2);
    expect(r.fs.files.get(main)!.toString()).toBe(text);
    expect(r.out.join('')).toContain("remove this line by hand: import { espresso } from './espresso-notify'");
  });
});

describe('the command that removes the package (SWW-05.1)', () => {
  const lock: Record<string, [string, string]> = {
    'package-lock.json': ['npm', 'npm uninstall @espresso-notify/web'],
    'yarn.lock': ['yarn', 'yarn remove @espresso-notify/web'],
    'pnpm-lock.yaml': ['pnpm', 'pnpm remove @espresso-notify/web'],
    'bun.lockb': ['bun', 'bun remove @espresso-notify/web'],
  };
  it.each(Object.entries(lock))('%s: %s is printed and nothing is uninstalled', async (file, [, command]) => {
    const files = webApp('vite-react-ts', ROOT, { [file]: '' });
    files[`${ROOT}/package.json`] = JSON.stringify({ ...JSON.parse(files[`${ROOT}/package.json`]), dependencies: { ...JSON.parse(files[`${ROOT}/package.json`]).dependencies, '@espresso-notify/web': '^0.2.0' } });
    const { r } = await applied(files);
    const before = r.spawned.length;
    r.out.length = 0;
    await runUndo(r);
    expect(r.out.join('')).toContain(`To remove the packages the wizard installs, run: ${command}`);
    expect(r.spawned.length).toBe(before);
  });

  it('--pm decides when the lock files do not', async () => {
    const files = webApp('vite-react-ts', ROOT);
    files[`${ROOT}/package.json`] = JSON.stringify({ ...JSON.parse(files[`${ROOT}/package.json`]), dependencies: { '@espresso-notify/web': '^0.2.0' } });
    const { r } = await applied(files);
    r.out.length = 0;
    await runUndo(r, { pm: 'pnpm' });
    expect(r.out.join('')).toContain('pnpm remove @espresso-notify/web');
  });
});
