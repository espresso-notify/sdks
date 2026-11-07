// feature: platform.installer
// SWW-07.1 to .3: running the wizard again after the package was updated renews the worker the wizard wrote and nobody edited.
import { createdHeader, markHash, parseCreatedHeader } from '../../src/engine/marks';
import { run, type RunDeps } from '../../src/run';
import { planWorkerUpdate } from '../../src/web/worker-update';
import { rig, type Rig } from '../helpers/io';
import { memfs } from '../helpers/memfs';
import { FAKE_WORKER, webApp } from '../helpers/web';
import path from 'node:path';

const ROOT = '/work/app';
const KEY = 'pk_live_abcdefghijkl';
const OLD = FAKE_WORKER;
const NEW = `${FAKE_WORKER}self.addEventListener('notificationclick', () => {});\n`;
const DEST = `${ROOT}/public/push/espressonotify/espresso-notify-sw.js`;
const REL = 'public/push/espressonotify/espresso-notify-sw.js';
const owned = (body: string, dir: 'new' | 'existing' = 'new'): string => `${createdHeader('//', body, dir === 'new')}\n${body}`;

const packaged = (worker: string): Record<string, string> => ({
  [`${ROOT}/node_modules/@espresso-notify/web/package.json`]: JSON.stringify({ name: '@espresso-notify/web', version: '0.3.0', exports: { './sw.js': './dist/sw.js' } }),
  [`${ROOT}/node_modules/@espresso-notify/web/dist/sw.js`]: worker,
});

/** A Vite app that has the package, the client and the entry already; only the worker file varies. */
function app(worker: string | null): Record<string, string> {
  const files = webApp('vite-react-ts', ROOT, worker === null ? {} : { [REL]: worker });
  files[`${ROOT}/package.json`] = JSON.stringify({ ...JSON.parse(files[`${ROOT}/package.json`]), dependencies: { '@espresso-notify/web': '^0.2.0', react: '19.0.0' } });
  return files;
}

const deps: RunDeps = {
  endpoints: { api: 'https://api.example.test', panel: 'https://panel.example.test' },
  login: async (_io, _options, _endpoints, _state, config) => ({
    ok: true,
    result: { key: KEY, source: 'browser', organization: 'Acme', project: 'Site', webPush: true, originsAdded: config?.web ? [...config.web.origins] : [] },
  }),
};

/** The wizard once, so the client and the entry are in place; then the world as the update left it. */
async function settled(): Promise<Record<string, string>> {
  const r = rig({ files: { ...app(null), ...packaged(OLD) }, git: '' });
  expect(await run(['-i', 'web', '--yes'], r.io, deps)).toBe(0);
  return Object.fromEntries([...r.fs.files].map(([file, bytes]) => [file, bytes.toString('utf8')]));
}
const again = async (files: Record<string, string>, argv: string[] = ['--yes']): Promise<{ r: Rig; code: number }> => {
  const r = rig({ files, git: '' });
  const code = await run(['-i', 'web', ...argv], r.io, deps);
  return { r, code };
};

describe('a worker the wizard wrote, intact, and a newer worker in the package (SWW-07.1)', () => {
  it('is renewed with a summary of the change and a new header, and the next run changes nothing', async () => {
    const base = await settled();
    expect(base[DEST]).toBe(owned(OLD));
    const world = { ...base, ...packaged(NEW) };
    const { r, code } = await again(world);
    expect(code).toBe(0);
    const out = r.out.join('');
    expect(out).toContain(`Replace ${REL} (${Buffer.byteLength(owned(OLD))} bytes -> ${Buffer.byteLength(owned(NEW))} bytes)`);
    expect(out).not.toContain("// show it once\n  });");
    expect(r.fs.files.get(DEST)!.toString()).toBe(owned(NEW));
    expect(parseCreatedHeader(r.fs.files.get(DEST)!.toString())).toMatchObject({ sha: markHash(NEW), dir: 'new', intact: true });
    expect(r.spawned.filter((s) => s.file !== 'git')).toEqual([]);

    const next = Object.fromEntries([...r.fs.files].map(([file, bytes]) => [file, bytes.toString('utf8')]));
    const last = await again(next, []);
    expect(last.code).toBe(0);
    expect(last.r.out.join('')).toContain('Nothing to change.');
    expect(last.r.fs.writes).toEqual([]);
  });

  it('the dry run says it would update and writes nothing', async () => {
    const world = { ...(await settled()), ...packaged(NEW) };
    const { r } = await again(world, ['--dry-run']);
    expect(r.out.join('')).toContain(`Would update: ${REL}`);
    expect(r.projectWrites()).toEqual([]);
    expect(r.fs.files.get(DEST)!.toString()).toBe(owned(OLD));
  });

  it('keeps what the header says about the folder (dir:existing stays dir:existing)', async () => {
    const files = { ...app(owned(OLD, 'existing')), ...packaged(NEW) };
    const { r } = await again(files);
    expect(parseCreatedHeader(r.fs.files.get(DEST)!.toString())).toMatchObject({ dir: 'existing', intact: true });
  });
});

describe('a worker whose body does not match the hash of its header (SWW-07.2)', () => {
  it('is not replaced and is listed as a step by hand with the path of the package worker', async () => {
    const edited = `${owned(OLD)}// my own line\n`;
    const files = { ...(await settled()), ...packaged(NEW), [DEST]: edited };
    const { r, code } = await again(files);
    expect(code).toBe(2);
    expect(r.fs.files.get(DEST)!.toString()).toBe(edited);
    expect(r.out.join('')).toContain(`${REL} was edited after the wizard wrote it`);
    expect(r.out.join('')).toContain('node_modules/@espresso-notify/web/dist/sw.js');
    expect(r.out.join('')).not.toMatch(/^Done\.$/m);
  });
});

describe('a worker with no header and other bytes (SWW-07.3)', () => {
  it('follows the rule of the first install: not touched, a step by hand', async () => {
    const files = { ...(await settled()), ...packaged(NEW), [DEST]: OLD };
    const { r, code } = await again(files);
    expect(code).toBe(2);
    expect(r.fs.files.get(DEST)!.toString()).toBe(OLD);
    expect(r.out.join('')).toContain('exists and is not the worker of the package');
  });

  it('the same bytes as the package are already done', async () => {
    const files = { ...(await settled()), ...packaged(NEW), [DEST]: NEW };
    const { r, code } = await again(files, []);
    expect(code).toBe(0);
    expect(r.out.join('')).toContain('Nothing to change.');
  });
});

describe('planWorkerUpdate', () => {
  const io = (files: Record<string, string>) => ({ fs: memfs(files), path: path.posix });
  const web = { publicDir: 'public', base: null } as const;

  it('says what it found: create, update, already, manual and the reasons to stop', () => {
    expect(planWorkerUpdate(io({ ...packaged(NEW) }), ROOT, web)).toMatchObject({ action: 'create' });
    expect(planWorkerUpdate(io({ ...packaged(NEW), [DEST]: owned(OLD) }), ROOT, web)).toMatchObject({ action: 'update' });
    expect(planWorkerUpdate(io({ ...packaged(NEW), [DEST]: owned(NEW) }), ROOT, web)).toMatchObject({ action: 'already' });
    expect(planWorkerUpdate(io({ ...packaged(NEW), [DEST]: OLD }), ROOT, web)).toMatchObject({ action: 'manual', manual: { id: 'web-worker' } });
    expect(planWorkerUpdate(io({}), ROOT, web).stop).toContain('is not in node_modules');
    expect(planWorkerUpdate(io({ [`${ROOT}/node_modules/@espresso-notify/web/package.json`]: JSON.stringify({ name: '@espresso-notify/web' }) }), ROOT, web).stop).toContain('too old');
  });

  it('the item of an update renews the file and says so in the dry run', () => {
    const change = planWorkerUpdate(io({ ...packaged(NEW), [DEST]: owned(OLD) }), ROOT, web);
    expect(change.item).toMatchObject({ label: REL, create: false, would: `Would update: ${REL}`, done: `Updated ${REL} to the worker of the installed package.` });
    expect(change.item?.summary).toContain(`${Buffer.byteLength(owned(OLD))} bytes -> ${Buffer.byteLength(owned(NEW))} bytes`);
  });
});
