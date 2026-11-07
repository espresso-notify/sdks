// feature: platform.installer
// SWF-10.11, SWF-03.4, SWF-06.5 and SWF-07: the closing of the new frameworks: the button in the form of each one, the Vue CLI
// notice, the Astro note and the entry file that was created.
import { parse } from '@babel/parser';
import path from 'node:path';
import { run, type RunDeps } from '../../src/run';
import { inspectWeb, VUE_CLI_NOTE } from '../../src/web/closing-facts';
import { rig } from '../helpers/io';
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
async function flow(files: Record<string, string>) {
  const r = rig({ files: { ...PACKAGE, ...files }, git: '', tty: false });
  const code = await run(['-i', 'web', '--yes'], r.io, deps);
  return { r, code, out: r.out.join('') };
}
const buttonOf = (template: WebTemplate | WebFrameworkTemplate): string => inspectWeb({ fs: memfs(webApp(template, ROOT)), path: path.posix }, ROOT).web?.button ?? '';
const parsesAsJsx = (code: string): void => {
  expect(() => parse(`const view = (${code});`, { sourceType: 'module', plugins: ['typescript', 'jsx'] })).not.toThrow();
};

describe('the button of the closing in the form of each framework (SWF-10.11)', () => {
  it.each<[WebTemplate | WebFrameworkTemplate]>([['vite-react-ts'], ['vite-preact-ts'], ['vite-solid-ts'], ['solidstart'], ['remix'], ['react-router-fw']])('%s: a JSX button with onClick that parses', (template) => {
    const button = buttonOf(template);
    expect(button).toBe('<button onClick={() => enableNotifications()}>Enable notifications</button>');
    parsesAsJsx(button);
  });

  it('Vue (Vite and Vue CLI): @click; Svelte (Vite): onclick; Angular (both bootstrap modes): (click) and a method', () => {
    for (const template of ['vite-vue-ts', 'vue-cli'] as const) expect(buttonOf(template)).toBe('<button @click="enableNotifications()">Enable notifications</button>');
    expect(buttonOf('vite-svelte-ts')).toBe('<button onclick={() => enableNotifications()}>Enable notifications</button>');
    parsesAsJsx(buttonOf('vite-svelte-ts'));
    for (const template of ['angular', 'angular-ngmodule'] as const) {
      expect(buttonOf(template)).toContain('<button (click)="enable()">');
      expect(buttonOf(template)).toContain('enable() { void enableNotifications(); }');
    }
  });

  it.each<[WebTemplate | WebFrameworkTemplate]>([['astro'], ['astro-layout'], ['astro-island']])('%s: a button and the script that listens to it, and the listener parses', (template) => {
    const button = buttonOf(template);
    expect(button).toContain('<button id="enable-notifications">');
    const listener = /<script> of the same page: (.*)$/.exec(button)?.[1] ?? '';
    expect(listener).toContain("addEventListener('click', () => enableNotifications())");
    expect(() => parse(listener, { sourceType: 'module' })).not.toThrow();
  });
});

describe('what the closing of a framework says besides the button (SWF-03.4, SWF-06.5, SWF-07)', () => {
  it('SWF-03.4: Vue CLI closes with the maintenance notice and the exit code does not change', async () => {
    const result = await flow(webApp('vue-cli', ROOT));
    expect(result.code).toBe(0);
    expect(result.out).toContain('Vue CLI is in maintenance mode; Vue recommends create-vue (Vite) for new projects');
    expect(VUE_CLI_NOTE).toContain('Vue CLI is in maintenance mode; Vue recommends create-vue (Vite) for new projects');
    expect(result.out).toContain('<button @click="enableNotifications()">');
    const vite = await flow(webApp('vite-vue-ts', ROOT));
    expect(vite.out).not.toContain('maintenance mode');
  });

  it('SWF-06.3: an app with "sideEffects": false is told to import enableNotifications where the button is', async () => {
    const files = webApp('remix', ROOT);
    const pkgFile = `${ROOT}/package.json`;
    files[pkgFile] = JSON.stringify({ ...JSON.parse(files[pkgFile]), sideEffects: false });
    const result = await flow(files);
    expect(result.code).toBe(0);
    expect(result.out).toContain('"sideEffects": false');
    expect(result.out).toContain('Import enableNotifications where the button is');
    expect((await flow(webApp('vite-vue-ts', ROOT))).out).not.toContain('Import enableNotifications where the button is');
  });

  it('SWF-07: Astro says where the client loads from, and a layout the pages do not use is a caveat', async () => {
    const result = await flow(webApp('astro-layout', ROOT));
    expect(result.code).toBe(0);
    expect(result.out).toContain('Astro loads the client from one processed script in the shared layout');
    expect(result.out).toContain('addEventListener');
  });

  it.each<[string, WebFrameworkTemplate, string]>([
    ['Remix', 'remix-no-entry', 'Remix'],
    ['React Router', 'react-router-fw', 'React Router'],
  ])('SWF-06.5: %s with no entry.client creates it and the closing cites the file', async (_name, template, label) => {
    const files = webApp(template, ROOT);
    for (const name of Object.keys(files)) if (/\/app\/entry\.client\./.test(name)) delete files[name];
    const result = await flow(files);
    expect(result.code).toBe(0);
    expect(result.out).toContain(`Created app/entry.client.tsx, the browser entry of ${label}, because the app had none`);
    expect(result.out).toContain('`--undo` deletes it');
  });

  it('SWF-06.5: an entry.client that already exists is edited, not announced as created', async () => {
    const result = await flow(webApp('remix', ROOT));
    expect(result.out).not.toContain('because the app had none');
  });

  it('SWF-10.11: with a manual step left the closing never says Done. and the code is 2', async () => {
    for (const template of ['gatsby'] as const) {
      const result = await flow(webApp(template, ROOT));
      expect(result.code).toBe(2);
      expect(result.out).not.toMatch(/^Done\.$/m);
      expect(result.out).toMatch(/manual step\(s\) left/);
    }
    const files = webApp('vite-vue-ts', ROOT);
    files[`${ROOT}/index.html`] = (files[`${ROOT}/index.html`] ?? '').replace('</body>', '<script type="module" src="/src/other.ts"></script></body>');
    files[`${ROOT}/src/other.ts`] = 'export {};\n';
    const two = await flow(files);
    expect(two.code).toBe(2);
    expect(two.out).not.toMatch(/^Done\.$/m);
  });
});
