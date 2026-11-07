// feature: platform.installer
// SWW-01.5: the apps of a monorepo, web and mobile together.
import path from 'path';
import { parseArgs } from '../../src/args';
import { detectProject, type DetectIo } from '../../src/detect';
import { appCandidates } from '../../src/detect/monorepo';
import { isWebApp } from '../../src/web/detect';
import { memfs } from '../helpers/memfs';

const pkg = (deps: Record<string, string>): string => JSON.stringify({ name: 'app', dependencies: deps });
const ROOT = {
  '/mono/package.json': JSON.stringify({ name: 'mono', workspaces: ['apps/*', 'packages/*'] }),
  '/mono/apps/mobile/package.json': pkg({ expo: '~53.0.0' }),
  '/mono/apps/site/package.json': pkg({ next: '15.0.0' }),
  '/mono/apps/site/app/layout.tsx': 'export default function L() {}\n',
  '/mono/packages/ui/package.json': pkg({ vite: '6.0.0' }),
};

function harness(files: Record<string, string>, opts: { tty?: boolean; answers?: string[] } = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const questions: string[] = [];
  const answers = [...(opts.answers ?? [])];
  const io: DetectIo = {
    fs: memfs(files),
    path: path.posix,
    cwd: '/mono',
    isTTY: opts.tty ?? false,
    env: {},
    out: (t) => void out.push(t),
    err: (t) => void err.push(t),
    ask: async (q) => {
      questions.push(q);
      return answers.shift() ?? '';
    },
  };
  return { io, out, err, questions };
}
const go = (h: ReturnType<typeof harness>, argv: string[] = [], forced?: { kind: 'web' | 'expo' | 'bare'; label: string }) => detectProject(h.io, parseArgs(argv), forced);

describe('the candidates of a monorepo (SWW-01.5)', () => {
  it('lists the Next.js app and the Expo app together, and not a package that only depends on Vite', async () => {
    const h = harness(ROOT, { tty: true, answers: ['2'] });
    const found = await go(h);
    expect(h.out.join('')).toContain('1) apps/mobile');
    expect(h.out.join('')).toContain('2) apps/site');
    expect(h.out.join('')).not.toContain('packages/ui');
    expect(found.ok && found.detection.root).toBe('/mono/apps/site');
    expect(found.ok && found.detection.kind).toBe('web');
  });

  it('picking the mobile app of the same list keeps the mobile flow', async () => {
    const found = await go(harness(ROOT, { tty: true, answers: ['1'] }));
    expect(found.ok && found.detection.kind).toBe('expo');
  });

  it('without a terminal and with more than one candidate it exits 1 asking for --app and names both', async () => {
    const h = harness(ROOT);
    expect(await go(h)).toEqual({ ok: false, code: 1 });
    expect(h.err.join('')).toContain('--app <folder>');
    expect(h.err.join('')).toContain('apps/mobile');
    expect(h.err.join('')).toContain('apps/site');
  });

  it('a single candidate is used and said', async () => {
    const files = { ...ROOT } as Record<string, string>;
    delete files['/mono/apps/mobile/package.json'];
    const h = harness(files);
    const found = await go(h);
    expect(h.out.join('')).toContain('Using the only app in it: apps/site');
    expect(found.ok && found.detection.root).toBe('/mono/apps/site');
    expect(found.ok && found.detection.kind).toBe('web');
  });

  it('--app takes a web app as it takes a mobile one', async () => {
    const found = await go(harness(ROOT), ['--app', 'apps/site']);
    expect(found.ok && found.detection.kind).toBe('web');
  });

  it('-i web lists the web apps only, and -i expo the mobile ones only', async () => {
    const files = { ...ROOT, '/mono/apps/other/package.json': pkg({ vite: '6.0.0' }), '/mono/apps/other/index.html': '<html></html>' } as Record<string, string>;
    const web = harness(files);
    expect(await go(web, [], { kind: 'web', label: '-i web' })).toEqual({ ok: false, code: 1 });
    expect(web.err.join('')).toContain('apps/site');
    expect(web.err.join('')).toContain('apps/other');
    expect(web.err.join('')).not.toContain('apps/mobile');
    const mobileOnly = await go(harness(files), [], { kind: 'expo', label: '-i expo' });
    expect(mobileOnly.ok && mobileOnly.detection.root).toBe('/mono/apps/mobile');
  });

  it('a package with expo and a web framework is a mobile candidate once', () => {
    const files = { '/mono/package.json': ROOT['/mono/package.json'], '/mono/apps/both/package.json': pkg({ expo: '~53.0.0', next: '15.0.0' }), '/mono/apps/both/app/layout.tsx': '' };
    const io = { fs: memfs(files), path: path.posix };
    expect(appCandidates(io, '/mono').map((c) => [c.rel, c.kind])).toEqual([['apps/both', 'mobile']]);
  });
});

describe('what makes a package a web app and not a library', () => {
  const io = (files: Record<string, string>) => ({ fs: memfs(files), path: path.posix });
  const check = (deps: Record<string, string>, extra: Record<string, string>): boolean => {
    const files = Object.fromEntries(Object.entries({ 'package.json': pkg(deps), ...extra }).map(([k, v]) => [`/a/${k}`, v]));
    return isWebApp(io(files), '/a', JSON.parse(pkg(deps)));
  };

  it.each([
    ['next', { next: '15.0.0' }, { 'app/layout.tsx': '' }, true],
    ['next in src', { next: '15.0.0' }, { 'src/pages/_app.tsx': '' }, true],
    ['next with only a config', { next: '15.0.0' }, { 'next.config.js': 'module.exports = {};' }, true],
    ['next with nothing', { next: '15.0.0' }, {}, false],
    ['vite with index.html', { vite: '6.0.0' }, { 'index.html': '' }, true],
    ['vite with a config', { vite: '6.0.0' }, { 'vite.config.ts': '' }, true],
    ['vite library', { vite: '6.0.0' }, { 'src/index.ts': '' }, false],
    ['cra', { 'react-scripts': '5.0.1' }, { 'src/index.js': '' }, true],
    ['nuxt', { nuxt: '3.0.0' }, { 'nuxt.config.ts': '' }, true],
    ['sveltekit', { '@sveltejs/kit': '2.0.0' }, { 'src/routes/+page.svelte': '' }, true],
    ['angular', { '@angular/core': '18.0.0' }, { 'angular.json': '{}' }, true],
    ['remix', { '@remix-run/react': '2.0.0' }, { 'app/root.tsx': '' }, true],
    ['astro', { astro: '5.0.0' }, { 'astro.config.mjs': '' }, true],
    ['a package with no framework', { react: '19.0.0' }, { 'index.html': '' }, false],
  ])('%s', (_name, deps, files, expected) => {
    expect(check(deps, files)).toBe(expected);
  });
});
