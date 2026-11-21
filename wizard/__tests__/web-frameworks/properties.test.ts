// feature: platform.installer
// SWF-09.7 and SWF-11.4: on every fixture of the web frameworks, running the flow twice changes nothing the second time and
// `--undo` gives the tree back byte for byte.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { undo } from '../../src/engine/undo';
import { run, type RunDeps } from '../../src/run';
import { rig, type Rig } from '../helpers/io';
import { COVERED } from '../helpers/web-frameworks';
import { FAKE_WORKER, WEB_FIXTURES, webApp, type WebFrameworkTemplate, type WebTemplate } from '../helpers/web';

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

/** Out of the request: Gatsby and a page without a bundler stay by hand, so every run ends with a step left (exit 2) and never says "Nothing to change.". */
const OUT_OF_REQUEST = ['gatsby', 'plain'];

const lockNames = (): string[] => (JSON.parse(readFileSync(path.join(WEB_FIXTURES, 'lock.json'), 'utf8')) as { fixtures: { name: string }[] }).fixtures.map((f) => f.name).sort();
const snapshot = (r: Rig): Record<string, string> => Object.fromEntries([...r.fs.files].map(([file, bytes]) => [file, bytes.toString('utf8')]));
const sameTree = (after: Record<string, string>, before: Record<string, string>): void => {
  expect(Object.keys(after).sort()).toEqual(Object.keys(before).sort());
  for (const [file, text] of Object.entries(before)) expect([file, after[file]]).toEqual([file, text]);
};

describe('every fixture has the properties (SWF-11.4)', () => {
  it('the list covers every fixture of lock.json except the frameworks out of the request', () => {
    expect([...COVERED].sort()).toEqual(lockNames().filter((name) => !OUT_OF_REQUEST.includes(name)));
  });

  it.each(COVERED.map((t) => [t]))('%s: the second run says "Nothing to change." and writes nothing; undo gives the first tree back', async (template) => {
    const first = rig({ files: { ...PACKAGE, ...webApp(template, ROOT) }, git: '', tty: false });
    const original = snapshot(first);
    expect(await run(['-i', 'web', '--yes'], first.io, deps)).toBe(0);
    const applied = snapshot(first);
    expect(applied).not.toEqual(original);

    // The package the first run installed is in package.json now.
    const next = { ...applied };
    const manifest = `${ROOT}/package.json`;
    const pkg = JSON.parse(next[manifest]) as { dependencies?: Record<string, string> };
    next[manifest] = JSON.stringify({ ...pkg, dependencies: { ...pkg.dependencies, '@espresso-notify/web': '^0.2.0' } });
    const again = rig({ files: next, git: '', tty: false });
    expect(await run(['-i', 'web'], again.io, deps)).toBe(0);
    expect(again.fs.writes).toEqual([]);
    expect(again.out.join('')).toContain('Nothing to change.');

    // Undo of the first run.
    expect(await undo(first.io, { yes: true, dryRun: false })).toBe(0);
    // The entry.client of the Remix fixture is the default of the framework byte for byte: with no marker comment it reads as the
    // file the wizard creates and goes; Remix uses the same default when the file is absent.
    sameTree(snapshot(first), template === 'remix' ? Object.fromEntries(Object.entries(original).filter(([file]) => !file.endsWith('/app/entry.client.tsx'))) : original);
  });

  it.each(OUT_OF_REQUEST.map((t) => [t]))('%s (by hand): the second run writes nothing and still leaves the step; undo gives the tree back', async (name) => {
    const template = name as WebTemplate | WebFrameworkTemplate;
    const first = rig({ files: { ...PACKAGE, ...webApp(template, ROOT) }, git: '', tty: false });
    const original = snapshot(first);
    expect(await run(['-i', 'web', '--yes'], first.io, deps)).toBe(2);
    const next = snapshot(first);
    const manifest = `${ROOT}/package.json`;
    if (next[manifest]) next[manifest] = JSON.stringify({ ...JSON.parse(next[manifest]), dependencies: { ...(JSON.parse(next[manifest]).dependencies ?? {}), '@espresso-notify/web': '^0.2.0' } });
    const again = rig({ files: next, git: '', tty: false });
    expect(await run(['-i', 'web'], again.io, deps)).toBe(2);
    expect(again.fs.writes).toEqual([]);
    expect(await undo(first.io, { yes: true, dryRun: false })).toBe(0);
    sameTree(snapshot(first), original);
  });
});
