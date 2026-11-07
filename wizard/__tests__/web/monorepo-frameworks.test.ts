// feature: platform.installer
// SWF-01.1, SWF-12: the monorepo apps of the new web frameworks are listed, chosen and refused like the others.
import path from 'path';
import { parseArgs } from '../../src/args';
import { detectProject, type DetectIo } from '../../src/detect';
import { appCandidates } from '../../src/detect/monorepo';
import { isWebApp } from '../../src/web/detect';
import { memfs } from '../helpers/memfs';

const pkg = (deps: Record<string, string>): string => JSON.stringify({ name: 'app', dependencies: deps });
const MONO = { '/mono/package.json': JSON.stringify({ name: 'mono', workspaces: ['apps/*', 'packages/*'] }) };

function harness(files: Record<string, string>, opts: { tty?: boolean; answers?: string[] } = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const answers = [...(opts.answers ?? [])];
  const io: DetectIo = {
    fs: memfs({ ...MONO, ...files }),
    path: path.posix,
    cwd: '/mono',
    isTTY: opts.tty ?? false,
    env: {},
    out: (t) => void out.push(t),
    err: (t) => void err.push(t),
    ask: async () => answers.shift() ?? '',
  };
  return { io, out, err };
}
const go = (h: ReturnType<typeof harness>, argv: string[] = []) => detectProject(h.io, parseArgs(argv));

const SVELTE = { '/mono/apps/svelte/package.json': pkg({ vite: '6.0.0', svelte: '5.0.0' }), '/mono/apps/svelte/index.html': '<html></html>', '/mono/apps/svelte/src/main.ts': '' };
const VUE = { '/mono/apps/vue/package.json': pkg({ vite: '6.0.0', vue: '3.5.0' }), '/mono/apps/vue/index.html': '<html></html>', '/mono/apps/vue/src/main.ts': '' };

describe('the candidates (SWF-01.1)', () => {
  it('a Svelte app and a Vue app, both on Vite, are listed together and either can be picked', async () => {
    const h = harness({ ...SVELTE, ...VUE }, { tty: true, answers: ['2'] });
    const found = await go(h);
    expect(h.out.join('')).toContain('1) apps/svelte');
    expect(h.out.join('')).toContain('2) apps/vue');
    expect(found.ok && found.detection.root).toBe('/mono/apps/vue');
    expect(found.ok && found.detection.web).toMatchObject({ framework: 'vite', ui: 'vue', label: 'Vite + Vue' });
  });

  it('a single candidate is used and said', async () => {
    const h = harness(SVELTE);
    const found = await go(h);
    expect(h.out.join('')).toContain('Using the only app in it: apps/svelte');
    expect(found.ok && found.detection.web).toMatchObject({ framework: 'vite', ui: 'svelte' });
  });

  it('without a terminal and with more than one the wizard exits 1 asking for --app and names them', async () => {
    const h = harness({ ...SVELTE, ...VUE });
    expect(await go(h)).toEqual({ ok: false, code: 1 });
    expect(h.err.join('')).toContain('--app <folder>');
    expect(h.err.join('')).toContain('apps/svelte');
    expect(h.err.join('')).toContain('apps/vue');
  });

  it('--app picks one of them', async () => {
    const found = await go(harness({ ...SVELTE, ...VUE }), ['--app', 'apps/svelte']);
    expect(found.ok && found.detection.web).toMatchObject({ ui: 'svelte' });
  });

  it('lists Vue CLI, SolidStart, React Router, Remix, Astro and Angular, and not a library on the same frameworks', () => {
    const files = {
      '/mono/apps/cli/package.json': pkg({ '@vue/cli-service': '5.0.0', vue: '3.5.0' }),
      '/mono/apps/cli/vue.config.js': 'module.exports = {};',
      '/mono/apps/solid/package.json': pkg({ '@solidjs/start': '^1.0.0' }),
      '/mono/apps/solid/src/entry-client.tsx': '',
      '/mono/apps/router/package.json': pkg({ '@react-router/dev': '7.0.0' }),
      '/mono/apps/router/react-router.config.ts': '',
      '/mono/apps/remix/package.json': pkg({ '@remix-run/react': '2.0.0' }),
      '/mono/apps/remix/app/root.tsx': '',
      '/mono/apps/astro/package.json': pkg({ astro: '5.0.0' }),
      '/mono/apps/astro/astro.config.mjs': '',
      '/mono/apps/ng/package.json': pkg({ '@angular/core': '20.0.0' }),
      '/mono/apps/ng/angular.json': '{}',
      '/mono/packages/lib-vue/package.json': pkg({ vite: '6.0.0', vue: '3.5.0' }),
      '/mono/packages/lib-vue/src/index.ts': '',
      '/mono/packages/lib-solid/package.json': pkg({ '@solidjs/start': '^1.0.0' }),
    };
    const io = { fs: memfs({ ...MONO, ...files }), path: path.posix };
    expect(appCandidates(io, '/mono').map((c) => c.rel)).toEqual(['apps/astro', 'apps/cli', 'apps/ng', 'apps/remix', 'apps/router', 'apps/solid']);
  });
});

describe('what makes each new framework an app and not a library', () => {
  const check = (deps: Record<string, string>, extra: Record<string, string>): boolean => {
    const files = Object.fromEntries(Object.entries({ 'package.json': pkg(deps), ...extra }).map(([k, v]) => [`/a/${k}`, v]));
    return isWebApp({ fs: memfs(files), path: path.posix }, '/a', JSON.parse(pkg(deps)));
  };

  it.each([
    ['vue-cli with a config', { '@vue/cli-service': '5.0.0' }, { 'vue.config.js': '' }, true],
    ['vue-cli with a src/main', { '@vue/cli-service': '5.0.0' }, { 'src/main.js': '' }, true],
    ['vue-cli with nothing', { '@vue/cli-service': '5.0.0' }, {}, false],
    ['solidstart with its entry', { '@solidjs/start': '1.0.0' }, { 'src/entry-client.tsx': '' }, true],
    ['solidstart with an app.config', { '@solidjs/start': '1.0.0' }, { 'app.config.ts': '' }, true],
    ['solidstart with a vite.config', { '@solidjs/start': '2.0.0' }, { 'vite.config.ts': '' }, true],
    ['solidstart with nothing', { '@solidjs/start': '1.0.0' }, {}, false],
    ['react-router with its config', { '@react-router/dev': '7.0.0' }, { 'react-router.config.ts': '' }, true],
    ['vite + svelte with index.html', { vite: '6.0.0', svelte: '5.0.0' }, { 'index.html': '' }, true],
    ['vite + solid with a config', { vite: '6.0.0', 'solid-js': '1.9.0' }, { 'vite.config.ts': '' }, true],
    ['vite + preact library', { vite: '6.0.0', preact: '10.0.0' }, { 'src/index.ts': '' }, false],
  ])('%s', (_name, deps, files, expected) => {
    expect(check(deps, files)).toBe(expected);
  });
});
