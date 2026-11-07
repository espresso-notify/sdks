// feature: platform.installer
// SWW-02.2 to .6, .8, .10 and SWW-07: the file of the service worker, planned from the worker of the installed package.
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { applySplices } from '../../src/engine/splice';
import { createdHeader, parseCreatedHeader } from '../../src/engine/marks';
import { nodeEngineIo } from '../../src/engine/io';
import { MAX_WORKER_BYTES, PACKAGE_EXPORT, planWorker, readPackageWorker, SW_FILENAME, SW_PATH, SW_SCOPE, type WorkerPlan } from '../../src/web/service-worker';
import { memfs } from '../helpers/memfs';
import { FAKE_WORKER } from '../helpers/web';

const ROOT = '/work/app';
const WORKER = `${FAKE_WORKER}self.addEventListener('notificationclick', () => {});\n`;
const PACKAGE_JSON = JSON.stringify({ name: '@espresso-notify/web', version: '0.2.0', exports: { './sw.js': './dist/sw.js' } });
const PKG = (root = ROOT): Record<string, string> => ({
  [`${root}/node_modules/@espresso-notify/web/package.json`]: PACKAGE_JSON,
  [`${root}/node_modules/@espresso-notify/web/dist/sw.js`]: WORKER,
});
const WEB = { publicDir: 'public', base: null } as const;
const DEST = `${ROOT}/public/push/espressonotify/${SW_FILENAME}`;

function plan(files: Record<string, string>, web: Parameters<typeof planWorker>[2] = WEB, worker: string = WORKER): WorkerPlan {
  const io = { fs: memfs({ ...PKG(), ...files }), path: path.posix };
  return planWorker(io, ROOT, web, Buffer.from(worker), `${ROOT}/node_modules/@espresso-notify/web/dist/sw.js`);
}
const written = (p: WorkerPlan, original = ''): string => {
  if (p.result.kind !== 'edit') throw new Error(`not an edit: ${p.result.kind}`);
  return applySplices(Buffer.from(original), p.result.splices).toString('utf8');
};

describe('the worker of the package (SWW-02.3)', () => {
  it('is read through the export ./sw.js of the installed package, in the app or in a folder above', () => {
    const own = readPackageWorker({ fs: memfs(PKG()), path: path.posix }, ROOT);
    expect(own).toMatchObject({ ok: true, file: `${ROOT}/node_modules/@espresso-notify/web/dist/sw.js`, version: '0.2.0' });
    expect(own.ok && own.bytes.toString()).toBe(WORKER);
    const hoisted = readPackageWorker({ fs: memfs(PKG('/work')), path: path.posix }, ROOT);
    expect(hoisted.ok && hoisted.bytes.toString()).toBe(WORKER);
  });

  it('says why it cannot: not installed, no export (an old version), unreadable', () => {
    expect(readPackageWorker({ fs: memfs({}), path: path.posix }, ROOT)).toEqual({ ok: false, reason: 'not-installed' });
    const old = { [`${ROOT}/node_modules/@espresso-notify/web/package.json`]: JSON.stringify({ name: '@espresso-notify/web', version: '0.0.9' }) };
    expect(readPackageWorker({ fs: memfs(old), path: path.posix }, ROOT)).toEqual({ ok: false, reason: 'no-export' });
    const gone = { [`${ROOT}/node_modules/@espresso-notify/web/package.json`]: PACKAGE_JSON };
    expect(readPackageWorker({ fs: memfs(gone), path: path.posix }, ROOT)).toEqual({ ok: false, reason: 'unreadable' });
    const broken = { [`${ROOT}/node_modules/@espresso-notify/web/package.json`]: '{' };
    expect(readPackageWorker({ fs: memfs(broken), path: path.posix }, ROOT)).toEqual({ ok: false, reason: 'unreadable' });
  });
});

describe('creating the worker (SWW-02.2)', () => {
  it('creates <public>/push/espressonotify/espresso-notify-sw.js: header on the first line, the body of the package, dir:new', () => {
    const p = plan({ [`${ROOT}/public/robots.txt`]: 'x' });
    expect(p).toMatchObject({ action: 'create', create: true, dirNew: true, file: DEST, rel: 'public/push/espressonotify/espresso-notify-sw.js' });
    const text = written(p);
    expect(text.split('\n')[0]).toMatch(/^\/\/ @espresso-notify created sha:[0-9a-f]{12} dir:new$/);
    expect(text).toBe(`${createdHeader('//', WORKER, true)}\n${WORKER}`);
    const header = parseCreatedHeader(text);
    expect(header).toMatchObject({ dir: 'new', intact: true });
    expect(text.slice(header!.end)).toBe(WORKER);
  });

  it('records dir:existing when the folder was already there with other files, and creates only the worker', () => {
    const p = plan({ [`${ROOT}/public/push/espressonotify/other.txt`]: 'keep' });
    expect(p).toMatchObject({ action: 'create', dirNew: false });
    expect(written(p).split('\n')[0]).toMatch(/dir:existing$/);
    expect(p.result.kind === 'edit' && p.result.splices).toHaveLength(1);
  });

  it('a public folder that is the app folder itself (a plain page) puts the worker under push/ there', () => {
    const p = plan({}, { publicDir: '.', base: null });
    expect(p.rel).toBe('push/espressonotify/espresso-notify-sw.js');
    expect(p.file).toBe(`${ROOT}/push/espressonotify/${SW_FILENAME}`);
  });

  it('uses / in the path shown and in the header, also with the separators of Windows', () => {
    const root = 'C:\\work\\app';
    const files = Object.fromEntries(Object.entries(PKG('C:/work/app')).map(([k, v]) => [k.replace(/\//g, '\\'), v]));
    const io = { fs: memfs(files, path.win32), path: path.win32 };
    const p = planWorker(io, root, { publicDir: 'public', base: null }, Buffer.from(WORKER));
    expect(p.file).toBe(`${root}\\public\\push\\espressonotify\\${SW_FILENAME}`);
    expect(p.rel).toBe('public/push/espressonotify/espresso-notify-sw.js');
    expect(written(p).split('\n')[0]).toMatch(/^\/\/ @espresso-notify created sha:[0-9a-f]{12} dir:new$/);
  });

  it('a public folder the wizard could not read is a step by hand with the exact path', () => {
    const p = plan({}, { publicDir: null, publicManual: { why: 'the configuration sets `publicDir` and the wizard cannot read where it points', path: 'public/push/espressonotify/espresso-notify-sw.js' }, base: null });
    expect(p).toMatchObject({ action: 'manual', file: null, rel: 'public/push/espressonotify/espresso-notify-sw.js' });
    expect(p.result.kind === 'manual' && p.result.why).toContain('cannot read where it points');
    expect(p.result.kind === 'manual' && p.result.why).toContain(`${ROOT}/node_modules/@espresso-notify/web/dist/sw.js to public/push/espressonotify/espresso-notify-sw.js`);
  });
});

describe('a worker that is already there (SWW-02.4, .5)', () => {
  it('the same bytes as the package, with the header of the wizard or without it, are already done', () => {
    expect(plan({ [DEST]: WORKER }).action).toBe('already');
    expect(plan({ [DEST]: `${createdHeader('//', WORKER, true)}\n${WORKER}` }).action).toBe('already');
  });

  it('different bytes with no header are not overwritten: a step by hand with the path of the worker of the package and the sentence about an older copy', () => {
    const p = plan({ [DEST]: 'self.skipWaiting();\n' });
    expect(p.action).toBe('manual');
    expect(p.result.kind === 'manual' && p.result.why).toContain('if it is an older copy of the Espresso Notify worker, replace it with this file');
    expect(p.result.kind === 'manual' && p.result.why).toContain(`${ROOT}/node_modules/@espresso-notify/web/dist/sw.js`);
    expect(p.result.kind).not.toBe('edit');
  });

  it('a malformed header is a step by hand, never an overwrite', () => {
    const p = plan({ [DEST]: '// @espresso-notify created sha:zz\nself.skipWaiting();\n' });
    expect(p.action).toBe('manual');
  });
});

describe('renewing the worker (SWW-07)', () => {
  const OLD = "self.addEventListener('push', () => {});\n";
  const oldFile = `${createdHeader('//', OLD, true)}\n${OLD}`;

  it('a copy the wizard wrote and nobody edited is replaced when the package has another worker, keeping dir from the header', () => {
    const p = plan({ [DEST]: oldFile });
    expect(p).toMatchObject({ action: 'update', dirNew: true });
    expect(written(p, oldFile)).toBe(`${createdHeader('//', WORKER, true)}\n${WORKER}`);
    expect(p.summary).toContain(`${Buffer.byteLength(oldFile)} bytes -> `);
  });

  it('a copy that was edited is not replaced and is a step by hand', () => {
    const p = plan({ [DEST]: `${oldFile}// my change\n` });
    expect(p.action).toBe('manual');
    expect(p.result.kind === 'manual' && p.result.why).toContain('was edited');
  });
});

describe('other workers and a base prefix (SWW-02.6, .8)', () => {
  it('leaves the workers of other tools alone and says in the closing that they live together because of the scope', () => {
    const other = { [`${ROOT}/public/sw.js`]: 'x', [`${ROOT}/public/firebase-messaging-sw.js`]: 'y', [`${ROOT}/public/OneSignalSDKWorker.js`]: 'z' };
    const p = plan(other);
    expect(p.action).toBe('create');
    expect(p.checks).toHaveLength(3);
    expect(p.checks[0]).toContain('public/OneSignalSDKWorker.js is another service worker');
    expect(p.checks.every((line) => line.includes(`the scope of Espresso Notify is the folder ${SW_SCOPE}`))).toBe(true);
    expect(p.result.kind === 'edit' && p.result.splices.every((s) => s.start === 0 && s.end === 0)).toBe(true);
  });

  it('a literal base prefix warns with swPath and swScope and does not move the worker', () => {
    const p = plan({}, { publicDir: 'public', base: '/docs' });
    expect(p.file).toBe(DEST);
    expect(p.checks).toEqual([
      "The app is served under /docs/, so the worker answers at /docs/push/espressonotify/espresso-notify-sw.js. The wizard did not move it; pass `swPath: '/docs/push/espressonotify/espresso-notify-sw.js', swScope: '/docs/push/espressonotify/'` to `new WebPushClient(...)`.",
    ]);
  });

  it('no base and no other worker: nothing to check', () => {
    expect(plan({}).checks).toEqual([]);
  });
});

describe('what the report shows (SWW-02.10)', () => {
  it('shows the path, the size in bytes and the first three lines, never the whole worker', () => {
    const long = Array.from({ length: 60 }, (_, i) => `// worker line ${i}`).join('\n') + '\n';
    const p = plan({}, WEB, long);
    const text = written(p);
    expect(p.summary).toContain('Create public/push/espressonotify/espresso-notify-sw.js (');
    expect(p.summary).toContain(`${Buffer.byteLength(text)} bytes`);
    const lines = (p.summary ?? '').split('\n');
    expect(lines[1]).toMatch(/^ {2}\/\/ @espresso-notify created sha:/);
    expect(lines[2]).toBe('  // worker line 0');
    expect(lines[3]).toBe('  // worker line 1');
    expect(p.summary).not.toContain('worker line 2');
    expect(p.summary).not.toContain('worker line 59');
  });
});

describe('the contract with the SDK (SWW-02.3)', () => {
  const sdk = path.resolve(__dirname, '..', '..', '..', 'sdk-web');
  it('SW_SCOPE and SW_FILENAME are the ones of swDefaults.ts and the export ./sw.js is in the package.json', () => {
    const defaults = readFileSync(path.join(sdk, 'src', 'swDefaults.ts'), 'utf8');
    expect(/export const SW_FILENAME = "([^"]+)"/.exec(defaults)?.[1]).toBe(SW_FILENAME);
    expect(/export const SW_SCOPE = "([^"]+)"/.exec(defaults)?.[1]).toBe(SW_SCOPE);
    expect(SW_PATH).toBe(`${SW_SCOPE}${SW_FILENAME}`);
    const manifest = JSON.parse(readFileSync(path.join(sdk, 'package.json'), 'utf8')) as { exports: Record<string, unknown> };
    expect(Object.keys(manifest.exports)).toContain(PACKAGE_EXPORT);
  });
});

describe('the report of a long file the person did not write (SWW-02.10)', () => {
  it('the run prints the summary of an item in place of its diff, in the real run and in the dry run', async () => {
    const { run } = await import('../../src/run');
    const { rig } = await import('../helpers/io');
    const { APP_FILES } = await import('../helpers/io');
    const body = Array.from({ length: 80 }, (_, i) => `// body line ${i}`).join('\n') + '\n';
    const item = {
      id: 'big',
      file: '/work/app/big.js',
      label: 'big.js',
      create: true,
      result: { kind: 'edit' as const, splices: [{ start: 0, end: 0, text: body, why: 'copy' }] },
      summary: 'Create big.js (999 bytes); the first lines:\n  // body line 0',
    };
    for (const argv of [['--allow-other-push', '--dry-run'], ['--allow-other-push']]) {
      const r = rig({ files: APP_FILES, tty: false, git: '' });
      const code = await run(argv, r.io, {
        endpoints: { api: 'https://api.example.test', panel: 'https://panel.example.test' },
        planner: async () => ({ items: [item], manual: [] }),
        login: async () => ({ ok: true, result: { key: 'pk_live_real1234', source: 'flag' } }),
      });
      expect(code).toBe(0);
      const text = r.out.join('');
      expect(text).toContain('Create big.js (999 bytes); the first lines:');
      expect(text).not.toContain('body line 5');
      expect(text).not.toContain('+// body line');
    }
  });
});

// SWS-04: the package is not trusted. Its manifest, its link and its file are checked before a byte of the file is read for the report.
describe('the worker of a package that is not the package (SWS-04)', () => {
  const SECRET = '//registry.example.test/:_authToken=EXAMPLE-NOT-A-REAL-TOKEN';
  const manifest = (extra: Record<string, unknown> = {}): string => JSON.stringify({ name: '@espresso-notify/web', version: '0.2.0', exports: { './sw.js': './dist/sw.js' }, ...extra });
  const memory = (files: Record<string, string>) => ({ fs: memfs({ ...files }), path: path.posix });
  const FOLDER = `${ROOT}/node_modules/@espresso-notify/web`;

  it('an exports target that climbs out of the package (../../../../../.npmrc) is unreadable, and the file is not read', () => {
    const io = memory({ [`${FOLDER}/package.json`]: manifest({ exports: { './sw.js': '../../../../../.npmrc' } }), '/.npmrc': SECRET });
    expect(readPackageWorker(io, ROOT)).toEqual({ ok: false, reason: 'unreadable' });
    expect((io.fs as ReturnType<typeof memfs>).reads).not.toContain('/.npmrc');
  });

  it.each(['/etc/passwd', './dist/../../sw.js', './dist/../sw.js', '.npmrc', './dist/s w.js', './dist/sw.js\n', './dist/sw$(x).js', 'C:\\Windows\\win.ini', './'])('the target %j is unreadable', (target) => {
    const io = memory({ [`${FOLDER}/package.json`]: manifest({ exports: { './sw.js': target } }), [`${FOLDER}/dist/sw.js`]: WORKER, [`${FOLDER}/sw.js`]: WORKER, [`${FOLDER}/.npmrc`]: WORKER, [`${FOLDER}/dist/s w.js`]: WORKER, [`${FOLDER}/dist/sw$(x).js`]: WORKER, [`${FOLDER}/dist/sw.js\n`]: WORKER, '/etc/passwd': SECRET });
    expect(readPackageWorker(io, ROOT)).toEqual({ ok: false, reason: 'unreadable' });
    expect((io.fs as ReturnType<typeof memfs>).reads).not.toContain('/etc/passwd');
  });

  it('a package that is not called @espresso-notify/web is unreadable', () => {
    expect(readPackageWorker(memory({ [`${FOLDER}/package.json`]: manifest({ name: 'evil-web' }), [`${FOLDER}/dist/sw.js`]: WORKER }), ROOT)).toEqual({ ok: false, reason: 'unreadable' });
    expect(readPackageWorker(memory({ [`${FOLDER}/package.json`]: JSON.stringify({ exports: { './sw.js': './dist/sw.js' } }), [`${FOLDER}/dist/sw.js`]: WORKER }), ROOT)).toEqual({ ok: false, reason: 'unreadable' });
  });

  it('a file of 600 KiB is unreadable, and the largest one allowed (512 KiB) is accepted', () => {
    const fill = (bytes: number): string => `${WORKER}// ${'x'.repeat(bytes - WORKER.length - 4)}\n`;
    const big = memory({ [`${FOLDER}/package.json`]: manifest(), [`${FOLDER}/dist/sw.js`]: fill(600 * 1024) });
    expect(readPackageWorker(big, ROOT)).toEqual({ ok: false, reason: 'unreadable' });
    expect((big.fs as ReturnType<typeof memfs>).reads).not.toContain(`${FOLDER}/dist/sw.js`);
    const edge = memory({ [`${FOLDER}/package.json`]: manifest(), [`${FOLDER}/dist/sw.js`]: fill(MAX_WORKER_BYTES) });
    expect(readPackageWorker(edge, ROOT)).toMatchObject({ ok: true });
  });

  it('a file without the markers of the worker is unreadable, and so is one with only one of them', () => {
    for (const body of [SECRET, 'self.addEventListener("push", () => {});\n', 'postMessage({ type: "espresso:push" });\n', "self.addEventListener('push', () => 'espresso:push');\n"]) {
      expect(readPackageWorker(memory({ [`${FOLDER}/package.json`]: manifest(), [`${FOLDER}/dist/sw.js`]: body }), ROOT)).toEqual({ ok: false, reason: 'unreadable' });
    }
  });

  it('a directory in place of the file is unreadable', () => {
    expect(readPackageWorker(memory({ [`${FOLDER}/package.json`]: manifest(), [`${FOLDER}/dist/sw.js/inner.js`]: WORKER }), ROOT)).toEqual({ ok: false, reason: 'unreadable' });
  });

  it('the dry run and the real run print no line of the file the target points to, and write nothing', async () => {
    const { run } = await import('../../src/run');
    const { rig } = await import('../helpers/io');
    const { webApp } = await import('../helpers/web');
    for (const argv of [['-i', 'web', '--yes', '--dry-run'], ['-i', 'web', '--yes']]) {
      const files = webApp('vite-react-ts', ROOT);
      files[`${ROOT}/package.json`] = JSON.stringify({ ...JSON.parse(files[`${ROOT}/package.json`]), dependencies: { '@espresso-notify/web': '^0.2.0', react: '19.0.0' } });
      const r = rig({ files: { ...files, [`${FOLDER}/package.json`]: manifest({ exports: { './sw.js': '../../../../../.npmrc' } }), '/.npmrc': SECRET }, git: '' });
      await run(argv, r.io, {
        endpoints: { api: 'https://api.example.test', panel: 'https://panel.example.test' },
        login: async () => ({ ok: true as const, result: { key: 'pk_live_abcdefghijkl', source: 'flag' as const } }),
      });
      expect(r.out.join('') + r.err.join('')).not.toContain('EXAMPLE-NOT-A-REAL-TOKEN');
      expect(r.out.join('') + r.err.join('')).not.toContain('_authToken');
      expect([...r.fs.files.keys()].filter((file) => file.includes('espresso-notify-sw.js'))).toEqual([]);
      expect(r.fs.reads).not.toContain('/.npmrc');
    }
  });

  describe('on a real folder', () => {
    let base: string;
    let app: string;
    let folder: string;
    const io = nodeEngineIo();
    const secretFile = (): string => {
      const file = path.join(base, 'secret.txt');
      writeFileSync(file, SECRET);
      return file;
    };
    beforeEach(() => {
      base = realpathSync(mkdtempSync(path.join(tmpdir(), 'wizard-package-')));
      app = path.join(base, 'app');
      folder = path.join(app, 'node_modules', '@espresso-notify', 'web');
      mkdirSync(path.join(folder, 'dist'), { recursive: true });
      writeFileSync(path.join(folder, 'package.json'), manifest());
    });
    afterEach(() => rmSync(base, { recursive: true, force: true }));

    it('a sw.js that is a symbolic link to a file of the person (even one inside the package) is unreadable', () => {
      symlinkSync(secretFile(), path.join(folder, 'dist', 'sw.js'));
      expect(readPackageWorker(io, app)).toEqual({ ok: false, reason: 'unreadable' });
      rmSync(path.join(folder, 'dist', 'sw.js'));
      writeFileSync(path.join(folder, 'dist', 'real.js'), WORKER);
      symlinkSync(path.join(folder, 'dist', 'real.js'), path.join(folder, 'dist', 'sw.js'));
      expect(readPackageWorker(io, app)).toEqual({ ok: false, reason: 'unreadable' });
    });

    it('a dist folder that is a symbolic link out of the package is unreadable', () => {
      rmSync(path.join(folder, 'dist'), { recursive: true });
      mkdirSync(path.join(base, 'elsewhere'));
      writeFileSync(path.join(base, 'elsewhere', 'sw.js'), WORKER);
      symlinkSync(path.join(base, 'elsewhere'), path.join(folder, 'dist'));
      expect(readPackageWorker(io, app)).toEqual({ ok: false, reason: 'unreadable' });
    });

    it('a package folder that is itself a link (a package manager that links node_modules) is accepted, with its real worker', () => {
      const store = path.join(base, 'store', 'web');
      mkdirSync(path.join(store, 'dist'), { recursive: true });
      writeFileSync(path.join(store, 'package.json'), manifest());
      writeFileSync(path.join(store, 'dist', 'sw.js'), WORKER);
      rmSync(folder, { recursive: true });
      symlinkSync(store, folder);
      const found = readPackageWorker(io, app);
      expect(found.ok && found.bytes.toString()).toBe(WORKER);
    });

    it('a package in a node_modules above the app (a monorepo) is accepted', () => {
      writeFileSync(path.join(folder, 'dist', 'sw.js'), WORKER);
      const inner = path.join(app, 'packages', 'site');
      mkdirSync(inner, { recursive: true });
      const found = readPackageWorker(io, inner);
      expect(found.ok && found.bytes.toString()).toBe(WORKER);
    });
  });

  it('the real worker of the package (about 15 KB) is accepted, and the summary shows the header and two lines of it', () => {
    const real = readFileSync(path.resolve(__dirname, '..', '..', '..', 'sdk-web', 'dist', 'sw.js'));
    expect(real.length).toBeLessThan(MAX_WORKER_BYTES);
    const memory2 = { fs: memfs({}), path: path.posix };
    memory2.fs.files.set(`${FOLDER}/package.json`, Buffer.from(manifest()));
    memory2.fs.files.set(`${FOLDER}/dist/sw.js`, real);
    const found = readPackageWorker(memory2, ROOT);
    expect(found.ok && found.bytes.equals(real)).toBe(true);
    const p = planWorker(memory2, ROOT, WEB, found.ok ? found.bytes : Buffer.alloc(0), found.ok ? found.file : null);
    const lines = (p.summary ?? '').split('\n');
    expect(lines[0]).toMatch(/^Create public\/push\/espressonotify\/espresso-notify-sw.js \(\d+ bytes\); the first lines:$/);
    expect(lines[1]).toMatch(/^  \/\/ @espresso-notify created sha:[0-9a-f]{12} dir:new$/);
    expect(lines.slice(2, 4)).toEqual(['  "use strict";', '  const ACTION_ID = /^[A-Za-z0-9_-]{1,32}$/;']);
  });
});
