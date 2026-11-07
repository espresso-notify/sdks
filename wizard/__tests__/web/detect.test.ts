// feature: platform.installer
// SWW-01: the framework, the public folder, the entry, the port and the base of a web app, read from the files only.
import path from 'path';
import { parseArgs } from '../../src/args';
import { detectProject, type DetectIo } from '../../src/detect';
import { detectedMessage, detectWeb, hasWebFramework, webLanguage } from '../../src/web/detect';
import { run } from '../../src/run';
import { rig } from '../helpers/io';
import { memfs } from '../helpers/memfs';

const ROOT = '/work/app';
const pkg = (deps: Record<string, string>, extra: Record<string, unknown> = {}): string => JSON.stringify({ name: 'app', dependencies: deps, ...extra });
const app = (files: Record<string, string>): Record<string, string> => Object.fromEntries(Object.entries(files).map(([name, text]) => [`${ROOT}/${name}`, text]));
const detect = (files: Record<string, string>, explicit = false) => {
  const io = { fs: memfs(app(files)), path: path.posix };
  const text = files['package.json'];
  return detectWeb(io, ROOT, text ? JSON.parse(text) : null, explicit);
};

const viteHtml = '<!doctype html><html><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>\n';

describe('the framework and its pieces (SWW-01.1, .3, .4, .6)', () => {
  it('Vite: entry from the module script of index.html, public folder, default port 5173, no base', () => {
    const web = detect({ 'package.json': pkg({ react: '19.0.0' }, { devDependencies: { vite: '^6.0.0' } }), 'index.html': viteHtml, 'src/main.tsx': 'import "./x";\n', 'tsconfig.json': '{}' });
    expect(web).toMatchObject({ framework: 'vite', label: 'Vite', publicDir: 'public', entry: 'src/main.tsx', devPort: 5173, base: null, hasBundler: true, hasPackageJson: true, version: 6 });
    expect(web?.publicManual).toBeUndefined();
  });

  it('Vite: a src that points elsewhere in index.html is the entry; without the script it falls back to src/main', () => {
    const odd = detect({ 'package.json': pkg({}, { devDependencies: { vite: '6.0.0' } }), 'index.html': '<script src="./app/boot.ts" type="module"></script>', 'app/boot.ts': 'export {};\n' });
    expect(odd?.entry).toBe('app/boot.ts');
    const none = detect({ 'package.json': pkg({}, { devDependencies: { vite: '6.0.0' } }), 'src/main.js': 'export {};\n' });
    expect(none?.entry).toBe('src/main.js');
  });

  it('Vite: a literal publicDir, base and server.port are used (from defineConfig, from a function and from a constant)', () => {
    const base = { 'package.json': pkg({}, { devDependencies: { vite: '6.0.0' } }), 'index.html': viteHtml, 'src/main.tsx': '' };
    const direct = detect({ ...base, 'vite.config.ts': "import { defineConfig } from 'vite';\nexport default defineConfig({ base: '/docs/', publicDir: 'assets', server: { port: 3001 } });\n" });
    expect(direct).toMatchObject({ publicDir: 'assets', base: '/docs/', devPort: 3001 });
    const fn = detect({ ...base, 'vite.config.js': "export default defineConfig(({ mode }) => { return { publicDir: './static/', server: { port: 4100 } }; });\n" });
    expect(fn).toMatchObject({ publicDir: 'static', devPort: 4100 });
    const constant = detect({ ...base, 'vite.config.mjs': "const config = { base: '/', publicDir: `web-public` };\nexport default config;\n" });
    expect(constant).toMatchObject({ publicDir: 'web-public', base: null });
  });

  it('Vite: a publicDir that is not a literal, or is false, makes the worker a manual step with the exact path', () => {
    const base = { 'package.json': pkg({}, { devDependencies: { vite: '6.0.0' } }), 'index.html': viteHtml, 'src/main.tsx': '' };
    const dynamic = detect({ ...base, 'vite.config.ts': 'export default { publicDir: process.env.PUBLIC_FOLDER };\n' });
    expect(dynamic?.publicDir).toBeNull();
    expect(dynamic?.publicManual?.path).toBe('public/push/espressonotify/espresso-notify-sw.js');
    const off = detect({ ...base, 'vite.config.ts': 'export default { publicDir: false };\n' });
    expect(off?.publicDir).toBeNull();
    expect(off?.publicManual?.why).toContain('turns the public folder off');
  });

  it('Vite: a configuration the parser cannot read is read as text for the same keys', () => {
    const web = detect({ 'package.json': pkg({}, { devDependencies: { vite: '6.0.0' } }), 'index.html': viteHtml, 'src/main.tsx': '', 'vite.config.ts': "export default {{{ publicDir: 'from-text', server: { port: 4321 } \n" });
    expect(web).toMatchObject({ publicDir: 'from-text', devPort: 4321 });
  });

  it('the port of the dev script wins over the configuration and the default', () => {
    const web = detect({ 'package.json': pkg({}, { devDependencies: { vite: '6.0.0' }, scripts: { dev: 'vite --port 4000' } }), 'index.html': viteHtml, 'src/main.tsx': '', 'vite.config.ts': 'export default { server: { port: 3001 } };\n' });
    expect(web?.devPort).toBe(4000);
    expect(detect({ 'package.json': pkg({ next: '15.0.0' }, { scripts: { dev: 'next dev -p 4010' } }), 'app/layout.tsx': '' })?.devPort).toBe(4010);
    expect(detect({ 'package.json': pkg({ next: '15.0.0' }, { scripts: { dev: 'next dev --port=4011' } }), 'app/layout.tsx': '' })?.devPort).toBe(4011);
  });

  it('Next.js App Router: the layout is the entry, public folder, port 3000', () => {
    const web = detect({ 'package.json': pkg({ next: '15.0.0' }), 'src/app/layout.tsx': 'export default function L() {}\n' });
    expect(web).toMatchObject({ framework: 'next', router: 'app', entry: 'src/app/layout.tsx', publicDir: 'public', devPort: 3000, version: 15 });
    expect(web?.notes).toEqual([]);
  });

  it('Next.js Pages Router: pages/_app is the entry', () => {
    const web = detect({ 'package.json': pkg({ next: '14.2.0' }), 'pages/_app.jsx': 'export default function A() {}\n' });
    expect(web).toMatchObject({ framework: 'next', router: 'pages', entry: 'pages/_app.jsx' });
  });

  it('Next.js with both routers chooses the App Router and says it ignored the Pages Router', () => {
    const web = detect({ 'package.json': pkg({ next: '15.0.0' }), 'app/layout.tsx': '', 'pages/_app.tsx': '' });
    expect(web).toMatchObject({ router: 'app', entry: 'app/layout.tsx' });
    expect(web?.notes).toEqual(['Next.js uses the App Router (app/layout.tsx); the wizard ignored the Pages Router (pages/_app.tsx).']);
  });

  it('Next.js: basePath is the base, distDir is only recorded and never moves the worker', () => {
    const files = { 'package.json': pkg({ next: '15.0.0' }), 'app/layout.tsx': '' };
    const literal = detect({ ...files, 'next.config.mjs': "export default { basePath: '/docs', distDir: 'build' };\n" });
    expect(literal).toMatchObject({ base: '/docs', buildDir: 'build', publicDir: 'public' });
    const cjs = detect({ ...files, 'next.config.js': "const withX = (c) => c;\nmodule.exports = withX({ basePath: '/site', distDir: process.env.DIST });\n" });
    expect(cjs).toMatchObject({ base: '/site', buildDir: null, publicDir: 'public' });
  });

  it('Create React App: src/index is the entry', () => {
    const web = detect({ 'package.json': pkg({ 'react-scripts': '5.0.1' }), 'public/index.html': '', 'src/index.js': '' });
    expect(web).toMatchObject({ framework: 'cra', entry: 'src/index.js', publicDir: 'public', devPort: 3000 });
  });

  it('Nuxt: public in 3, static in 2, base from app.baseURL, no entry (the plugin is created)', () => {
    expect(detect({ 'package.json': pkg({ nuxt: '^3.13.0' }), 'nuxt.config.ts': "export default defineNuxtConfig({ app: { baseURL: '/nuxt/' } });\n" })).toMatchObject({ framework: 'nuxt', publicDir: 'public', base: '/nuxt/', entry: null, devPort: 3000 });
    expect(detect({ 'package.json': pkg({ nuxt: '2.18.1' }) })).toMatchObject({ publicDir: 'static' });
  });

  it('SvelteKit: static folder, hooks.client is the entry when it exists, paths.base is the base, 5173', () => {
    const web = detect({ 'package.json': pkg({}, { devDependencies: { '@sveltejs/kit': '^2.0.0', vite: '^6.0.0' } }), 'svelte.config.js': "export default { kit: { paths: { base: '/app' } } };\n", 'src/hooks.client.ts': 'export {};\n' });
    expect(web).toMatchObject({ framework: 'sveltekit', publicDir: 'static', entry: 'src/hooks.client.ts', base: '/app', devPort: 5173 });
    expect(detect({ 'package.json': pkg({ '@sveltejs/kit': '2.0.0' }) })?.entry).toBeNull();
  });

  it('SvelteKit: kit.files.assets with a literal moves the folder', () => {
    expect(detect({ 'package.json': pkg({ '@sveltejs/kit': '2.0.0' }), 'svelte.config.js': "export default { kit: { files: { assets: 'web' } } };\n" })?.publicDir).toBe('web');
  });

  it('Angular 18: the folder of angular.json that is served at the root, src/main.ts, port 4200, baseHref', () => {
    const angularJson = JSON.stringify({ projects: { app: { architect: { build: { options: { baseHref: '/ng/', assets: [{ glob: '**/*', input: 'public' }] } } } } } });
    const web = detect({ 'package.json': pkg({ '@angular/core': '^18.2.0' }), 'angular.json': angularJson, 'src/main.ts': '' });
    expect(web).toMatchObject({ framework: 'angular', publicDir: 'public', entry: 'src/main.ts', devPort: 4200, base: '/ng/', version: 18 });
  });

  it('Angular 17 with assets that are folders (served under /assets) cannot name the root folder: manual with the exact path', () => {
    const angularJson = JSON.stringify({ projects: { app: { architect: { build: { options: { assets: ['src/favicon.ico', 'src/assets'] } } } } } });
    const web = detect({ 'package.json': pkg({ '@angular/core': '^17.3.0' }), 'angular.json': angularJson, 'src/main.ts': '', 'src/index.html': '<base href="/x/">' });
    expect(web?.publicDir).toBeNull();
    expect(web?.publicManual?.path).toBe('public/push/espressonotify/espresso-notify-sw.js');
    expect(web?.base).toBe('/x/');
  });

  it('Remix, React Router and Astro have no edit strategy but still know the public folder', () => {
    expect(detect({ 'package.json': pkg({ '@remix-run/react': '2.0.0', vite: '5.0.0' }), 'app/entry.client.tsx': '' })).toMatchObject({ framework: 'remix', publicDir: 'public', entry: 'app/entry.client.tsx' });
    expect(detect({ 'package.json': pkg({ '@react-router/dev': '7.0.0', react: '19' }) })).toMatchObject({ framework: 'react-router', publicDir: 'public', entry: null });
    expect(detect({ 'package.json': pkg({ astro: '5.0.0' }), 'astro.config.mjs': "export default { publicDir: './files' };\n" })).toMatchObject({ framework: 'astro', publicDir: 'files', devPort: 4321 });
  });
});

describe('floors (SWW-01.7)', () => {
  it('Next.js 12 without pages/_app and Angular 16 carry the refusal; Next.js 12 with pages/_app is fine', () => {
    expect(detect({ 'package.json': pkg({ next: '12.3.4' }), 'pages/index.js': '' })?.floorProblem).toBe('Next.js 12 is too old. The wizard needs Next.js 13 or newer, or an app with pages/_app.');
    expect(detect({ 'package.json': pkg({ next: '12.3.4' }), 'pages/_app.js': '' })?.floorProblem).toBeUndefined();
    expect(detect({ 'package.json': pkg({ '@angular/core': '16.2.0' }) })?.floorProblem).toBe('Angular 16 is too old. The wizard needs Angular 17 or newer.');
  });

  it('the installed version wins over the range', () => {
    const io = { fs: memfs(app({ 'package.json': pkg({ next: '^12.0.0' }), 'pages/index.js': '', 'node_modules/next/package.json': JSON.stringify({ version: '14.1.0' }) })), path: path.posix };
    expect(detectWeb(io, ROOT, JSON.parse(pkg({ next: '^12.0.0' })))?.floorProblem).toBeUndefined();
  });
});

describe('a page without a bundler, and the frameworks with no strategy (SWW-01.9, .10)', () => {
  it('index.html with no package.json is a plain page only with -i web; the folder of the page is the public folder', () => {
    expect(detect({ 'index.html': '<html></html>' }, false)).toBeNull();
    const web = detect({ 'index.html': '<html></html>' }, true);
    expect(web).toMatchObject({ framework: 'plain', hasPackageJson: false, hasBundler: false, publicDir: '.', entry: null });
    expect(detect({ 'public/index.html': '<html></html>' }, true)?.publicDir).toBe('public');
  });

  it('a package.json with no bundler and an index.html is a plain page: the package is not installed', () => {
    const web = detect({ 'package.json': pkg({ lodash: '4.0.0' }), 'www/index.html': '' }, true);
    expect(web).toMatchObject({ framework: 'plain', hasPackageJson: true, hasBundler: false, publicDir: 'www' });
  });

  it('Gatsby and other bundlers get the partial plan only with -i web', () => {
    const files = { 'package.json': pkg({ gatsby: '5.0.0' }), 'static/robots.txt': '' };
    expect(detect(files, false)).toBeNull();
    expect(detect(files, true)).toMatchObject({ framework: 'other', hasBundler: true, publicDir: 'static', entry: null });
    expect(detect({ 'package.json': pkg({ webpack: '5.0.0' }), 'index.html': '' }, true)).toMatchObject({ framework: 'other' });
  });

  it('nothing web at all is null, also with -i web', () => {
    expect(detect({ 'package.json': pkg({ react: '19.0.0' }) }, true)).toBeNull();
    expect(hasWebFramework({ gatsby: '5' })).toBe(false);
    expect(hasWebFramework({ vite: '6' })).toBe(true);
  });
});

describe('the language and the messages', () => {
  it('TypeScript with a tsconfig.json and an entry that is not plain JavaScript', () => {
    const io = { fs: memfs(app({ 'tsconfig.json': '{}' })), path: path.posix };
    expect(webLanguage(io, ROOT, { framework: 'vite', entry: 'src/main.tsx' })).toBe('ts');
    expect(webLanguage(io, ROOT, { framework: 'vite', entry: 'src/main.jsx' })).toBe('js');
    expect(webLanguage(io, ROOT, { framework: 'nuxt', entry: null })).toBe('ts');
    const noConfig = { fs: memfs(app({})), path: path.posix };
    expect(webLanguage(noConfig, ROOT, { framework: 'vite', entry: 'src/main.ts' })).toBe('js');
    expect(webLanguage(noConfig, ROOT, { framework: 'angular', entry: null })).toBe('ts');
  });

  it('says what it detected', () => {
    expect(detectedMessage({ framework: 'next', label: 'Next.js' })).toBe('Detected a web app (Next.js).');
    expect(detectedMessage({ framework: 'plain', label: 'a page without a bundler' })).toBe('Detected a web page without a bundler.');
  });

  it('an app that already imports the package by hand in its entry is marked (SWW-01.8)', () => {
    const web = detect({ 'package.json': pkg({}, { devDependencies: { vite: '6.0.0' } }), 'index.html': viteHtml, 'src/main.tsx': "import { WebPushClient } from '@espresso-notify/web';\n" });
    expect(web?.sdkImported).toBe(true);
    expect(detect({ 'package.json': pkg({}, { devDependencies: { vite: '6.0.0' } }), 'index.html': viteHtml, 'src/main.tsx': 'export {};\n' })?.sdkImported).toBe(false);
  });
});

describe('detectProject with a web app (SWW-01.1, .2, .7; SWW-05.5)', () => {
  function harness(files: Record<string, string>, cwd = ROOT) {
    const out: string[] = [];
    const err: string[] = [];
    const io: DetectIo = { fs: memfs(app(files)), path: path.posix, cwd, isTTY: false, env: {}, out: (t) => void out.push(t), err: (t) => void err.push(t), ask: async () => '' };
    return { io, out, err };
  }
  const go = (h: ReturnType<typeof harness>, argv: string[] = [], forced?: { kind: 'web' | 'expo' | 'bare'; label: string }) => detectProject(h.io, parseArgs(argv), forced);
  const NEXT = { 'package.json': pkg({ next: '15.0.0' }), 'app/layout.tsx': '', 'package-lock.json': '{}', 'tsconfig.json': '{}' };

  it('a web app without -i is web, with its manager and language', async () => {
    const found = await go(harness(NEXT));
    expect(found.ok && found.detection).toMatchObject({ kind: 'web', packageManager: 'npm', language: 'ts', rootComponent: null, web: { framework: 'next', router: 'app' } });
  });

  it('prints the note of a Next.js with both routers', async () => {
    const h = harness({ ...NEXT, 'pages/_app.tsx': '' });
    await go(h);
    expect(h.out.join('')).toContain('the wizard ignored the Pages Router');
  });

  it('expo or react-native in the dependencies keeps the mobile flow without -i web', async () => {
    const found = await go(harness({ 'package.json': pkg({ expo: '~53.0.0', next: '15.0.0' }) }));
    expect(found.ok && found.detection.kind).toBe('expo');
    expect(found.ok && found.detection.web).toBeUndefined();
  });

  it('-i web forces the web flow even with expo in the dependencies', async () => {
    const found = await go(harness({ 'package.json': pkg({ expo: '~53.0.0', 'react-native-web': '0.19.0', vite: '6.0.0' }), 'index.html': viteHtml, 'src/main.tsx': '' }), [], { kind: 'web', label: '-i web' });
    expect(found.ok && found.detection.kind).toBe('web');
  });

  it('-i web with no web app exits 1 saying what it looked for, and a plain folder with index.html is accepted', async () => {
    const h = harness({ 'package.json': pkg({ react: '19.0.0' }) });
    expect(await go(h, [], { kind: 'web', label: '-i web' })).toEqual({ ok: false, code: 1 });
    expect(h.err.join('')).toContain('`-i web` needs a web app, and none was found here. The wizard looked for a package.json that depends on Next.js, Vite');
    const page = await go(harness({ 'index.html': '<html></html>' }), [], { kind: 'web', label: '-i web' });
    expect(page.ok && page.detection).toMatchObject({ kind: 'web', packageManager: 'npm', web: { framework: 'plain', hasPackageJson: false } });
  });

  it('a version below the floor is refused with 1 and says the floor', async () => {
    const h = harness({ 'package.json': pkg({ '@angular/core': '16.2.0' }) });
    expect(await go(h)).toEqual({ ok: false, code: 1 });
    expect(h.err.join('')).toContain('Angular 16 is too old. The wizard needs Angular 17 or newer.');
  });

  it('-i expo in a Next.js app is refused as before, not turned into the web flow', async () => {
    const h = harness(NEXT);
    expect(await go(h, [], { kind: 'expo', label: '-i expo' })).toEqual({ ok: false, code: 1 });
    expect(h.err.join('')).toContain('neither an Expo nor a React Native app');
    expect(await go(harness(NEXT), ['--mode', 'bare'])).toEqual({ ok: false, code: 1 });
  });

  it('a folder with a package.json and no framework still says it is neither, and points to -i web', async () => {
    const h = harness({ 'package.json': pkg({ react: '19.0.0' }) });
    expect(await go(h)).toEqual({ ok: false, code: 1 });
    expect(h.err.join('')).toContain('neither an Expo nor a React Native app');
    expect(h.err.join('')).toContain('use `-i web`');
  });
});

describe('a web app once its integration is registered', () => {
  it('is set up by the web planner and not by the planner of another platform', async () => {
    const r = rig({ files: app({ 'package.json': pkg({ next: '15.0.0' }), 'app/layout.tsx': '' }), git: '' });
    expect(await run(['--dry-run'], r.io, { endpoints: { api: 'https://api.example.test', panel: 'https://panel.example.test' } })).toBe(2);
    expect(r.err.join('')).not.toContain('does not exist yet');
    expect(r.out.join('')).toContain('Detected a web app (Next.js).');
    expect(r.projectWrites()).toEqual([]);
    expect(r.trace).toEqual([]);
  });
});

