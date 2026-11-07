// feature: platform.installer
// SWF-08.1, .2 and SWF-02, SWF-04, SWF-05, SWF-06 (SWF-06 and SWF-07 moved from a step by hand to the plan): the web plan of the new frameworks.
import path from 'node:path';
import { readPackage } from '../../src/detect/fsutil';
import { run, type RunDeps } from '../../src/run';
import { detectWeb, type WebDetection } from '../../src/web/detect';
import { strategyOf, type Strategy } from '../../src/web';
import { rig, type Rig } from '../helpers/io';
import { memfs } from '../helpers/memfs';
import { FAKE_WORKER, webApp, type WebFrameworkTemplate, type WebTemplate } from '../helpers/web';

const ROOT = '/work/app';
const KEY = 'pk_live_abcdefghijkl';
const PACKAGE = {
  [`${ROOT}/node_modules/@espresso-notify/web/package.json`]: JSON.stringify({ name: '@espresso-notify/web', version: '0.2.0', exports: { './sw.js': './dist/sw.js' } }),
  [`${ROOT}/node_modules/@espresso-notify/web/dist/sw.js`]: FAKE_WORKER,
};
const deps: RunDeps = {
  endpoints: { api: 'https://api.example.test', panel: 'https://panel.example.test' },
  login: async (_io, _options, _endpoints, _state, config) => ({
    ok: true,
    result: { key: KEY, source: 'browser', organization: 'Acme', project: 'Site', webPush: true, originsAdded: config?.web ? [...config.web.origins] : [] },
  }),
};
const WORKER = 'push/espressonotify/espresso-notify-sw.js';

const written = (r: Rig): string[] => r.fs.writes.filter((line) => line.startsWith('rename ')).map((line) => line.split(' ')[2].replace(`${ROOT}/`, '')).sort();
async function flow(files: Record<string, string>) {
  const r = rig({ files: { ...PACKAGE, ...files }, git: '', tty: false });
  const code = await run(['-i', 'web', '--yes'], r.io, deps);
  return { r, code, out: r.out.join(''), files: written(r) };
}
const detectOf = (files: Record<string, string>): WebDetection => {
  const io = { fs: memfs(files), path: path.posix };
  return detectWeb(io, ROOT, readPackage(io, ROOT), true) as WebDetection;
};

type Template = WebTemplate | WebFrameworkTemplate;
// What each fixture is planned as, and the files its plan writes (the module is `espresso-notify.(ts|js)` wherever the rule puts it).
const TABLE: { template: Template; strategy: Strategy; entry: string; worker: string }[] = [
  { template: 'vite-react-ts', strategy: 'files', entry: 'src/main.tsx', worker: `public/${WORKER}` },
  { template: 'vite-preact-ts', strategy: 'files', entry: 'src/main.tsx', worker: `public/${WORKER}` },
  { template: 'vite-vue-ts', strategy: 'files', entry: 'src/main.ts', worker: `public/${WORKER}` },
  { template: 'vite-svelte-ts', strategy: 'files', entry: 'src/main.ts', worker: `public/${WORKER}` },
  { template: 'vite-solid-ts', strategy: 'files', entry: 'src/index.tsx', worker: `public/${WORKER}` },
  { template: 'vue-cli', strategy: 'files', entry: 'src/main.js', worker: `public/${WORKER}` },
  { template: 'solidstart', strategy: 'files', entry: 'src/entry-client.tsx', worker: `public/${WORKER}` },
  { template: 'angular-ngmodule', strategy: 'files', entry: 'src/main.ts', worker: `public/${WORKER}` },
  { template: 'remix', strategy: 'files', entry: 'app/entry.client.tsx', worker: `public/${WORKER}` },
  { template: 'remix-no-entry', strategy: 'files', entry: 'app/entry.client.tsx', worker: `public/${WORKER}` },
  { template: 'react-router-fw', strategy: 'files', entry: 'app/entry.client.tsx', worker: `public/${WORKER}` },
  { template: 'astro', strategy: 'files', entry: 'src/pages/index.astro', worker: `public/${WORKER}` },
  { template: 'astro-layout', strategy: 'files', entry: 'src/layouts/Layout.astro', worker: `public/${WORKER}` },
  { template: 'astro-island', strategy: 'files', entry: 'src/pages/index.astro', worker: `public/${WORKER}` },
];

describe('the strategy and the whole plan of each fixture (SWF-02, .04, .05, .06, .07, .08)', () => {
  it.each(TABLE)('$template is $strategy', ({ template, strategy }) => {
    expect(strategyOf(detectOf(webApp(template, ROOT)))).toBe(strategy);
  });

  it.each(TABLE)('$template: installs the package, copies the worker, writes the module and the entry, exits 0, and a second run changes nothing', async ({ template, entry, worker }) => {
    const first = await flow(webApp(template, ROOT));
    expect(first.files).toEqual(expect.arrayContaining([worker, entry]));
    const rest = first.files.filter((file) => file !== worker && file !== entry);
    expect(rest).toHaveLength(1);
    expect(rest[0]).toMatch(/^(?:src\/)?(?:lib\/)?espresso-notify\.(?:ts|js)$/);
    expect(first.r.spawned.filter((s) => s.file !== 'git').map((s) => [s.file, ...s.args])).toEqual([['npm', 'install', '@espresso-notify/web']]);
    expect(first.code).toBe(0);
    expect(first.out).toMatch(/^Done\.$/m);

    const next = Object.fromEntries([...first.r.fs.files].map(([file, bytes]) => [file, bytes.toString('utf8')]));
    const manifest = `${ROOT}/package.json`;
    next[manifest] = JSON.stringify({ ...JSON.parse(next[manifest]), dependencies: { ...JSON.parse(next[manifest]).dependencies, '@espresso-notify/web': '^0.2.0' } });
    const again = rig({ files: next, git: '', tty: false });
    expect(await run(['-i', 'web'], again.io, deps)).toBe(0);
    expect(again.fs.writes).toEqual([]);
    expect(again.out.join('')).toContain('Nothing to change.');
  });

  it('SWF-06: Remix and React Router no longer leave the entry to the person, and the entry they create is the one named', async () => {
    for (const template of ['remix-no-entry', 'react-router-fw'] as const) {
      const done = await flow(webApp(template, ROOT));
      expect(done.files).toContain('app/entry.client.tsx');
      expect(done.out).not.toMatch(/manual step/);
    }
  });

  it('SWF-07: Astro is wired by the plan, no longer a step by hand', async () => {
    const done = await flow(webApp('astro', ROOT));
    expect(done.files).toContain('src/pages/index.astro');
    expect(done.code).toBe(0);
  });
});

describe('SWF-08.1, SWF-08.2: Gatsby and a framework with no strategy', () => {
  it('Gatsby: the package, the worker in static, the snippet with gatsby-browser.js, no code edited, exit 2', async () => {
    const files = webApp('gatsby', ROOT);
    expect(strategyOf(detectOf(files))).toBe('snippet');
    const done = await flow(files);
    expect(done.files).toEqual([`static/${WORKER}`]);
    expect(done.r.spawned.filter((s) => s.file !== 'git').map((s) => [s.file, ...s.args])).toEqual([['npm', 'install', '@espresso-notify/web']]);
    expect(done.code).toBe(2);
    expect(done.out).toContain('gatsby-browser.js');
    expect(done.out).toMatch(/manual step\(s\) left/);
    expect(done.out).toContain('export async function enableNotifications');
    for (const [file, bytes] of done.r.fs.files) {
      if (file.startsWith(`${ROOT}/src/`) || file.endsWith('gatsby-config.js')) expect(bytes.toString('utf8')).not.toContain('espresso-notify');
    }
  });

  it.each([
    ['Eleventy', { '@11ty/eleventy': '^3.0.0' }],
    ['Docusaurus', { '@docusaurus/core': '^3.0.0' }],
    ['Qwik City', { '@builder.io/qwik-city': '^1.0.0' }],
  ])('%s: the package, the worker in the folder read, the snippet, exit 2', async (label, dependencies) => {
    const files = { [`${ROOT}/package.json`]: JSON.stringify({ name: 'site', dependencies }), [`${ROOT}/static/robots.txt`]: 'x\n' };
    const web = detectOf(files);
    expect(web).toMatchObject({ framework: 'other', label });
    expect(strategyOf(web)).toBe('snippet');
    const done = await flow(files);
    expect(done.files).toEqual([`static/${WORKER}`]);
    expect(done.code).toBe(2);
    expect(done.out).toMatch(/manual step\(s\) left/);
    expect(done.out).toContain(`does not edit the code of ${label}`);
  });
});
