// feature: platform.installer
/**
 * @jest-environment node
 *
 * SWF-11 (11.3, .4); SWF-06; SWF-07 (07.5): the setup on a new Remix 2, React Router 7 (the entry.client created and the one it
 * edits) and Astro app (layout, a single page and an island; static output and `output: server` with the Node adapter), built
 * with the real tool of each. Remix and React Router: the server build must not hold the client module. Astro: every page loads
 * the client through ONE module script, the island still hydrates and the server build runs without a `window` error.
 * The harness is `harness.ts`.
 */
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { join } from 'path';
import { defineBuildProofs, grepTree, type BuildCase } from './harness';

/** The public key the proofs give the wizard: it is inside the client module and nowhere else. */
const KEY = 'pk_live_xxxxxxxxxxxx';
/** The Node adapter of the Astro the creator installs (7), an exact version. */
const ASTRO_NODE = '11.1.11';

function pagesOf(dir: string): string[] {
  const pages: string[] = [];
  const walk = (current: string): void => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.html')) pages.push(full);
    }
  };
  if (existsSync(dir)) walk(dir);
  return pages;
}

const USE_BUTTON = [
  "const fs = require('fs');",
  "const file = 'app/entry.client.tsx';",
  "fs.appendFileSync(file, \"\\nimport { enableNotifications as proofEnable } from '../lib/espresso-notify';\\n(globalThis as { proofEnable?: unknown }).proofEnable = proofEnable;\\n\");",
].join('\n');

const remixLike = (extra: Partial<BuildCase> & Pick<BuildCase, 'fixture' | 'framework'> & { created: boolean }): BuildCase => {
  const { created, ...rest } = extra;
  return {
    criteria: 'SWF-06.3, SWF-09.6',
    // The button of the closing, in its smallest form: entry.client.tsx (browser only) uses enableNotifications, so the module is a real dependency of the page
    // (an app with `"sideEffects": false` drops a module that is only imported; SWF-06.3).
    check: [['node', '-e', USE_BUTTON], ['npm', 'run', 'typecheck']],
    build: ['npm', 'run', 'build'],
    out: ['build/client'],
    // The flow reports the browser entry as made (no file there) or as edited (a file there).
    flowMatch: created ? /Created app\/entry\.client/ : /Changed app\/entry\.client/,
    after: (dir) => {
      const entry = join(dir, 'app', 'entry.client.tsx');
      expect(readFileSync(entry, 'utf8')).toContain('@espresso-notify begin web-import');
      // The client module is never in the server bundle, and it is in the browser bundle once a page uses it, with or without
      // `"sideEffects": false` (the Remix template has it: a module only imported would be dropped, which the closing says).
      expect(grepTree(join(dir, 'build', 'client'), (text) => text.includes(KEY))).not.toHaveLength(0);
      expect(grepTree(join(dir, 'build', 'server'), (text) => text.includes(KEY))).toHaveLength(0);
    },
    ...rest,
  } as BuildCase;
};

const astro = (extra: Partial<BuildCase> & Pick<BuildCase, 'fixture'>, server: boolean): BuildCase => {
  const islands = extra.fixture === 'astro-island';
  return {
  label: `${extra.fixture}${server ? '-server' : ''}`,
  criteria: 'SWF-07.5, SWF-09.6',
  framework: 'astro',
  build: ['npx', 'astro', 'build'],
  out: server ? ['dist/client'] : ['dist'],
  prepare: (dir) => {
    if (!server) return;
    const manifest = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    manifest.dependencies = { ...manifest.dependencies, '@astrojs/node': ASTRO_NODE };
    writeFileSync(join(dir, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    // the config the creator wrote, plus the Node adapter and `output: 'server'` (integrations such as React stay)
    const config = join(dir, 'astro.config.mjs');
    const text = readFileSync(config, 'utf8')
      .replace(/(import \{ defineConfig \} from 'astro\/config';)/, "$1\nimport node from '@astrojs/node';")
      .replace(/defineConfig\(\{/, "defineConfig({\n\toutput: 'server',\n\tadapter: node({ mode: 'standalone' }),");
    writeFileSync(config, text);
  },
  after: async (dir) => {
    const root = join(dir, server ? 'dist/client' : 'dist');
    const clientChunks = grepTree(join(root, '_astro'), (text) => text.includes(KEY));
    expect(clientChunks).not.toHaveLength(0);
    if (!server) {
      const pages = pagesOf(root);
      expect(pages.length).toBeGreaterThan(0);
      // the client comes through ONE processed module script per page (never `is:inline`, never repeated), and the key is in the chunks
      for (const page of pages) {
        const html = readFileSync(page, 'utf8');
        const scripts = html.match(/<script type="module" src="\/_astro\/[^"]+">/g) ?? [];
        expect(scripts).toHaveLength(1);
        expect(html).not.toMatch(/<script[^>]*is:inline/);
        // an island is still there to hydrate: its component and its renderer are files of the build
        for (const island of html.match(/<astro-island [^>]*>/g) ?? []) {
          const url = /component-url="([^"]+)"/.exec(island)?.[1];
          expect(url && existsSync(join(root, url))).toBe(true);
        }
        if (islands) expect(html).toMatch(/<astro-island /);
      }
    } else {
      // the server build runs without the client: Node answers 200 and the page has no window error
      const { spawn } = await import('child_process');
      const port = 14601;
      const child = spawn(process.execPath, [join(dir, 'dist', 'server', 'entry.mjs')], { cwd: dir, env: { ...process.env, HOST: '127.0.0.1', PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'] });
      let log = '';
      child.stdout?.on('data', (d) => (log += d));
      child.stderr?.on('data', (d) => (log += d));
      try {
        let page: Response | undefined;
        for (let i = 0; i < 40 && !page; i += 1) {
          try {
            page = await fetch(`http://127.0.0.1:${port}/`);
          } catch {
            await new Promise((resolve) => setTimeout(resolve, 500));
          }
        }
        expect({ status: page?.status, log: page?.status === 200 ? '' : log.slice(-1500) }).toEqual({ status: 200, log: '' });
        expect(await page?.text()).toMatch(/<html/i);
        const sw = await fetch(`http://127.0.0.1:${port}/push/espressonotify/espresso-notify-sw.js`);
        expect(sw.status).toBe(200);
      } catch (error) {
        throw new Error(`${String(error)}\n${log.slice(-2000)}`);
      } finally {
        child.kill('SIGTERM');
      }
    }
  },
  ...extra,
  };
};

defineBuildProofs('Remix, React Router and Astro', [
  // create-remix is retired (it makes nothing): the Remix 2 template of create-react-router is the fresh Remix app, and it ships an entry.client
  remixLike({ fixture: 'remix-no-entry', label: 'remix-entry-edited', framework: '@remix-run/react', created: false }),
  remixLike({
    fixture: 'remix-no-entry',
    label: 'remix-entry-created',
    framework: '@remix-run/react',
    created: true,
    // an app whose entry.client was never revealed has none
    prepare: (dir) => rmSync(join(dir, 'app', 'entry.client.tsx')),
  }),
  remixLike({ fixture: 'react-router-fw', label: 'react-router-entry-created', framework: 'react-router', created: true }),
  remixLike({
    fixture: 'react-router-fw',
    label: 'react-router-entry-edited',
    framework: 'react-router',
    created: false,
    // the entry the framework itself reveals, so the wizard edits a file that was there
    afterInstall: (dir, sh) => void sh(dir, ['npx', 'react-router', 'reveal', 'entry.client'], 'reveal of entry.client'),
  }),
  astro({ fixture: 'astro-layout' }, false),
  astro({ fixture: 'astro' }, false),
  astro({ fixture: 'astro-island' }, false),
  astro({ fixture: 'astro-layout' }, true),
  astro({ fixture: 'astro' }, true),
  astro({ fixture: 'astro-island' }, true),
]);
