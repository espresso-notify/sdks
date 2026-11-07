// feature: platform.installer
// SWW-01.1, .2 and SWW-05.3 to .5, .7, .8: the whole web flow, from the files of each template to the closing, on an in-memory app.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { chooseIntegration, INTEGRATIONS, RESERVED_INTEGRATIONS } from '../../src/integrations';
import { run, type RunDeps } from '../../src/run';
import type { KeyResult } from '../../src/login';
import { rig, type Rig } from '../helpers/io';
import { FAKE_WORKER, webApp, WEB_TEMPLATES, type WebTemplate } from '../helpers/web';

const ENDPOINTS = { api: 'https://api.example.test', panel: 'https://panel.example.test' };
const ROOT = '/work/app';
const KEY = 'pk_live_abcdefghijkl';
const WORKER = FAKE_WORKER;
const PACKAGE = {
  [`${ROOT}/node_modules/@espresso-notify/web/package.json`]: JSON.stringify({ name: '@espresso-notify/web', version: '0.2.0', exports: { './sw.js': './dist/sw.js' } }),
  [`${ROOT}/node_modules/@espresso-notify/web/dist/sw.js`]: WORKER,
};
// `originsAdded` left out: the page records every site that was offered (the fake login fills it in).
const browser = (extra: Partial<KeyResult> = {}): KeyResult => ({ key: KEY, source: 'browser', organization: 'Acme', project: 'Site', webPush: true, ...extra });

interface World {
  r: Rig;
  deps: RunDeps;
  logins: unknown[];
}

function world(files: Record<string, string>, result: KeyResult | 'none' = browser(), tty = false): World {
  const r = rig({ files: { ...PACKAGE, ...files }, git: '', tty });
  const logins: unknown[] = [];
  const deps: RunDeps = {
    endpoints: ENDPOINTS,
    login: async (_io, _options, _endpoints, _state, config) => {
      logins.push(config);
      if (result === 'none') return { ok: false, code: 2 };
      return { ok: true, result: 'originsAdded' in result ? result : { ...result, originsAdded: config?.web ? [...config.web.origins] : [] } };
    },
  };
  return { r, deps, logins };
}
const go = (w: World, argv: string[] = []) => run(['-i', 'web', '--yes', ...argv], w.r.io, w.deps);
const text = (w: World, file: string): string => w.r.fs.files.get(file)?.toString('utf8') ?? '';
const output = (w: World): string => w.r.out.join('');
const written = (w: World): string[] => w.r.fs.writes.filter((line) => line.startsWith('rename ')).map((line) => line.split(' ')[2]).sort();

const EXPECTED: Record<WebTemplate, { files: string[]; exit: 0 | 2 }> = {
  'vite-react-ts': { files: ['public/push/espressonotify/espresso-notify-sw.js', 'src/espresso-notify.ts', 'src/main.tsx'], exit: 0 },
  'vite-vanilla': { files: ['public/push/espressonotify/espresso-notify-sw.js', 'src/espresso-notify.js', 'src/main.js'], exit: 0 },
  'next-app': { files: ['app/layout.tsx', 'lib/EspressoNotify.tsx', 'lib/espresso-notify.ts', 'public/push/espressonotify/espresso-notify-sw.js'], exit: 0 },
  'next-pages': { files: ['lib/espresso-notify.ts', 'pages/_app.tsx', 'public/push/espressonotify/espresso-notify-sw.js'], exit: 0 },
  cra: { files: ['public/push/espressonotify/espresso-notify-sw.js', 'src/espresso-notify.ts', 'src/index.tsx'], exit: 0 },
  nuxt: { files: ['lib/espresso-notify.ts', 'plugins/espresso-notify.client.ts', 'public/push/espressonotify/espresso-notify-sw.js'], exit: 0 },
  sveltekit: { files: ['src/hooks.client.ts', 'src/lib/espresso-notify.ts', 'static/push/espressonotify/espresso-notify-sw.js'], exit: 0 },
  angular: { files: ['public/push/espressonotify/espresso-notify-sw.js', 'src/espresso-notify.ts', 'src/main.ts'], exit: 0 },
  remix: { files: ['app/entry.client.tsx', 'lib/espresso-notify.ts', 'public/push/espressonotify/espresso-notify-sw.js'], exit: 0 },
  // SWF-07 (owner decision of 2026-11-05): Astro is wired through the processed script of its page or layout, no longer a step by hand.
  astro: { files: ['public/push/espressonotify/espresso-notify-sw.js', 'src/espresso-notify.ts', 'src/pages/index.astro'], exit: 0 },
  'vite-preact-ts': { files: ['public/push/espressonotify/espresso-notify-sw.js', 'src/espresso-notify.ts', 'src/main.tsx'], exit: 0 },
  'vite-vue-ts': { files: ['public/push/espressonotify/espresso-notify-sw.js', 'src/espresso-notify.ts', 'src/main.ts'], exit: 0 },
  'vite-svelte-ts': { files: ['public/push/espressonotify/espresso-notify-sw.js', 'src/lib/espresso-notify.ts', 'src/main.ts'], exit: 0 },
  'vite-solid-ts': { files: ['public/push/espressonotify/espresso-notify-sw.js', 'src/espresso-notify.ts', 'src/index.tsx'], exit: 0 },
  plain: { files: ['push/espressonotify/espresso-notify-sw.js'], exit: 2 },
};

describe('every template, from the plan to the closing (SWW-05.4, .5)', () => {
  it.each(WEB_TEMPLATES)('%s: writes what the plan said, ends with the right code and the second run changes nothing', async (template) => {
    const files = webApp(template, ROOT);
    const w = world(files);
    const code = await go(w);
    const expected = EXPECTED[template];
    expect(written(w)).toEqual(expected.files.map((f) => `${ROOT}/${f}`).sort());
    expect(code).toBe(expected.exit);
    if (expected.exit === 2) expect(output(w)).toMatch(/manual step\(s\) left/);
    else expect(output(w)).not.toMatch(/manual step/);
    if (expected.exit === 0) expect(output(w)).toMatch(/^Done\.$/m);
    expect(output(w) + w.r.err.join('')).not.toMatch(/\.env/);

    // The second run, from the files the first one left: by reading only, nothing to change, no browser, no network, no write.
    const next = Object.fromEntries([...w.r.fs.files].map(([file, bytes]) => [file, bytes.toString('utf8')]));
    // what the package manager did to package.json
    const manifest = `${ROOT}/package.json`;
    if (manifest in next) next[manifest] = JSON.stringify({ ...JSON.parse(next[manifest]), dependencies: { ...JSON.parse(next[manifest]).dependencies, '@espresso-notify/web': '^0.2.0' } });
    const again = world(next);
    const second = await run(['-i', 'web'], again.r.io, again.deps);
    expect(again.logins).toEqual([]);
    expect(again.r.fs.writes).toEqual([]);
    expect(again.r.spawned.filter((s) => s.file !== 'git')).toEqual([]);
    if (expected.exit === 0) {
      expect(second).toBe(0);
      expect(again.r.out.join('')).toContain('Nothing to change.');
    }
  });
});

describe('a page without a bundler and without the package (SWW-01.9)', () => {
  it('the package is not installed, nothing is written, and the worker and the client are steps by hand', async () => {
    const files = webApp('plain', ROOT);
    const w = world(files);
    w.r.fs.files.delete(`${ROOT}/node_modules/@espresso-notify/web/package.json`);
    w.r.fs.files.delete(`${ROOT}/node_modules/@espresso-notify/web/dist/sw.js`);
    expect(await go(w)).toBe(2);
    expect(written(w)).toEqual([]);
    expect(w.r.spawned.filter((s) => s.file !== 'git')).toEqual([]);
    expect(output(w)).toContain('npx @espresso-notify/web public');
    expect(output(w)).toContain('Add a bundler (for example Vite)');
    expect(output(w)).not.toMatch(/^Done\.$/m);
  });
});

describe('the platform and the flags (SWW-01.1, .2)', () => {
  it('-i web is not reserved any more; flutter, ios and android still exit 1 saying they do not exist', async () => {
    expect(chooseIntegration({ integration: 'web' })).toMatchObject({ ok: true });
    expect(INTEGRATIONS.map((i) => i.name)).toContain('web');
    expect(RESERVED_INTEGRATIONS as readonly string[]).not.toContain('web');
    for (const name of ['flutter', 'ios', 'android']) {
      const w = world(webApp('vite-react-ts', ROOT));
      expect(await run(['-i', name], w.r.io, w.deps)).toBe(1);
      expect(w.r.err.join('')).toContain(`The "${name}" setup does not exist yet`);
    }
  });

  it('without -i a web app is detected and said so', async () => {
    const w = world(webApp('vite-react-ts', ROOT));
    expect(await run(['--yes', '--dry-run'], w.r.io, w.deps)).toBe(0);
    expect(output(w)).toContain('Detected a web app (Vite).');
  });
});

describe('the sites offered to the dashboard (SWW-04.1, .6, .7, .9)', () => {
  it('the login gets integration web and the sites of the port and of --origin, and nothing else', async () => {
    const w = world(webApp('vite-react-ts', ROOT));
    await go(w, ['--origin', 'https://example.com']);
    expect(w.logins).toEqual([{ web: { origins: ['http://localhost:5173', 'https://example.com'] } }]);
  });

  it('the page recorded some: the closing lists the others as a step by hand', async () => {
    const w = world(webApp('vite-react-ts', ROOT), browser({ originsAdded: ['http://localhost:5173'] }));
    expect(await go(w, ['--origin', 'https://example.com'])).toBe(2);
    expect(output(w)).toContain('https://example.com. Add them under Allowed web origins in the Web Push tab of your project');
    expect(output(w)).toContain('Allowed web origins recorded in the dashboard: http://localhost:5173');
  });

  it.each([
    ['--key', ['--key', KEY]],
    ['--skip-connect with --key', ['--skip-connect', '--key', KEY]],
  ])('%s: no call to the server and the sites are a step by hand', async (_name, argv) => {
    const files = webApp('vite-react-ts', ROOT);
    const w = world(files);
    w.deps.login = undefined;
    expect(await run(['-i', 'web', '--yes', ...argv], w.r.io, w.deps)).toBe(2);
    expect(output(w)).toContain('Add them under Allowed web origins in the Web Push tab of your project');
    expect(w.r.trace.filter((t) => t === 'fetch' || t === 'browser')).toEqual([]);
  });

  it('the variable ESPRESSO_PUBLIC_KEY does the same', async () => {
    const w = world(webApp('vite-react-ts', ROOT));
    w.deps.login = undefined;
    w.r.io.env.ESPRESSO_PUBLIC_KEY = KEY;
    expect(await go(w)).toBe(2);
    expect(output(w)).toContain('http://localhost:5173. Add them under Allowed web origins');
    expect(w.r.trace.filter((t) => t === 'fetch' || t === 'browser')).toEqual([]);
  });

  it('the server did not know the field (an older server): a step by hand, not a failure', async () => {
    const w = world(webApp('vite-react-ts', ROOT), browser({ originsAdded: undefined }));
    expect(await go(w)).toBe(2);
    expect(output(w)).toContain('Add them under Allowed web origins');
  });

  it('a dry run offers nothing and says what it would offer', async () => {
    const w = world(webApp('vite-react-ts', ROOT));
    w.deps.login = undefined;
    expect(await run(['-i', 'web', '--dry-run', '--origin', 'https://example.com'], w.r.io, w.deps)).toBe(0);
    expect(output(w)).toContain('These origins would be offered to the dashboard: http://localhost:5173, https://example.com');
    expect(w.r.trace.filter((t) => t === 'fetch' || t === 'browser')).toEqual([]);
    expect(w.r.projectWrites()).toEqual([]);
    expect(output(w)).toContain('Would run: npm install @espresso-notify/web');
    expect(output(w)).toContain('Would create: public/push/espressonotify/espresso-notify-sw.js');
    expect(output(w)).toContain('Would create: src/espresso-notify.ts');
  });

  it('an origin that is not valid ends with 1 without a terminal and nothing is written', async () => {
    const w = world(webApp('vite-react-ts', ROOT));
    expect(await go(w, ['--origin', 'https://example.com/app'])).toBe(1);
    expect(w.logins).toEqual([]);
    expect(w.r.projectWrites()).toEqual([]);
  });
});

describe('the confirmation and the exits (SWW-05.4, .5)', () => {
  it('Y writes everything, n cancels with 1 and writes nothing, e asks for each file', async () => {
    const files = webApp('vite-react-ts', ROOT);
    const yes = world(files, browser(), true);
    yes.r.confirms.push('yes');
    yes.r.answers.push('', 'y');
    expect(await run(['-i', 'web', '--origin', 'https://example.com'], yes.r.io, yes.deps)).toBe(0);
    expect(written(yes).length).toBe(3);

    const no = world(files, browser(), true);
    no.r.confirms.push('yes');
    no.r.answers.push('', 'n');
    expect(await run(['-i', 'web'], no.r.io, no.deps)).toBe(1);
    expect(no.r.err.join('')).toContain('Cancelled. Nothing was changed.');
    expect(written(no)).toEqual([]);

    const each = world(files, browser(), true);
    each.r.confirms.push('yes', 'yes', 'no', 'yes');
    each.r.answers.push('', 'e');
    await run(['-i', 'web'], each.r.io, each.deps);
    expect(each.r.asked.some((q) => q.includes('[Y = all, n = cancel, e = ask for each file]'))).toBe(true);
  });

  it('the install that does not finish stops the run with 2 and writes nothing', async () => {
    const files = webApp('vite-react-ts', ROOT);
    const w = world(files);
    const spawn = w.r.io.spawn;
    w.r.io.spawn = (file, args, options) => {
      const child = spawn(file, args, options);
      return file === 'npm' ? Object.assign(Object.create(child), { on: (event: string, cb: (value: number) => void) => (event === 'close' ? setImmediate(() => cb(1)) : undefined) }) : child;
    };
    expect(await go(w)).toBe(2);
    expect(written(w)).toEqual([]);
  });

  it('a package that is too old (no ./sw.js export) asks to update it and ends with 2', async () => {
    const files = webApp('vite-react-ts', ROOT);
    const w = world({ ...files, [`${ROOT}/node_modules/@espresso-notify/web/package.json`]: JSON.stringify({ name: '@espresso-notify/web', version: '0.0.9' }) });
    expect(await go(w)).toBe(2);
    expect(written(w)).toEqual([]);
    expect(w.r.err.join('')).toContain('too old');
  });

  it('a secret key is refused with 1', async () => {
    const w = world(webApp('vite-react-ts', ROOT));
    w.deps.login = undefined;
    expect(await go(w, ['--key', 'sk_live_abcdefghijkl'])).toBe(1);
    expect(written(w)).toEqual([]);
  });

  it('a Next.js version below the floor exits 1 and nothing is edited', async () => {
    const files = webApp('next-app', ROOT);
    files[`${ROOT}/package.json`] = files[`${ROOT}/package.json`].replace(/"next": "[^"]*"/, '"next": "12.3.0"');
    const w = world(files);
    expect(await go(w)).toBe(1);
    expect(written(w)).toEqual([]);
  });
});

describe('what the wizard does not do (SWW-05.8)', () => {
  it('no folder of copies, no manifest, no edit of .gitignore and no network beyond the login', async () => {
    const w = world(webApp('next-app', ROOT));
    await go(w);
    const touched = w.r.fs.writes.join('\n');
    expect(touched).not.toMatch(/\.gitignore|\.espresso-notify|manifest/i);
    expect(w.r.trace.filter((t) => t === 'fetch')).toEqual([]);
    expect(w.r.spawned.filter((s) => s.file !== 'git').map((s) => [s.file, ...s.args])).toEqual([['npm', 'install', '@espresso-notify/web']]);
  });

  it('the engine imports nothing from the web folder', () => {
    const engine = path.join(__dirname, '..', '..', 'src', 'engine');
    const offenders = readdirSync(engine)
      .filter((name) => name.endsWith('.ts'))
      .filter((name) => /from\s+'\.\.\/web(\/|')/.test(readFileSync(path.join(engine, name), 'utf8')));
    expect(offenders).toEqual([]);
  });
});
