// feature: platform.installer
// SWF-09.7: `--undo` after the flow of the new frameworks gives every fixture back byte for byte, including the browser entry
// the wizard created (`app/entry.client`) and the folder it made; a file the person edited is asked about or kept and listed.
import { undo } from '../../src/engine/undo';
import { run, type RunDeps } from '../../src/run';
import { rig, type Rig } from '../helpers/io';
import { FAKE_WORKER, webApp, WEB_FRAMEWORK_TEMPLATES, type WebFrameworkTemplate, type WebTemplate } from '../helpers/web';

const ROOT = '/work/app';
const PACKAGE = {
  [`${ROOT}/node_modules/@espresso-notify/web/package.json`]: JSON.stringify({ name: '@espresso-notify/web', version: '0.2.0', exports: { './sw.js': './dist/sw.js' } }),
  [`${ROOT}/node_modules/@espresso-notify/web/dist/sw.js`]: FAKE_WORKER,
};
const deps: RunDeps = {
  endpoints: { api: 'https://api.example.test', panel: 'https://panel.example.test' },
  login: async (_io, _options, _endpoints, _state, config) => ({
    ok: true,
    result: { key: 'pk_live_abcdefghijkl', source: 'browser', organization: 'Acme', project: 'Site', webPush: true, originsAdded: config?.web ? [...config.web.origins] : [] },
  }),
};
const VITE_UI: WebTemplate[] = ['vite-preact-ts', 'vite-vue-ts', 'vite-svelte-ts', 'vite-solid-ts'];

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
const withoutEntry = (template: WebFrameworkTemplate): Record<string, string> => {
  const files = webApp(template, ROOT);
  for (const name of Object.keys(files)) if (/\/app\/entry\.client\./.test(name)) delete files[name];
  return files;
};

describe('apply and undo on the fixtures of the new frameworks (SWF-09.7)', () => {
  it.each<[WebTemplate | WebFrameworkTemplate]>([...VITE_UI, ...WEB_FRAMEWORK_TEMPLATES].map((t) => [t]))('%s: the tree comes back byte for byte', async (template) => {
    const { r, before, after } = await applied(webApp(template, ROOT));
    expect(Object.keys(after).length).toBeGreaterThanOrEqual(Object.keys(before).length);
    expect(await runUndo(r)).toBe(0);
    sameTree(snapshot(r), before);
  });

  it.each<[WebFrameworkTemplate]>([['remix-no-entry'], ['react-router-fw']])('%s without an entry.client: the file the wizard created is deleted with its hash', async (template) => {
    const files = withoutEntry(template);
    const { r, before, after } = await applied(files);
    const entry = `${ROOT}/app/entry.client.tsx`;
    expect(after[entry]).toContain('@espresso-notify created');
    expect(before[entry]).toBeUndefined();
    expect(await runUndo(r)).toBe(0);
    expect(r.fs.files.has(entry)).toBe(false);
    sameTree(snapshot(r), before);
  });
});

describe('a file the wizard created and the person edited afterwards (SWF-09.7)', () => {
  it('without a terminal it stays and is listed as a step by hand; the rest is undone', async () => {
    const { r } = await applied(withoutEntry('remix-no-entry'));
    const entry = `${ROOT}/app/entry.client.tsx`;
    r.fs.files.set(entry, Buffer.from(`${r.fs.files.get(entry)!.toString()}// mine\n`));
    expect(await runUndo(r)).toBe(2);
    expect(r.fs.files.has(entry)).toBe(true);
    expect(r.out.join('')).toContain('was edited after the wizard created it, so it was kept');
    expect(r.fs.files.has(`${ROOT}/public/push/espressonotify/espresso-notify-sw.js`)).toBe(false);
  });

  it('with a terminal it asks first, and a no keeps the file; a yes deletes it', async () => {
    const no = await applied(withoutEntry('react-router-fw'), true);
    const entry = `${ROOT}/app/entry.client.tsx`;
    no.r.fs.files.set(entry, Buffer.from(`${no.r.fs.files.get(entry)!.toString()}// mine\n`));
    no.r.confirms.push('no');
    expect(await undo(no.r.io, { yes: false, dryRun: false })).toBe(2);
    expect(no.r.asked.some((q) => q.includes('was edited after the wizard created it. Delete it anyway?'))).toBe(true);
    expect(no.r.fs.files.has(entry)).toBe(true);

    const yes = await applied(withoutEntry('react-router-fw'), true);
    yes.r.fs.files.set(entry, Buffer.from(`${yes.r.fs.files.get(entry)!.toString()}// mine\n`));
    yes.r.confirms.push('yes', 'yes', 'yes');
    expect(await undo(yes.r.io, { yes: false, dryRun: false })).toBe(0);
    expect(yes.r.fs.files.has(entry)).toBe(false);
  });

  it('a line the person added to the Astro layout outside the block is kept by the undo', async () => {
    const { r, before } = await applied(webApp('astro-layout', ROOT));
    const layout = `${ROOT}/src/layouts/Layout.astro`;
    const text = r.fs.files.get(layout)!.toString();
    r.fs.files.set(layout, Buffer.from(`<!-- mine -->\n${text}`));
    expect(await runUndo(r)).toBe(0);
    expect(r.fs.files.get(layout)!.toString()).toBe(`<!-- mine -->\n${before[layout]}`);
  });
});

/** `rmdir` of the real file system refuses a folder that holds a file; the in-memory one only records the call. */
function refuseNonEmptyFolders(r: Rig): void {
  const record = r.fs.rmdirSync.bind(r.fs);
  r.fs.rmdirSync = (dir: string) => {
    if ([...r.fs.files.keys()].some((file) => file.startsWith(`${dir}/`))) throw Object.assign(new Error('not empty'), { code: 'ENOTEMPTY' });
    record(dir);
  };
}

describe('the folder the wizard made (dir:new) (SWF-09.7)', () => {
  it('goes away when it is empty, and stays when the person put a file in it', async () => {
    const empty = await applied(webApp('react-router-fw', ROOT));
    refuseNonEmptyFolders(empty.r);
    expect(empty.after[`${ROOT}/lib/espresso-notify.ts`]).toContain('dir:new');
    expect(await runUndo(empty.r)).toBe(0);
    expect(empty.r.fs.writes.some((w) => w === `rmdir ${ROOT}/lib`)).toBe(true);

    const kept = await applied(webApp('react-router-fw', ROOT));
    refuseNonEmptyFolders(kept.r);
    kept.r.fs.files.set(`${ROOT}/lib/mine.ts`, Buffer.from('export {};\n'));
    expect(await runUndo(kept.r)).toBe(0);
    expect(kept.r.fs.files.has(`${ROOT}/lib/mine.ts`)).toBe(true);
    expect(kept.r.fs.files.has(`${ROOT}/lib/espresso-notify.ts`)).toBe(false);
    expect(kept.r.fs.writes.some((w) => w === `rmdir ${ROOT}/lib`)).toBe(false);
  });

  it('a folder that was there before (dir:existing) is never removed', async () => {
    const { r, after } = await applied(webApp('vite-vue-ts', ROOT));
    expect(after[`${ROOT}/src/espresso-notify.ts`]).toContain('dir:existing');
    expect(await runUndo(r)).toBe(0);
    expect(r.fs.writes.some((w) => w === `rmdir ${ROOT}/src`)).toBe(false);
  });
});
