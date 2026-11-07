// feature: platform.installer
// SWF-01: Vite with an interface library, Vue CLI and SolidStart, in the order that settles overlaps.
import path from 'path';
import { detectedMessage, detectWeb, exhaustive, frameworkOf, hasWebFramework, uiOf } from '../../src/web/detect';
import { memfs } from '../helpers/memfs';
import { webApp, webFixture, type WebFrameworkTemplate, type WebTemplate } from '../helpers/web';

const ROOT = '/work/app';
const fromFixture = (template: WebTemplate | WebFrameworkTemplate, explicit = false) => {
  const io = { fs: memfs(webApp(template, ROOT)), path: path.posix };
  return detectWeb(io, ROOT, JSON.parse(webFixture(template)['package.json']), explicit);
};
const fromDeps = (deps: Record<string, string>) => {
  const io = { fs: memfs({ [`${ROOT}/package.json`]: JSON.stringify({ dependencies: deps }) }), path: path.posix };
  return detectWeb(io, ROOT, { dependencies: deps }, false);
};

describe('Vite with an interface library (SWF-01.1)', () => {
  it.each([
    ['vite-react-ts', 'react', 'Vite'],
    ['vite-preact-ts', 'preact', 'Vite + Preact'],
    ['vite-vue-ts', 'vue', 'Vite + Vue'],
    ['vite-svelte-ts', 'svelte', 'Vite + Svelte'],
    ['vite-solid-ts', 'solid', 'Vite + Solid'],
  ] as const)('%s: the variant is %s and the wizard says (%s)', (template, ui, label) => {
    const web = fromFixture(template);
    expect(web).toMatchObject({ framework: 'vite', ui, label });
    expect(detectedMessage(web!)).toBe(`Detected a web app (${label}).`);
  });

  it('the vanilla template has no interface library', () => {
    expect(fromFixture('vite-vanilla')).toMatchObject({ framework: 'vite', ui: null, label: 'Vite' });
  });

  it('vue and react together, or none, give plain Vite', () => {
    expect(fromDeps({ vite: '6.0.0', vue: '3.5.0', react: '19.0.0' })).toMatchObject({ framework: 'vite', ui: null, label: 'Vite' });
    expect(fromDeps({ vite: '6.0.0' })).toMatchObject({ framework: 'vite', ui: null });
    expect(uiOf({ svelte: '5.0.0', 'solid-js': '1.9.0' })).toBeNull();
  });

  it('a plugin of an interface library is not a signal by itself', () => {
    expect(fromDeps({ vite: '6.0.0', '@vitejs/plugin-vue': '5.0.0' })).toMatchObject({ framework: 'vite', ui: null });
  });
});

describe('the order of precedence (SWF-01.2)', () => {
  it.each([
    ['SvelteKit before Vite + Svelte', { vite: '6.0.0', svelte: '5.0.0', '@sveltejs/kit': '2.0.0' }, 'sveltekit'],
    ['Nuxt before Vite + Vue', { vite: '6.0.0', vue: '3.5.0', nuxt: '4.0.0' }, 'nuxt'],
    ['SolidStart before the other frameworks', { vite: '6.0.0', 'solid-js': '1.9.0', '@solidjs/start': '1.0.0' }, 'solidstart'],
    ['Astro before Vite', { vite: '6.0.0', react: '19.0.0', astro: '5.0.0' }, 'astro'],
    ['Remix before Vite', { vite: '6.0.0', react: '19.0.0', '@remix-run/react': '2.0.0' }, 'remix'],
    ['React Router before Vite', { vite: '6.0.0', react: '19.0.0', '@react-router/dev': '7.0.0' }, 'react-router'],
    ['Vue CLI before Vue alone', { vue: '3.5.0', '@vue/cli-service': '5.0.0' }, 'vue-cli'],
    ['Angular before the rest', { '@angular/core': '20.0.0', vite: '6.0.0' }, 'angular'],
  ] as const)('%s', (_name, deps, framework) => {
    expect(frameworkOf(deps)).toBe(framework);
  });
});

describe('Vue CLI and SolidStart (SWF-01.3)', () => {
  it('Vue CLI: framework, label, message and the entry of the app', () => {
    const web = fromFixture('vue-cli');
    expect(web).toMatchObject({ framework: 'vue-cli', label: 'Vue CLI', ui: null, publicDir: 'public', entry: 'src/main.js' });
    expect(detectedMessage(web!)).toBe('Detected a web app (Vue CLI).');
  });

  it('SolidStart: framework, label, message and entry-client', () => {
    const web = fromFixture('solidstart');
    expect(web).toMatchObject({ framework: 'solidstart', label: 'SolidStart', publicDir: 'public', entry: 'src/entry-client.tsx' });
    expect(detectedMessage(web!)).toBe('Detected a web app (SolidStart).');
  });

  it('both are found without -i web, and a SolidStart without an entry-client has no entry', () => {
    expect(hasWebFramework({ '@vue/cli-service': '5.0.0' })).toBe(true);
    expect(hasWebFramework({ '@solidjs/start': '1.0.0' })).toBe(true);
    expect(fromDeps({ '@solidjs/start': '1.0.0' })).toMatchObject({ framework: 'solidstart', entry: null });
  });
});

describe('the switches over the frameworks are exhaustive (SWF-01)', () => {
  it('a value outside the union throws with its name instead of falling through', () => {
    expect(() => exhaustive('future' as never)).toThrow('unhandled case: future');
  });
});
