// feature: platform.installer
// SWF-01.3, SWF-10.1, SWF-10.2: public folder, port, base and version floors of the new frameworks, read as text.
import path from 'path';
import { parseArgs } from '../../src/args';
import { detectProject, type DetectIo } from '../../src/detect';
import { planNuxtPlugin } from '../../src/web/client-module';
import { detectWeb } from '../../src/web/detect';
import { memfs } from '../helpers/memfs';
import { webApp, webFixture } from '../helpers/web';

const ROOT = '/work/app';
const pkg = (deps: Record<string, string>): string => JSON.stringify({ name: 'app', dependencies: deps });
const app = (files: Record<string, string>): Record<string, string> => Object.fromEntries(Object.entries(files).map(([name, text]) => [`${ROOT}/${name}`, text]));
const detect = (files: Record<string, string>, explicit = false) => {
  const io = { fs: memfs(app(files)), path: path.posix };
  const text = files['package.json'];
  return detectWeb(io, ROOT, text ? JSON.parse(text) : null, explicit);
};

describe('Vue CLI: publicPath and devServer.port (SWF-01.3)', () => {
  const base = { 'package.json': pkg({ vue: '3.5.0', '@vue/cli-service': '~5.0.0' }), 'src/main.js': '' };

  it('reads literal values from module.exports and from defineConfig', () => {
    const plain = detect({ ...base, 'vue.config.js': "module.exports = { publicPath: '/docs/', devServer: { port: 8085 } };\n" });
    expect(plain).toMatchObject({ base: '/docs/', devPort: 8085, publicDir: 'public', version: 5 });
    const wrapped = detect({ ...base, 'vue.config.js': "const { defineConfig } = require('@vue/cli-service');\nmodule.exports = defineConfig({ transpileDependencies: true, publicPath: '/site/', devServer: { port: 9000 } });\n" });
    expect(wrapped).toMatchObject({ base: '/site/', devPort: 9000 });
  });

  it('without a literal the port is 8080, only a suggestion, and the folder is public', () => {
    expect(detect({ ...base })).toMatchObject({ devPort: 8080, publicDir: 'public', base: null });
    expect(detect({ ...base, 'vue.config.js': "const { defineConfig } = require('@vue/cli-service');\nmodule.exports = defineConfig({ transpileDependencies: true });\n" })).toMatchObject({ devPort: 8080, base: null });
  });

  it('a value that is not a literal is not guessed and is said', () => {
    const web = detect({ ...base, 'vue.config.js': "module.exports = { publicPath: process.env.NODE_ENV === 'production' ? '/x/' : '/', devServer: { port: Number(process.env.PORT) } };\n" });
    expect(web).toMatchObject({ base: null, devPort: 8080 });
    expect(web?.notes.join(' ')).toContain('publicPath');
  });
});

describe('SolidStart: where the port is written (SWF-01.3)', () => {
  it('SolidStart 1 reads server.port of app.config and defaults to 3000', () => {
    const files = { 'package.json': pkg({ '@solidjs/start': '^1.0.0', 'solid-js': '1.9.0' }), 'src/entry-client.tsx': '' };
    expect(detect({ ...files, 'app.config.ts': "import { defineConfig } from '@solidjs/start/config';\nexport default defineConfig({ server: { port: 4200 } });\n" })).toMatchObject({ devPort: 4200, version: 1 });
    expect(detect({ ...files, 'app.config.ts': "export default defineConfig({ vite: { server: { port: 4300 } } });\n" })?.devPort).toBe(4300);
    expect(detect(files)).toMatchObject({ devPort: 3000, publicDir: 'public' });
  });

  it('SolidStart 2 is a Vite app: server.port of vite.config, default 5173', () => {
    const files = { 'package.json': pkg({ '@solidjs/start': '^2.0.0', 'solid-js': '1.9.0' }), 'src/entry-client.tsx': '' };
    expect(detect({ ...files, 'vite.config.ts': 'export default defineConfig({ server: { port: 4400 } });\n' })?.devPort).toBe(4400);
    expect(detect(files)?.devPort).toBe(5173);
    const fixture = detect(Object.fromEntries(Object.entries(webFixture('solidstart')).map(([name, text]) => [name, text])));
    expect(fixture).toMatchObject({ framework: 'solidstart', devPort: 5173, publicDir: 'public', version: 2 });
  });
});

describe('the version floors (SWF-10.1)', () => {
  const cases: [string, Record<string, string>, string][] = [
    ['Remix 1', { '@remix-run/react': '1.19.0' }, 'Remix 1 is too old. The wizard needs Remix 2 or newer.'],
    ['React Router 6', { '@react-router/dev': '6.0.0', 'react-router': '6.0.0' }, 'React Router 6 is too old. The wizard needs React Router 7 or newer.'],
    ['Astro 3', { astro: '^3.6.0' }, 'Astro 3 is too old. The wizard needs Astro 4 or newer.'],
    ['SolidStart 0', { '@solidjs/start': '0.7.0' }, 'SolidStart 0 is too old. The wizard needs SolidStart 1 or newer.'],
  ];

  it.each(cases)('%s: floorProblem is set', (_name, deps, message) => {
    expect(detect({ 'package.json': pkg(deps) })?.floorProblem).toBe(message);
  });

  it.each(cases)('%s: the wizard refuses with exit 1 and writes nothing', async (_name, deps, message) => {
    const out: string[] = [];
    const err: string[] = [];
    const fs = memfs(app({ 'package.json': pkg(deps) }));
    const io: DetectIo = { fs, path: path.posix, cwd: ROOT, isTTY: false, env: {}, out: (t) => void out.push(t), err: (t) => void err.push(t), ask: async () => '' };
    expect(await detectProject(io, parseArgs([]))).toEqual({ ok: false, code: 1 });
    expect(err.join('') + out.join('')).toContain(message);
    expect(fs.writes).toEqual([]);
  });

  it('the supported versions pass', () => {
    const supported: Record<string, string>[] = [{ '@remix-run/react': '^2.17.0' }, { '@react-router/dev': '^7.0.0' }, { astro: '^5.3.0' }, { '@solidjs/start': '^1.0.0' }];
    for (const deps of supported) {
      expect(detect({ 'package.json': pkg(deps) })?.floorProblem).toBeUndefined();
    }
  });
});

describe('a configuration that is not a literal is never evaluated (SWF-10.2)', () => {
  const BOMB = "throw new Error('the wizard ran the configuration');\nprocess.exit(9);\n";

  it('Astro: a publicDir from the environment is a manual step with the path, not a guess', () => {
    const web = detect({ 'package.json': pkg({ astro: '^5.0.0' }), 'astro.config.mjs': `${BOMB}export default defineConfig({ publicDir: process.env.PUBLIC_DIR });\n` });
    expect(web?.publicDir).toBeNull();
    expect(web?.publicManual?.path).toBe('public/push/espressonotify/espresso-notify-sw.js');
  });

  it('Vite: a publicDir that is a call, and SolidStart: a variable, are manual steps', () => {
    const vite = detect({ 'package.json': pkg({ vite: '6.0.0' }), 'vite.config.ts': `${BOMB}export default defineConfig({ publicDir: dirOf() });\n`, 'index.html': '' });
    expect(vite?.publicDir).toBeNull();
    const solid = detect({ 'package.json': pkg({ '@solidjs/start': '^2.0.0' }), 'vite.config.ts': `${BOMB}const dir = pick();\nexport default defineConfig({ publicDir: dir });\n` });
    expect(solid?.publicDir).toBeNull();
    expect(solid?.publicManual).toBeDefined();
  });

  it('a configuration that does not parse falls back to the default instead of throwing', () => {
    expect(() => detect({ 'package.json': pkg({ '@vue/cli-service': '5.0.0' }), 'vue.config.js': 'module.exports = {{{ ' })).not.toThrow();
    expect(detect({ 'package.json': pkg({ '@vue/cli-service': '5.0.0' }), 'vue.config.js': 'module.exports = {{{ ' })).toMatchObject({ devPort: 8080, publicDir: 'public' });
  });
});

describe('Nuxt 4 keeps its plugins under app/ (research.md)', () => {
  it('the app/ folder of a Nuxt 4 fixture receives app/plugins/espresso-notify.client.ts, as the base flow already does', () => {
    const io = { fs: memfs(webApp('nuxt-app-dir', ROOT)), path: path.posix };
    const plugin = planNuxtPlugin(io, ROOT, `${ROOT}/lib/espresso-notify.ts`, 'ts');
    expect(plugin.rel).toBe('app/plugins/espresso-notify.client.ts');
    const web = detectWeb(io, ROOT, JSON.parse(webFixture('nuxt-app-dir')['package.json']), false);
    expect(web).toMatchObject({ framework: 'nuxt', publicDir: 'public' });
  });
});

describe('Vite: root outside the app folder (SWF-10.3)', () => {
  const files = (config: string) => ({ ...Object.fromEntries(Object.entries(webFixture('vite-vue-ts')).filter(([name]) => name !== 'vite.config.ts')), 'vite.config.ts': config });
  const detectVite = (config: string) => {
    const all = files(config);
    return detect(Object.fromEntries(Object.entries(all).map(([name, text]) => [name.replace(`${ROOT}/`, ''), text])));
  };

  it.each(["'../elsewhere'", "'/etc'", "'src'", 'process.env.ROOT'])('root: %s makes the entry and the public folder steps by hand', (value) => {
    const web = detectVite(`export default { root: ${value} };\n`);
    expect(web?.entry).toBeNull();
    expect(web?.entryWhy).toContain('root');
    expect(web?.publicDir).toBeNull();
    expect(web?.publicManual?.why).toContain('root');
  });

  it.each(["'.'", "'./'"])('root: %s is the app folder and changes nothing', (value) => {
    const web = detectVite(`export default { root: ${value} };\n`);
    expect(web?.entry).toBe('src/main.ts');
    expect(web?.publicDir).toBe('public');
    expect(web?.publicManual).toBeUndefined();
  });
});
