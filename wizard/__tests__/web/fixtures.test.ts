// feature: platform.installer
// SWW-09.1, SWW-09.2: the text sources of the web templates, and the mechanical variants of a file of a person.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { detectWeb } from '../../src/web/detect';
import { memfs } from '../helpers/memfs';
import { VARIANT_NAMES, variantOf } from '../helpers/variants';
import { WEB_FIXTURES, WEB_FRAMEWORK_TEMPLATES, WEB_TEMPLATES, webApp, webFixture, type WebTemplate } from '../helpers/web';

const EXPECTED: Record<WebTemplate, { files: string[]; framework: string; entry: string | null; publicDir: string | null }> = {
  'vite-react-ts': { files: ['package.json', 'index.html', 'src/main.tsx', 'vite.config.ts'], framework: 'vite', entry: 'src/main.tsx', publicDir: 'public' },
  'vite-vanilla': { files: ['package.json', 'index.html', 'src/main.js'], framework: 'vite', entry: 'src/main.js', publicDir: 'public' },
  'next-app': { files: ['package.json', 'app/layout.tsx', 'next.config.ts'], framework: 'next', entry: 'app/layout.tsx', publicDir: 'public' },
  'next-pages': { files: ['package.json', 'pages/_app.tsx', 'next.config.ts'], framework: 'next', entry: 'pages/_app.tsx', publicDir: 'public' },
  cra: { files: ['package.json', 'public/index.html', 'src/index.tsx'], framework: 'cra', entry: 'src/index.tsx', publicDir: 'public' },
  nuxt: { files: ['package.json', 'nuxt.config.ts', 'app.vue'], framework: 'nuxt', entry: null, publicDir: 'public' },
  sveltekit: { files: ['package.json', 'svelte.config.js', 'src/app.html'], framework: 'sveltekit', entry: null, publicDir: 'static' },
  angular: { files: ['package.json', 'angular.json', 'src/main.ts', 'src/index.html'], framework: 'angular', entry: 'src/main.ts', publicDir: 'public' },
  remix: { files: ['package.json', 'app/root.tsx', 'app/entry.client.tsx'], framework: 'remix', entry: 'app/entry.client.tsx', publicDir: 'public' },
  astro: { files: ['package.json', 'astro.config.mjs', 'src/pages/index.astro'], framework: 'astro', entry: null, publicDir: 'public' },
  'vite-preact-ts': { files: ['package.json', 'index.html', 'src/main.tsx', 'vite.config.ts'], framework: 'vite', entry: 'src/main.tsx', publicDir: 'public' },
  'vite-vue-ts': { files: ['package.json', 'index.html', 'src/main.ts', 'vite.config.ts'], framework: 'vite', entry: 'src/main.ts', publicDir: 'public' },
  'vite-svelte-ts': { files: ['package.json', 'index.html', 'src/main.ts', 'vite.config.ts', 'svelte.config.js'], framework: 'vite', entry: 'src/main.ts', publicDir: 'public' },
  'vite-solid-ts': { files: ['package.json', 'index.html', 'src/index.tsx', 'vite.config.ts'], framework: 'vite', entry: 'src/index.tsx', publicDir: 'public' },
  plain: { files: ['index.html'], framework: 'plain', entry: null, publicDir: '.' },
};

describe('the web template fixtures (SWW-09.1)', () => {
  it('lock.json matches the folders, the sources are text, and the whole set is under 2 MB with no node_modules', () => {
    const script = path.join(WEB_FIXTURES, 'generate.mjs');
    expect(() => execFileSync('node', [script, '--check'], { stdio: 'pipe' })).not.toThrow();
    const lock = JSON.parse(readFileSync(path.join(WEB_FIXTURES, 'lock.json'), 'utf8')) as { fixtures: { name: string; version: string; bytes: number }[] };
    expect(lock.fixtures.map((f) => f.name).sort()).toEqual([...WEB_TEMPLATES, ...WEB_FRAMEWORK_TEMPLATES].sort());
    expect(lock.fixtures.every((f) => f.version !== '')).toBe(true);
    expect(lock.fixtures.reduce((sum, f) => sum + f.bytes, 0)).toBeLessThan(2 * 1024 * 1024);
  });

  it.each(WEB_TEMPLATES)('%s has the files its framework needs and is read as that framework', (template) => {
    const files = webFixture(template);
    for (const wanted of EXPECTED[template].files) expect(Object.keys(files)).toContain(wanted);
    expect(Object.keys(files).some((name) => name.split('/').includes('node_modules'))).toBe(false);
    const io = { fs: memfs(webApp(template)), path: path.posix };
    const pkg = files['package.json'] ? (JSON.parse(files['package.json']) as Record<string, unknown>) : null;
    const web = detectWeb(io, '/work/app', pkg, true);
    expect(web).toMatchObject({ framework: EXPECTED[template].framework, entry: EXPECTED[template].entry, publicDir: EXPECTED[template].publicDir });
    expect(web?.floorProblem).toBeUndefined();
  });
});

describe('the mechanical variants of a file of a person (SWW-09.1)', () => {
  const entries: [WebTemplate, string][] = [['vite-react-ts', 'src/main.tsx'], ['next-pages', 'pages/_app.tsx'], ['next-app', 'app/layout.tsx'], ['angular', 'src/main.ts']];

  it.each(entries.flatMap(([template, file]) => VARIANT_NAMES.map((variant) => [template, file, variant] as const)))('%s %s as %s keeps its content', (template, file, variant) => {
    const text = webFixture(template)[file];
    const changed = variantOf(text, variant);
    expect(changed).not.toBe(text);
    const normalized = (value: string): string => value.replace(/^﻿/, '').replace(/\r\n/g, '\n').replace(/\t/g, '  ').replace(/\n$/, '');
    expect(normalized(changed)).toBe(normalized(text));
  });
});
