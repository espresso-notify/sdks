// feature: platform.installer
// SWW-03.1, .2, .7 to .10: the module of the client, the client component of Next.js and the plugin of Nuxt, planned as files the wizard creates.
import path from 'node:path';
import ts from 'typescript';
import vm from 'node:vm';
import { keyProblem } from '../../src/args';
import { MARK_TEXT } from '../../src/engine/insert';
import { createdHeader } from '../helpers/v020';
import { applySplices } from '../../src/engine/splice';
import { clientBody, clientContent, clientFolder, componentBody, planClientFile, planNextComponent, planNuxtPlugin, pluginBody, buttonSnippet, type ClientPlan, type Language } from '../../src/web/client-module';
import { memfs } from '../helpers/memfs';
import { VARIANT_NAMES, variantOf } from '../helpers/variants';
import { WEB_TEMPLATES, webApp } from '../helpers/web';

const ROOT = '/work/app';
const KEY = 'pk_live_abcdefghijkl';
const OTHER = 'pk_live_zzzzzzzzzzzz';
const io = (files: Record<string, string>) => ({ fs: memfs(files), path: path.posix });
const plan = (files: Record<string, string>, language: Language = 'ts', extra: { key?: string; probe?: boolean; givenKey?: string } = {}): ClientPlan =>
  planClientFile(io(files), ROOT, { language, key: KEY, ...extra });
const text = (p: { result: { kind: string } }, original = ''): string => {
  const result = p.result as { kind: string; splices?: Parameters<typeof applySplices>[1] };
  if (result.kind !== 'edit') throw new Error(`not an edit: ${result.kind}`);
  return applySplices(Buffer.from(original), result.splices!).toString('utf8');
};

describe('the module of the client (SWW-03.1, .2)', () => {
  it.each(['ts', 'js'] as const)('%s: only the template, no header (WNM-03); the key is inline, nothing else is read from the environment', (language) => {
    const p = plan({ [`${ROOT}/package.json`]: '{}' }, language);
    expect(p).toMatchObject({ create: true, dirNew: true, rel: `lib/espresso-notify.${language}` });
    const content = text(p);
    expect(content).toBe(clientBody(KEY, language));
    expect(content).toBe(clientContent(KEY, language));
    expect(MARK_TEXT.test(content)).toBe(false);
    expect(content).toContain(`export const ESPRESSO_PUBLIC_KEY = '${KEY}';`);
    expect(content).toContain('export const push = new WebPushClient({ projectId: ESPRESSO_PUBLIC_KEY });');
    expect(content).not.toMatch(/process\.env|import\.meta\.env|\.env\b/);
    expect(content).not.toMatch(/sk_(live|test)_/);
    expect(content.includes('SubscribeResult')).toBe(language === 'ts');
  });

  it('the same template when the folder was there', () => {
    const p = plan({ [`${ROOT}/src/lib/util.ts`]: 'export {}' });
    expect(p).toMatchObject({ create: true, dirNew: false, rel: 'src/lib/espresso-notify.ts' });
    expect(text(p)).toBe(clientBody(KEY, 'ts'));
  });

  it.each([
    ['src/lib and lib: src/lib first', ['src/lib/a.ts', 'lib/a.ts', 'src/utils/a.ts'], 'src/lib'],
    ['lib', ['lib/a.ts', 'utils/a.ts', 'src/a.ts'], 'lib'],
    ['src/utils', ['src/utils/a.ts', 'utils/a.ts'], 'src/utils'],
    ['utils', ['utils/a.ts', 'src/a.ts'], 'utils'],
    ['src', ['src/main.ts'], 'src'],
    ['none: lib is created', ['package.json'], 'lib'],
  ])('the folder: %s', (_name, files, expected) => {
    const found = clientFolder(io(Object.fromEntries(files.map((f) => [`${ROOT}/${f}`, 'x']))), ROOT);
    expect(found.folder).toBe(`${ROOT}/${expected}`);
    expect(found.dirNew).toBe(expected === 'lib' && !files.includes('lib/a.ts'));
  });

  it('a name with a different case still finds the folder', () => {
    expect(clientFolder(io({ [`${ROOT}/SRC/Lib/a.ts`]: 'x' }), ROOT).folder).toBe(`${ROOT}/SRC/Lib`);
  });
});

describe('a module that already exists (SWW-03.8)', () => {
  const FILE = `${ROOT}/src/lib/espresso-notify.ts`;

  it('a module the wizard did not write is not touched: a step by hand with the module to write', () => {
    const p = plan({ [FILE]: "export const push = 1;\n" });
    expect(p.result.kind).toBe('manual');
    expect(p.result).toMatchObject({ file: FILE });
    expect((p.result as { snippet: string }).snippet).toContain(KEY);
  });

  it('written by the wizard with the key of this project: already', () => {
    expect(plan({ [FILE]: clientContent(KEY, 'ts') }).result.kind).toBe('already');
    const old = `${createdHeader('//', clientBody(KEY, 'ts'), false)}\n${clientBody(KEY, 'ts')}`;
    expect(plan({ [FILE]: old }).result.kind).toBe('already');
  });

  it('written by the wizard for another project: only the key literal changes (WNM-07)', () => {
    const old = clientBody(OTHER, 'ts');
    const p = plan({ [FILE]: old });
    expect(text(p, old)).toBe(clientBody(KEY, 'ts'));
    const marked = `${createdHeader('//', clientBody(OTHER, 'ts'), false)}\n${clientBody(OTHER, 'ts')}`;
    expect(text(plan({ [FILE]: marked }), marked)).toBe(marked.replace(OTHER, KEY));
  });

  it('the probe counts any key as done and says when it is not the one given', () => {
    const files = { [FILE]: clientContent(OTHER, 'ts') };
    expect(plan(files, 'ts', { probe: true }).result.kind).toBe('already');
    expect(plan(files, 'ts', { probe: true, givenKey: KEY })).toMatchObject({ differs: true });
    expect(plan(files, 'ts', { probe: true, givenKey: OTHER }).differs).toBeUndefined();
  });

  it('edited after the wizard wrote it: a step by hand, no byte written', () => {
    const edited = `${clientContent(OTHER, 'ts')}// mine\n`;
    expect(plan({ [FILE]: edited }).result.kind).toBe('manual');
  });

  it('a secret key is refused before anything is planned, and nothing goes to .env', () => {
    expect(keyProblem('sk_live_abcdefghijkl')).not.toBeNull();
    const p = plan({});
    expect(p.file.endsWith('.env')).toBe(false);
  });
});

describe('the client component of Next.js and the plugin of Nuxt (SWW-03.4, .5)', () => {
  it('EspressoNotify.tsx: use client, nothing drawn, the module imported', () => {
    const p = planNextComponent(io({}), ROOT, `${ROOT}/src/lib`, 'ts');
    expect(p).toMatchObject({ create: true, rel: 'src/lib/EspressoNotify.tsx' });
    const content = text(p);
    expect(content).toBe(componentBody());
    expect(componentBody().startsWith("'use client';")).toBe(true);
    expect(componentBody()).toContain("import './espresso-notify';");
    expect(planNextComponent(io({}), ROOT, `${ROOT}/lib`, 'js').rel).toBe('lib/EspressoNotify.jsx');
  });

  it('plugins/espresso-notify.client.ts imports the module and is not an edit of a file the person has', () => {
    const p = planNuxtPlugin(io({ [`${ROOT}/nuxt.config.ts`]: 'export default {}' }), ROOT, `${ROOT}/lib/espresso-notify.ts`, 'ts');
    expect(p).toMatchObject({ create: true, rel: 'plugins/espresso-notify.client.ts' });
    expect(text(p)).toContain("import '../lib/espresso-notify';");
    expect(text(p)).toContain(pluginBody('../lib/espresso-notify'));
    const nuxt4 = planNuxtPlugin(io({ [`${ROOT}/app/app.vue`]: '<template/>' }), ROOT, `${ROOT}/lib/espresso-notify.ts`, 'ts');
    expect(nuxt4.rel).toBe('app/plugins/espresso-notify.client.ts');
    expect(text(nuxt4)).toContain("import '../../lib/espresso-notify';");
  });

  it('a file of the same name that the person has is not touched; one the wizard wrote is already done', () => {
    const own = `${ROOT}/plugins/espresso-notify.client.ts`;
    expect(planNuxtPlugin(io({ [own]: 'export default 1;\n' }), ROOT, `${ROOT}/lib/espresso-notify.ts`, 'ts').result.kind).toBe('manual');
    const made = text(planNuxtPlugin(io({}), ROOT, `${ROOT}/lib/espresso-notify.ts`, 'ts'));
    expect(planNuxtPlugin(io({ [own]: made }), ROOT, `${ROOT}/lib/espresso-notify.ts`, 'ts').result.kind).toBe('already');
    expect(planNuxtPlugin(io({ [own]: `${made}// mine\n` }), ROOT, `${ROOT}/lib/espresso-notify.ts`, 'ts').result.kind).toBe('manual');
    const old = `${createdHeader('//', made, true)}\n${made}`;
    expect(planNuxtPlugin(io({ [own]: old }), ROOT, `${ROOT}/lib/espresso-notify.ts`, 'ts').result.kind).toBe('already');
  });

  it('the button in the form of the framework', () => {
    expect(buttonSnippet({ framework: 'next' })).toBe('<button onClick={() => enableNotifications()}>Enable notifications</button>');
    expect(buttonSnippet({ framework: 'nuxt' })).toContain('@click="enableNotifications()"');
    expect(buttonSnippet({ framework: 'sveltekit' })).toContain('on:click');
  });
});

/** Runs the module in a sandbox with a fake package and a fake window. */
function runModule(language: Language, opts: { permission: string; window: boolean; fail?: boolean }) {
  const calls: string[] = [];
  const source = clientBody(KEY, language);
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  class WebPushClient {
    constructor(public options: { projectId: string }) {
      calls.push(`new ${options.projectId}`);
    }
    getPermissionState() {
      return opts.permission;
    }
    async trySubscribe() {
      calls.push('trySubscribe');
      if (opts.fail) throw new Error('boom');
      return { ok: true };
    }
  }
  const exports: Record<string, unknown> = {};
  const sandbox = { exports, Error, require: () => ({ WebPushClient }), ...(opts.window ? { window: {} } : {}) };
  vm.runInNewContext(js, sandbox);
  return { calls, exports };
}

describe('subscribing (SWW-03.2, .7)', () => {
  it.each(['ts', 'js'] as const)('%s: trySubscribe runs on load only when the permission is already granted', (language) => {
    expect(runModule(language, { permission: 'granted', window: true }).calls).toEqual([`new ${KEY}`, 'trySubscribe']);
    expect(runModule(language, { permission: 'default', window: true }).calls).toEqual([`new ${KEY}`]);
    expect(runModule(language, { permission: 'denied', window: true }).calls).toEqual([`new ${KEY}`]);
    expect(runModule(language, { permission: 'granted', window: false }).calls).toEqual([`new ${KEY}`]);
  });

  it('the only other call is the one of enableNotifications, which gives back the result and never throws', async () => {
    const lines = clientBody(KEY, 'ts').split('\n').filter((line) => line.includes('trySubscribe('));
    expect(lines).toHaveLength(2);
    const ok = runModule('ts', { permission: 'default', window: true });
    expect(await (ok.exports.enableNotifications as () => Promise<unknown>)()).toEqual({ ok: true });
    const bad = runModule('js', { permission: 'default', window: true, fail: true });
    expect(await (bad.exports.enableNotifications as () => Promise<unknown>)()).toEqual({ ok: false, reason: 'server_error', message: 'boom' });
  });
});

describe('the module compiles against the types of the SDK (SWW-03.2)', () => {
  const REPO = path.resolve(__dirname, '..', '..', '..');
  it('tsc --noEmit on the TypeScript module, the component and the plugin', () => {
    const files: Record<string, string> = {
      [`${ROOT}/lib/espresso-notify.ts`]: clientBody(KEY, 'ts'),
      [`${ROOT}/lib/EspressoNotify.tsx`]: componentBody(),
      [`${ROOT}/plugins/espresso-notify.client.ts`]: `declare function defineNuxtPlugin(plugin: () => void): unknown;\n${pluginBody('../lib/espresso-notify')}`,
    };
    const options: ts.CompilerOptions = {
      noEmit: true,
      strict: true,
      skipLibCheck: true,
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      jsx: ts.JsxEmit.ReactJSX,
      lib: ['lib.es2022.d.ts', 'lib.dom.d.ts'],
      types: [],
      baseUrl: REPO,
      paths: { '@espresso-notify/web': ['sdk-web/src/index.ts'] },
    };
    const host = ts.createCompilerHost(options);
    const read = host.readFile.bind(host);
    const exists = host.fileExists.bind(host);
    host.fileExists = (file) => file in files || exists(file);
    host.readFile = (file) => files[file] ?? read(file);
    const original = host.getSourceFile.bind(host);
    host.getSourceFile = (file, languageVersion, onError) => (file in files ? ts.createSourceFile(file, files[file], languageVersion) : original(file, languageVersion, onError));
    const program = ts.createProgram(Object.keys(files), options, host);
    const diagnostics = [...program.getSyntacticDiagnostics(), ...program.getSemanticDiagnostics()].filter((d) => d.file && d.file.fileName.startsWith(ROOT));
    expect(diagnostics.map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'))).toEqual([]);
  });
});

describe('applying twice changes nothing, on every template and every mechanical variant', () => {
  it.each(WEB_TEMPLATES)('%s', (template) => {
    const language: Language = template.includes('ts') || template === 'angular' || template === 'nuxt' || template === 'next-app' ? 'ts' : 'js';
    for (const variant of ['plain', ...VARIANT_NAMES] as const) {
      const files = webApp(template, ROOT);
      const first = planClientFile(io(files), ROOT, { language, key: KEY });
      expect(first.result.kind).toBe('edit');
      const created = variantOf(text(first), variant);
      const again = planClientFile(io({ ...files, [first.file]: created }), ROOT, { language, key: KEY });
      expect(again.result.kind).toBe('already');
      const probe = planClientFile(io({ ...files, [first.file]: created }), ROOT, { language, key: 'pk_live_placeholder', probe: true });
      expect(probe.result.kind).toBe('already');
    }
  });
});

describe('an existing module of the client is read under the cap (SWF-10.4)', () => {
  const big = `// @espresso-notify\n${'// x\n'.repeat(Math.ceil((1024 * 1024) / 5))}`;
  it('a module over 1 MiB, with a NUL byte or not UTF-8 is a step by hand, never edited', () => {
    for (const bytes of [Buffer.from(big), Buffer.from([0x61, 0x00, 0x62]), Buffer.from([0x61, 0xff, 0xfe, 0x62])]) {
      const fsx = memfs({ [`${ROOT}/package.json`]: '{}' });
      fsx.files.set(`${ROOT}/lib/espresso-notify.ts`, bytes);
      const planned = planClientFile({ fs: fsx, path: path.posix }, ROOT, { language: 'ts', key: KEY });
      expect(planned.create).toBe(false);
      expect(planned.result).toMatchObject({ kind: 'manual', why: expect.stringContaining('could not be read') });
    }
  });
});
