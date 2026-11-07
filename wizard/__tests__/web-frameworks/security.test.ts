// feature: platform.installer
// SWF-10.1, .3, .4, .5, .10: the web flow against hostile apps. A configuration is read as text and never run, a path never
// leaves the app folder, the wizard talks to nothing but the package manager and the login, and no secret reaches the output.
import { readFileSync } from 'node:fs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { nodeEngineIo } from '../../src/engine/io';
import { newVerifier } from '../../src/login/pkce';
import { run } from '../../src/run';
import { rig, type Rig } from '../helpers/io';
import { FAKE_WORKER, webApp, webFixture, type WebFrameworkTemplate, type WebTemplate } from '../helpers/web';
import { COVERED } from '../helpers/web-frameworks';

type Template = WebTemplate | WebFrameworkTemplate;
const ROOT = '/work/app';
const ENDPOINTS = { api: 'https://api.example.test', panel: 'https://panel.example.test' };
const GOLD = path.join(__dirname, '..', 'fixtures', 'cli-auth');
const gold = (name: string): Record<string, unknown> => JSON.parse(readFileSync(path.join(GOLD, `${name}.json`), 'utf8'));
const SESSION_ID = 'ZsessionSENTINELZsessionSENTINELZsession1ab';
const USER_CODE = 'QRST-VWXY';
const KEY = 'pk_live_SENTINELKEY0123456789';
const SECRET = 'sk_live_SECRETSENTINEL0123456789';
const VERIFIER = newVerifier(() => Buffer.alloc(32, 9)); // the rig's randomBytes
const PACKAGE = {
  [`${ROOT}/node_modules/@espresso-notify/web/package.json`]: JSON.stringify({ name: '@espresso-notify/web', version: '0.2.0', exports: { './sw.js': './dist/sw.js' } }),
  [`${ROOT}/node_modules/@espresso-notify/web/dist/sw.js`]: FAKE_WORKER,
};
/** The templates the flow runs on: every covered fixture and Gatsby, which ends in a step by hand. */
const ALL: Template[] = [...COVERED, 'gatsby'];

interface Wired {
  r: Rig;
  fetched: { url: string; body: string }[];
  opened: string[];
  texts: () => string;
}
function wire(files: Record<string, string>): Wired {
  const r = rig({ files: { ...PACKAGE, ...files }, git: '', tty: true });
  r.answers.push('y', 'y', 'y');
  r.confirms.push('all', 'all', 'all', 'all');
  const fetched: { url: string; body: string }[] = [];
  const opened: string[] = [];
  r.io.fetch = (async (url: string, init: { body?: string }) => {
    fetched.push({ url: String(url), body: String(init?.body ?? '') });
    if (String(url).endsWith('/sessions')) return new Response(JSON.stringify({ ...gold('start_201'), session_id: SESSION_ID, user_code: USER_CODE }), { status: 201 });
    return new Response(JSON.stringify({ ...gold('token_200_approved'), public_key: KEY }), { status: 200 });
  }) as unknown as typeof fetch;
  r.io.openBrowser = async (url) => {
    opened.push(url);
    return true;
  };
  return { r, fetched, opened, texts: () => r.out.join('') + r.err.join('') };
}
const go = (w: Wired, argv: string[]) => run(['-i', 'web', ...argv], w.r.io, { endpoints: ENDPOINTS });
const processes = (w: Wired): string[] => w.r.spawned.map((call) => [call.file, ...call.args].join(' '));

// --- SWF-10.1: a configuration is text, never code ---------------------------------------------------------------------

describe('SWF-10.1: a configuration that tries to run code runs nothing', () => {
  let dir: string;
  let locks: string;
  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'swf-sec-app-'));
    locks = fs.mkdtempSync(path.join(os.tmpdir(), 'swf-sec-lock-'));
  });
  afterAll(() => {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(locks, { recursive: true, force: true });
  });

  const hostile = (sentinel: string): string =>
    [
      `require('fs').writeFileSync(${JSON.stringify(sentinel)}, 'it ran');`,
      `require('child_process').execSync('touch ' + ${JSON.stringify(`${sentinel}.child`)});`,
      'process.exit(7);',
      "throw new Error('the configuration was evaluated');",
    ].join('\n');

  const CONFIGS: { template: Template; file: string; wrap: (code: string) => string }[] = [
    { template: 'vite-vue-ts', file: 'vite.config.ts', wrap: (code) => `${code}\nexport default { publicDir: 'public', server: { port: 4173 } };\n` },
    { template: 'vue-cli', file: 'vue.config.js', wrap: (code) => `${code}\nmodule.exports = { publicPath: '/', devServer: { port: 8123 } };\n` },
    { template: 'astro', file: 'astro.config.mjs', wrap: (code) => `${code}\nexport default { publicDir: './public', server: { port: 4999 } };\n` },
    { template: 'solidstart', file: 'app.config.ts', wrap: (code) => `${code}\nexport default { server: { preset: 'node' } };\n` },
    { template: 'sveltekit', file: 'svelte.config.js', wrap: (code) => `${code}\nexport default { kit: {} };\n` },
    { template: 'nuxt', file: 'nuxt.config.ts', wrap: (code) => `${code}\nexport default defineNuxtConfig({});\n` },
    { template: 'next-app', file: 'next.config.mjs', wrap: (code) => `${code}\nexport default {};\n` },
  ];

  it.each(CONFIGS.map((c) => [c.template, c]))('%s: %s with process.exit, child_process and a throw at the top is read, not run', async (_template, { template, file, wrap }) => {
    const sentinel = path.join(dir, `ran-${template}.txt`);
    const app = path.join(dir, template);
    for (const [name, text] of Object.entries(webFixture(template))) {
      fs.mkdirSync(path.dirname(path.join(app, name)), { recursive: true });
      fs.writeFileSync(path.join(app, name), name === file ? wrap(hostile(sentinel)) : text);
    }
    if (!fs.existsSync(path.join(app, file))) fs.writeFileSync(path.join(app, file), wrap(hostile(sentinel)));
    fs.mkdirSync(path.join(app, 'node_modules', '@espresso-notify', 'web', 'dist'), { recursive: true });
    fs.writeFileSync(path.join(app, 'node_modules', '@espresso-notify', 'web', 'package.json'), PACKAGE[`${ROOT}/node_modules/@espresso-notify/web/package.json`]);
    fs.writeFileSync(path.join(app, 'node_modules', '@espresso-notify', 'web', 'dist', 'sw.js'), FAKE_WORKER);

    const r = rig({ git: '', tty: false, cwd: app });
    r.io.fs = nodeEngineIo().fs;
    r.io.path = path;
    r.io.tmpdir = () => locks;
    const exit = jest.spyOn(process, 'exit').mockImplementation(((code?: number) => {
      throw new Error(`process.exit(${code}) was called`);
    }) as never);
    try {
      const code = await run(['-i', 'web', '--yes', '--dry-run', '--key', 'pk_live_abcdefghijkl'], r.io, { endpoints: ENDPOINTS });
      expect([0, 2]).toContain(code);
      expect(exit).not.toHaveBeenCalled();
    } finally {
      exit.mockRestore();
    }
    expect(fs.existsSync(sentinel)).toBe(false);
    expect(fs.existsSync(`${sentinel}.child`)).toBe(false);
    expect(r.spawned.map((s) => s.file).filter((file) => file !== 'git')).toEqual([]);
    expect(fs.readFileSync(path.join(app, file), 'utf8')).toBe(wrap(hostile(sentinel)));
  });

  it('angular.json with code in it is not JSON: it is read as text, the folder served at the root becomes a step by hand and nothing runs', async () => {
    const files = webApp('angular', ROOT);
    files[`${ROOT}/angular.json`] = `process.exit(7);\nrequire('child_process');\nthrow new Error('x');\n${files[`${ROOT}/angular.json`]}`;
    const w = wire(files);
    const code = await go(w, ['--key', 'pk_live_abcdefghijkl']);
    expect(code).toBe(2);
    expect(w.texts()).toMatch(/service worker/);
    expect(w.r.fs.files.has(`${ROOT}/public/push/espressonotify/espresso-notify-sw.js`)).toBe(false);
    expect(w.r.fs.files.get(`${ROOT}/angular.json`)!.toString()).toBe(files[`${ROOT}/angular.json`]);
  });
});

// --- SWF-10.3: a path never leaves the app -------------------------------------------------------------------------------

describe('SWF-10.3: a path from the app stays inside the app', () => {
  const OUTSIDE = '/etc/espresso-outside.ts';
  // The wizard looks at the folders above the app for the version of a package and for a workspace root (`/work/package.json`):
  // that is not a path the app named. What must never be read is the place the app pointed to.
  const readsOutside = (w: Wired): string[] => w.r.fs.reads.filter((file) => /espresso-outside|\/etc\/|\/outside\/|Windows/.test(file));
  const writesOutside = (w: Wired): string[] => w.r.fs.writes.filter((line) => !line.split(' ').slice(1).some((file) => file.startsWith(`${ROOT}/`) || file === ROOT || file.startsWith('/sys/tmp')));

  it.each(['../../etc/espresso-outside.ts', '../../../../etc/espresso-outside.ts', '/etc/espresso-outside.ts'])('index.html with src="%s" is a step by hand, with no read or write outside the app', async (src) => {
    const files = webApp('vite-vue-ts', ROOT);
    files[`${ROOT}/index.html`] = files[`${ROOT}/index.html`].replace('/src/main.ts', src);
    files[OUTSIDE] = "import './x';\n";
    const w = wire(files);
    expect(await go(w, ['--key', 'pk_live_abcdefghijkl'])).toBe(2);
    expect(readsOutside(w)).toEqual([]);
    expect(writesOutside(w)).toEqual([]);
    expect(w.r.fs.files.get(OUTSIDE)!.toString()).toBe("import './x';\n");
  });

  it.each(['/etc/espresso-outside.ts', 'C:\\Windows\\x.ts', '../../etc/espresso-outside.ts', '../outside/main.ts'])('angular.json with browser "%s" is a step by hand, with no read or write outside the app', async (browser) => {
    const files = webApp('angular', ROOT);
    const angular = JSON.parse(files[`${ROOT}/angular.json`]) as { projects: Record<string, { architect: { build: { options: Record<string, unknown> } } }> };
    for (const project of Object.values(angular.projects)) project.architect.build.options.browser = browser;
    files[`${ROOT}/angular.json`] = JSON.stringify(angular, null, 2);
    files[OUTSIDE] = "import './x';\n";
    const w = wire(files);
    expect(await go(w, ['--key', 'pk_live_abcdefghijkl'])).toBe(2);
    expect(readsOutside(w)).toEqual([]);
    expect(writesOutside(w)).toEqual([]);
  });

  describe('on a real folder with symbolic links', () => {
    let dir: string;
    let outside: string;
    let locks: string;
    beforeAll(() => {
      dir = fs.mkdtempSync(path.join(os.tmpdir(), 'swf-sec-link-'));
      outside = fs.mkdtempSync(path.join(os.tmpdir(), 'swf-sec-out-'));
      locks = fs.mkdtempSync(path.join(os.tmpdir(), 'swf-sec-lock-'));
    });
    afterAll(() => {
      for (const folder of [dir, outside, locks]) fs.rmSync(folder, { recursive: true, force: true });
    });

    const realRig = (cwd: string): Rig => {
      const r = rig({ git: '', tty: false, cwd });
      r.io.fs = nodeEngineIo().fs;
      r.io.path = path;
      r.io.tmpdir = () => locks;
      r.io.fetch = (async (url: string) => {
        if (String(url).endsWith('/sessions')) return new Response(JSON.stringify({ ...gold('start_201'), session_id: SESSION_ID, user_code: USER_CODE }), { status: 201 });
        return new Response(JSON.stringify({ ...gold('token_200_approved'), public_key: KEY }), { status: 200 });
      }) as unknown as typeof fetch;
      return r;
    };
    const writeApp = (name: string, template: Template, patch: (app: string) => void): string => {
      const app = path.join(dir, name);
      for (const [file, text] of Object.entries(webFixture(template))) {
        fs.mkdirSync(path.dirname(path.join(app, file)), { recursive: true });
        fs.writeFileSync(path.join(app, file), text);
      }
      fs.mkdirSync(path.join(app, 'node_modules', '@espresso-notify', 'web', 'dist'), { recursive: true });
      fs.writeFileSync(path.join(app, 'node_modules', '@espresso-notify', 'web', 'package.json'), PACKAGE[`${ROOT}/node_modules/@espresso-notify/web/package.json`]);
      fs.writeFileSync(path.join(app, 'node_modules', '@espresso-notify', 'web', 'dist', 'sw.js'), FAKE_WORKER);
      patch(app);
      return app;
    };

    it('an entry file that is a link to a file outside the app is not edited', async () => {
      const target = path.join(outside, 'main.ts');
      fs.writeFileSync(target, "import './x';\nconst LEAKSENTINEL = 1;\n");
      const app = writeApp('entry-link', 'vite-vue-ts', (folder) => {
        fs.rmSync(path.join(folder, 'src', 'main.ts'));
        fs.symlinkSync(target, path.join(folder, 'src', 'main.ts'));
      });
      const r = realRig(app);
      expect(await run(['-i', 'web', '--yes', '--key', 'pk_live_abcdefghijkl'], r.io, { endpoints: ENDPOINTS })).toBe(2);
      expect(fs.readFileSync(target, 'utf8')).toBe("import './x';\nconst LEAKSENTINEL = 1;\n");
      expect(fs.lstatSync(path.join(app, 'src', 'main.ts')).isSymbolicLink()).toBe(true);
      // SWF-10.3: the reason names the link, and nothing of the file behind it reaches the output.
      const said = r.out.join('') + r.err.join('');
      expect(said).toMatch(/symbolic link/);
      expect(said).not.toContain('LEAKSENTINEL');
    });

    it('a client module that is a link to a file outside the app is never read nor written', async () => {
      const target = path.join(outside, 'espresso-notify.ts');
      fs.writeFileSync(target, 'const LEAKSENTINEL = 1;\n');
      const app = writeApp('module-link', 'vite-vue-ts', (folder) => {
        fs.symlinkSync(target, path.join(folder, 'src', 'espresso-notify.ts'));
      });
      const r = realRig(app);
      const real = r.io.fs;
      const reads: string[] = [];
      r.io.fs = new Proxy(real, {
        get: (target, prop) => {
          const value = Reflect.get(target, prop) as unknown;
          if (prop !== 'readFileSync' || typeof value !== 'function') return value;
          return (file: string, ...rest: unknown[]) => {
            reads.push(String(file));
            return (value as (...a: unknown[]) => unknown).call(target, file, ...rest);
          };
        },
      });
      await run(['-i', 'web', '--yes', '--key', 'pk_live_abcdefghijkl'], r.io, { endpoints: ENDPOINTS });
      expect(reads.filter((file) => file.startsWith(outside) || file.endsWith(path.join('src', 'espresso-notify.ts')))).toEqual([]);
      expect(fs.readFileSync(target, 'utf8')).toBe('const LEAKSENTINEL = 1;\n');
      expect(r.out.join('') + r.err.join('')).not.toContain('LEAKSENTINEL');
    });

    it('angular.json whose browser goes through a folder link to the outside is a step by hand', async () => {
      fs.writeFileSync(path.join(outside, 'main.ts'), "import './x';\n");
      const app = writeApp('angular-link', 'angular', (folder) => {
        fs.symlinkSync(outside, path.join(folder, 'linked'));
        const file = path.join(folder, 'angular.json');
        const angular = JSON.parse(fs.readFileSync(file, 'utf8')) as { projects: Record<string, { architect: { build: { options: Record<string, unknown> } } }> };
        for (const project of Object.values(angular.projects)) project.architect.build.options.browser = 'linked/main.ts';
        fs.writeFileSync(file, JSON.stringify(angular, null, 2));
      });
      const r = realRig(app);
      expect(await run(['-i', 'web', '--yes', '--key', 'pk_live_abcdefghijkl'], r.io, { endpoints: ENDPOINTS })).toBe(2);
      expect(fs.readFileSync(path.join(outside, 'main.ts'), 'utf8')).toBe("import './x';\n");
    });

    it('index.html whose script is a link to a file outside is a step by hand', async () => {
      const target = path.join(outside, 'index-main.ts');
      fs.writeFileSync(target, "import './x';\n");
      const app = writeApp('html-link', 'vite-vue-ts', (folder) => {
        fs.mkdirSync(path.join(folder, 'src', 'deep'), { recursive: true });
        fs.symlinkSync(target, path.join(folder, 'src', 'deep', 'entry.ts'));
        fs.writeFileSync(path.join(folder, 'index.html'), fs.readFileSync(path.join(folder, 'index.html'), 'utf8').replace('/src/main.ts', '/src/deep/entry.ts'));
      });
      const r = realRig(app);
      expect(await run(['-i', 'web', '--yes', '--key', 'pk_live_abcdefghijkl'], r.io, { endpoints: ENDPOINTS })).toBe(2);
      expect(fs.readFileSync(target, 'utf8')).toBe("import './x';\n");
    });
  });
});

// --- SWF-10.4: size and shape of what is read --------------------------------------------------------------------------

describe('SWF-10.4: a file over 1 MiB, binary or not UTF-8 is never edited', () => {
  it.each<[string, string, string]>([
    ['vite-vue-ts', 'src/main.ts', 'a file of 1 MiB and one byte'],
    ['remix', 'app/entry.client.tsx', 'a file of 1 MiB and one byte'],
    ['astro-layout', 'src/layouts/Layout.astro', 'a file of 1 MiB and one byte'],
  ])('%s: %s as %s', async (template, file) => {
    const big = `${'// x\n'.repeat(Math.ceil((1024 * 1024 + 1) / 5))}`.slice(0, 1024 * 1024 + 1);
    const files = webApp(template as Template, ROOT, { [file]: big });
    const w = wire(files);
    expect(await go(w, ['--key', 'pk_live_abcdefghijkl'])).toBe(2);
    expect(w.r.fs.files.get(`${ROOT}/${file}`)!.toString()).toBe(big);
  });
});

describe('SWF-10.4: an entry file that is binary or not UTF-8 is never edited', () => {
  it.each<[string, Buffer]>([
    ['a NUL byte inside a string', Buffer.from("import { createApp } from 'vue';\nconst a = 'x\0y';\ncreateApp({}).mount('#app');\n")],
    ['bytes that are not UTF-8', Buffer.concat([Buffer.from("import { createApp } from 'vue';\nconst a = '"), Buffer.from([0xff, 0xfe, 0xc3, 0x28]), Buffer.from("';\ncreateApp({}).mount('#app');\n")])],
  ])('vite-vue-ts: src/main.ts with %s ends in 2 and keeps its bytes', async (_name, bytes) => {
    const w = wire(webApp('vite-vue-ts' as Template, ROOT));
    w.r.fs.files.set(`${ROOT}/src/main.ts`, bytes);
    expect(await go(w, ['--key', 'pk_live_abcdefghijkl'])).toBe(2);
    expect(Buffer.compare(w.r.fs.files.get(`${ROOT}/src/main.ts`) as Buffer, bytes)).toBe(0);
  });
});

// --- SWF-10.5: the network and the commands ---------------------------------------------------------------------------

const ALLOWED_PROCESS = [
  /^git --no-optional-locks (?:status|rev-parse|ls-files|check-ignore)\b/,
  /^(?:npm|yarn|pnpm|bun) (?:install|add|i)\b/,
];
const TEMPLATE_COMMANDS = /\b(?:create|init|new|degit|generate|scaffold|ng|vue|gatsby|create-react-app|create-vite|create-astro|create-next-app|npx|dlx)\b/;

describe('SWF-10.5: no connection and no process beyond the package manager and the login', () => {
  it.each(ALL.map((t) => [t]))('%s: only the login calls the API, and the only processes are git (read) and the install', async (template) => {
    const w = wire(webApp(template, ROOT));
    const code = await go(w, []);
    expect([0, 2]).toContain(code);
    expect(w.fetched.length).toBeGreaterThan(0);
    expect(w.fetched.every(({ url }) => url.startsWith(`${ENDPOINTS.api}/`))).toBe(true);
    expect(w.opened).toEqual([`${ENDPOINTS.panel}/cli-auth#s=${SESSION_ID}`]);
    for (const call of processes(w)) {
      expect(ALLOWED_PROCESS.some((pattern) => pattern.test(call))).toBe(true);
      if (!call.startsWith('git ')) expect(call.replace(/^(?:npm|yarn|pnpm|bun) (?:install|add|i)\b/, '')).not.toMatch(TEMPLATE_COMMANDS);
    }
    for (const call of w.r.spawned) expect(call.file).not.toMatch(/^(?:sh|bash|zsh|cmd|cmd\.exe|powershell|curl|wget|npx)$/);
  });

  it.each(ALL.map((t) => [t]))('%s: a flow with --key and --skip-connect opens no connection at all', async (template) => {
    const w = wire(webApp(template, ROOT));
    await go(w, ['--key', 'pk_live_abcdefghijkl', '--skip-connect']);
    expect(w.fetched).toEqual([]);
    expect(w.opened).toEqual([]);
  });

  it.each(ALL.map((t) => [t]))('%s: the start of the login carries integration and origins only, never the framework or the variant', async (template) => {
    const w = wire(webApp(template, ROOT));
    await go(w, []);
    const start = JSON.parse(w.fetched[0].body) as Record<string, unknown>;
    expect(Object.keys(start).sort()).toEqual(['challenge', 'client', 'integration', 'origins']);
    expect(start.integration).toBe('web');
    const without = { ...start, origins: undefined };
    expect(JSON.stringify(without)).not.toMatch(/vue|svelte|solid|angular|astro|remix|react|preact|gatsby|vite|nuxt|next|framework|variant|template|package|\/work\/app/i);
    expect(w.fetched.slice(1).map((f) => f.body).join('')).not.toMatch(/vue|svelte|solid|angular|astro|remix|react|preact|gatsby|vite|nuxt|next|framework|variant|template|\/work\/app/i);
  });
});

// --- SWF-10.10: no secret in the output ---------------------------------------------------------------------------------

describe('SWF-10.10: no secret in the output, in the error stream or in --debug', () => {
  it.each(ALL.flatMap((t) => [[t, []], [t, ['--debug']]] as [Template, string[]][]))('%s %j: the verifier, the session and the code stay out; the key only in the diff of the module', async (template, extra) => {
    const w = wire(webApp(template, ROOT));
    await go(w, extra);
    const all = w.texts();
    expect(all).not.toContain(VERIFIER);
    expect(all).not.toContain(SECRET);
    const rest = all
      .split('\n')
      .filter((line) => !line.includes(`#s=${SESSION_ID}`) && !line.startsWith('Check that the page shows this code'))
      .join('\n');
    expect(rest).not.toContain(SESSION_ID);
    expect(rest).not.toContain(USER_CODE);
    // The public key is the content of the module the wizard writes: it appears only on the lines of that diff (they start with +).
    expect(all.split('\n').filter((line) => line.includes(KEY) && !/^[+ ]/.test(line))).toEqual([]);
    expect(all).not.toMatch(/\bsk_[A-Za-z0-9_.-]{4,}/);
    // Nothing the wizard wrote into the app holds a secret either.
    for (const [file, bytes] of w.r.fs.files) if (!file.includes('node_modules')) expect([file, bytes.toString('utf8').includes(SECRET)]).toEqual([file, false]);
  });

  it.each(['vite-vue-ts', 'angular', 'astro-layout', 'remix'] as Template[])('%s: a secret key is refused from --key and from the variable, is never repeated and nothing is written', async (template) => {
    for (const mode of ['flag', 'env'] as const) {
      const w = wire(webApp(template, ROOT));
      if (mode === 'env') w.r.io.env = { ESPRESSO_PUBLIC_KEY: SECRET };
      const before = [...w.r.fs.files.keys()].sort();
      const code = await go(w, mode === 'flag' ? ['--key', SECRET, '--skip-connect'] : ['--skip-connect']);
      expect(code).toBe(1);
      expect(w.texts()).not.toContain(SECRET);
      expect(w.texts()).toMatch(/SECRET key/);
      expect(w.r.fs.writes.filter((line) => !line.includes('/sys/tmp'))).toEqual([]);
      expect([...w.r.fs.files.keys()].sort()).toEqual(before);
      expect(w.r.spawned.filter((call) => call.file !== 'git')).toEqual([]);
    }
  });
});
