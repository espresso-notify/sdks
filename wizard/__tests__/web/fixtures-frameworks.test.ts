// feature: platform.installer
// SWF-03, SWF-04, SWF-05, SWF-06, SWF-07, SWF-08, SWF-11.2: the fixtures of the other templates are the text the pinned official commands write.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { WEB_FIXTURES, WEB_FRAMEWORK_TEMPLATES, webFixture, type WebFrameworkTemplate } from '../helpers/web';

type Facts = { entry: string | null; publicDir: string; defaultPort?: number; configFile?: string; island?: string };
type Lock = { fixtures: { name: string; version: string; command: string | null; bytes: number; facts?: Facts }[] };
const lock = (): Lock => JSON.parse(readFileSync(path.join(WEB_FIXTURES, 'lock.json'), 'utf8'));
const has = (template: WebFrameworkTemplate): string[] => Object.keys(webFixture(template));

describe('the fixtures of the other web templates (SWF-11.2)', () => {
  it('Vue CLI has the entry, the public page and the configuration of vue-cli-service', () => {
    const files = webFixture('vue-cli');
    expect(has('vue-cli')).toEqual(expect.arrayContaining(['src/main.js', 'public/index.html', 'vue.config.js', 'package.json']));
    expect(files['package.json']).toContain('@vue/cli-service');
    expect(files['src/main.js']).toContain("createApp(App).mount('#app')");
  });

  it('SolidStart has src/entry-client.tsx that mounts StartClient', () => {
    const files = webFixture('solidstart');
    expect(has('solidstart')).toEqual(expect.arrayContaining(['src/entry-client.tsx', 'src/entry-server.tsx', 'vite.config.ts', 'package.json']));
    expect(files['package.json']).toContain('@solidjs/start');
    expect(files['src/entry-client.tsx']).toContain('mount(() => <StartClient />');
  });

  it('React Router (framework mode) and Remix without the file have no entry.client of any extension', () => {
    for (const template of ['react-router-fw', 'remix-no-entry'] as const) {
      expect(has(template).filter((file) => /(^|\/)entry\.client\./.test(file))).toEqual([]);
      expect(has(template)).toEqual(expect.arrayContaining(['app/root.tsx', 'package.json', 'vite.config.ts']));
    }
    expect(webFixture('react-router-fw')['package.json']).toContain('@react-router/dev');
    expect(webFixture('remix-no-entry')['package.json']).toContain('@remix-run/dev');
  });

  it('Astro has a shared layout with <html> and <slot />, and a page with a React island', () => {
    const layout = webFixture('astro-layout')['src/layouts/Layout.astro'];
    expect(layout).toContain('<html');
    expect(layout).toContain('<slot />');
    const island = webFixture('astro-island');
    expect(island['src/components/Counter.tsx']).toBeDefined();
    expect(island['src/pages/index.astro']).toMatch(/<Counter\b[^>]*client:/);
    expect(island['package.json']).toContain('@astrojs/react');
  });

  it('Angular with NgModule bootstraps AppModule in main.ts and names the browser entry in angular.json', () => {
    const files = webFixture('angular-ngmodule');
    expect(files['src/main.ts']).toContain('bootstrapModule(AppModule');
    expect(files['src/app/app-module.ts']).toContain('@NgModule');
    expect(files['angular.json']).toContain('"browser": "src/main.ts"');
    expect(files['angular.json']).toContain('"input": "public"');
  });

  it('Gatsby has gatsby-config and a page, and the public folder it serves is static', () => {
    expect(has('gatsby')).toEqual(expect.arrayContaining(['gatsby-config.js', 'package.json', 'src/pages/index.js']));
    expect(webFixture('gatsby')['package.json']).toContain('"gatsby"');
  });

  it('the lock records the pinned command, the entry, the public folder and the port of each', () => {
    const facts = Object.fromEntries(lock().fixtures.map((f) => [f.name, f]));
    expect(facts['vue-cli'].facts).toMatchObject({ entry: 'src/main.js', publicDir: 'public', defaultPort: 8080 });
    expect(facts['solidstart'].facts).toMatchObject({ entry: 'src/entry-client.tsx', publicDir: 'public', defaultPort: 5173, configFile: 'vite.config.ts' });
    expect(facts['react-router-fw'].facts).toMatchObject({ entry: null, publicDir: 'public' });
    expect(facts['remix-no-entry'].facts).toMatchObject({ entry: null, publicDir: 'public' });
    expect(facts['astro-layout'].facts).toMatchObject({ entry: 'src/layouts/Layout.astro', publicDir: 'public', defaultPort: 4321 });
    expect(facts['astro-island'].facts).toMatchObject({ island: 'src/components/Counter.tsx', defaultPort: 4321 });
    expect(facts['angular-ngmodule'].facts).toMatchObject({ entry: 'src/main.ts', publicDir: 'public', defaultPort: 4200 });
    expect(facts['gatsby'].facts).toMatchObject({ publicDir: 'static', defaultPort: 8000 });
    for (const template of WEB_FRAMEWORK_TEMPLATES) {
      expect(facts[template].command).toMatch(/@\d+\.\d+\.\d+/);
      expect(facts[template].command).not.toMatch(/@latest/);
    }
  });

  it('the new fixtures are text, have no node_modules and stay under 2 MB in total', () => {
    let bytes = 0;
    for (const template of WEB_FRAMEWORK_TEMPLATES) {
      for (const [file, text] of Object.entries(webFixture(template))) {
        expect(text.includes('\0')).toBe(false);
        expect(file.split('/')).not.toContain('node_modules');
        bytes += Buffer.byteLength(text);
      }
    }
    expect(bytes).toBeLessThan(2 * 1024 * 1024);
  });
});
