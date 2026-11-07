// feature: platform.installer
// SWF-01, SWF-11.2: the Vite fixtures of every UI library are real output of the pinned create-vite, and the entry of each is registered.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { WEB_FIXTURES, webFixture, type WebTemplate } from '../helpers/web';

type Lock = { fixtures: { name: string; version: string; command: string | null; facts?: { entry: string | null; publicDir: string; defaultPort: number; ui: string | null } }[] };
const lock = (): Lock => JSON.parse(readFileSync(path.join(WEB_FIXTURES, 'lock.json'), 'utf8'));

const VITE: [WebTemplate, string, string][] = [
  ['vite-react-ts', 'react', 'src/main.tsx'],
  ['vite-preact-ts', 'preact', 'src/main.tsx'],
  ['vite-vue-ts', 'vue', 'src/main.ts'],
  ['vite-svelte-ts', 'svelte', 'src/main.ts'],
  ['vite-solid-ts', 'solid', 'src/index.tsx'],
];

describe('the Vite fixtures (SWF-01, SWF-11.2)', () => {
  it.each(VITE)('%s has the index.html with the module script, its entry, package.json and vite.config', (template, _ui, entry) => {
    const files = webFixture(template);
    const script = /<script\b[^>]*type="module"[^>]*src="([^"]+)"/.exec(files['index.html'])?.[1];
    expect(script).toBe(`/${entry}`);
    expect(Object.keys(files)).toEqual(expect.arrayContaining([entry, 'package.json', 'vite.config.ts']));
    expect(files['package.json']).toContain('"vite"');
  });

  it.each(VITE)('%s registers its entry, public folder, default port and UI library in the lock', (template, ui, entry) => {
    const found = lock().fixtures.find((f) => f.name === template);
    expect(found?.facts).toEqual({ entry, publicDir: 'public', defaultPort: 5173, ui });
    expect(found?.command).toMatch(/^npm create vite@9\.3\.4 app -- --template /);
  });

  it('the UI library of each fixture is a dependency of its package.json', () => {
    const dependency: Record<string, string> = { react: 'react', preact: 'preact', vue: 'vue', svelte: 'svelte', solid: 'solid-js' };
    for (const [template, ui] of VITE) {
      const pkg = JSON.parse(webFixture(template)['package.json']) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
      expect({ ...pkg.dependencies, ...pkg.devDependencies }).toHaveProperty([dependency[ui]]);
    }
  });

  it('holds only text and nothing from node_modules', () => {
    for (const [template] of VITE) {
      for (const [file, text] of Object.entries(webFixture(template))) {
        expect(text.includes('\0')).toBe(false);
        expect(file.split('/')).not.toContain('node_modules');
      }
    }
  });
});
