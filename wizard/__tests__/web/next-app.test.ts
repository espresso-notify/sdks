// feature: platform.installer
// SWW-03.4, .6, .10 and SWW-05.1: `<EspressoNotify />` as the first child of the <body> of the layout of the Next.js App Router, and the way back.
import path from 'node:path';
import ts from 'typescript';
import { MARK_TEXT } from '../../src/engine/insert';
import { markHash, stripMarkLines } from '../../src/engine/marks';
import { undoBlocks } from '../helpers/entry-plan';
import { applySplices } from '../../src/engine/splice';
import { clientBody, componentBody } from '../../src/web/client-module';
import { planNextLayout, type NextLayoutPlan } from '../../src/web/next-app';
import { memfs } from '../helpers/memfs';
import { VARIANT_NAMES, variantOf } from '../helpers/variants';
import { webApp } from '../helpers/web';

const ROOT = '/work/app';
const plan = (files: Record<string, string>, layout = 'app/layout.tsx', component = `${ROOT}/lib/EspressoNotify.tsx`): NextLayoutPlan =>
  planNextLayout({ fs: memfs(files), path: path.posix }, ROOT, layout, component);
const apply = (original: string, p: NextLayoutPlan): string => {
  if (p.result.kind !== 'edit') throw new Error(`not an edit: ${p.result.kind} ${p.result.kind === 'manual' ? p.result.why : ''}`);
  return applySplices(Buffer.from(original), p.result.splices).toString('utf8');
};
const undone = (text: string): string => undoBlocks(text, 'app/layout.tsx');
const LAYOUT = (body: string, head = "import type { Metadata } from 'next';\nimport './globals.css';\n"): string =>
  `${head}\nexport default function RootLayout({ children }: { children: React.ReactNode }) {\n  return (\n    <html lang="en">\n${body}\n    </html>\n  );\n}\n`;
const MULTI = LAYOUT('      <body className="antialiased">\n        {children}\n      </body>');

describe('the component goes in as the first child of the <body> (SWW-03.4)', () => {
  it('a body on several lines: one line after the opening tag, at the indent of the children, and the import after the last import, with no marker comment', () => {
    const files = webApp('next-app', ROOT, { 'app/layout.tsx': MULTI });
    const next = apply(MULTI, plan(files));
    expect(next).toContain(["import './globals.css';", "import { EspressoNotify } from '../lib/EspressoNotify';"].join('\n'));
    expect(next).toMatch(/<body className="antialiased">\n {8}<EspressoNotify \/>\n {8}\{children\}\n/);
    expect(MARK_TEXT.test(next)).toBe(false);
    expect(undone(next)).toBe(MULTI);
  });

  it('the fixture of create-next-app (<body>{children}</body> on one line): the component goes inline right after the opening tag', () => {
    const files = webApp('next-app', ROOT);
    const original = files[`${ROOT}/app/layout.tsx`];
    const next = apply(original, plan(files));
    expect(next).toContain('\n      <body><EspressoNotify />{children}</body>\n');
    expect((next.match(/<EspressoNotify \/>/g) ?? []).length).toBe(1);
    expect(MARK_TEXT.test(next)).toBe(false);
    expect(undone(next)).toBe(original);
  });

  it('with src/ the layout is src/app/layout.tsx and the path to the component follows', () => {
    const files: Record<string, string> = {};
    for (const [name, text] of Object.entries(webApp('next-app', ROOT))) files[name.replace(`${ROOT}/app/`, `${ROOT}/src/app/`)] = text;
    const next = apply(files[`${ROOT}/src/app/layout.tsx`], plan(files, 'src/app/layout.tsx', `${ROOT}/src/lib/EspressoNotify.tsx`));
    expect(next).toContain("import { EspressoNotify } from '../lib/EspressoNotify';");
    expect(undone(next)).toBe(files[`${ROOT}/src/app/layout.tsx`]);
  });

  it('applying again changes nothing, for both shapes of the body', () => {
    for (const layout of [MULTI, webApp('next-app', ROOT)[`${ROOT}/app/layout.tsx`]]) {
      const files = webApp('next-app', ROOT, { 'app/layout.tsx': layout });
      const next = apply(layout, plan(files));
      const again = plan({ ...files, [`${ROOT}/app/layout.tsx`]: next });
      expect(again.result.kind).toBe('already');
    }
  });

  it.each(VARIANT_NAMES)('%s: insert and undo give the bytes back, and a second run is "already"', (variant) => {
    for (const layout of [MULTI, webApp('next-app', ROOT)[`${ROOT}/app/layout.tsx`]]) {
      const original = variantOf(layout, variant);
      const files = webApp('next-app', ROOT, { 'app/layout.tsx': original });
      const p = plan(files);
      expect(p.result.kind).toBe('edit');
      const next = apply(original, p);
      expect(undone(next)).toBe(original);
      expect(plan({ ...files, [`${ROOT}/app/layout.tsx`]: next }).result.kind).toBe('already');
      if (variant === 'crlf') expect(next.replace(/\r\n/g, '')).not.toContain('\n');
    }
  });

  it('the indent of a file with 4 spaces or tabs is the one of the file', () => {
    const four = LAYOUT('        <body>\n            {children}\n        </body>').replace(/^ {4}<html/m, '    <html');
    const next4 = apply(four, plan(webApp('next-app', ROOT, { 'app/layout.tsx': four })));
    expect(next4).toMatch(/<body>\n {12}<EspressoNotify \/>\n/);
    const oneLine = '\t\t<body>{children}</body>';
    const tabs = LAYOUT(oneLine).replace(/^ {4}<html/m, '\t<html').replace(/\n {4}<\/html>/, '\n\t</html>');
    const nextTabs = apply(tabs, plan(webApp('next-app', ROOT, { 'app/layout.tsx': tabs })));
    expect(nextTabs).toContain('\n\t\t<body><EspressoNotify />{children}</body>\n');
    expect(undone(nextTabs)).toBe(tabs);
  });

  it('a component written by hand counts as done (WNM-05); it is the element of the component the wizard creates, so the way back takes it out with that component (WNM-09)', () => {
    const mine = LAYOUT('      <body>\n        <EspressoNotify />\n        {children}\n      </body>', "import { EspressoNotify } from '../lib/EspressoNotify';\n");
    expect(plan(webApp('next-app', ROOT, { 'app/layout.tsx': mine })).result.kind).toBe('already');
    expect(undone(mine)).toBe(LAYOUT('      <body>\n        {children}\n      </body>', ''));
  });

  it('a layout of 0.2.0 (component and import between marks, the one-line body rewritten) reads as done; only the mark lines go (WNM-15)', () => {
    const imp = "import { EspressoNotify } from '../lib/EspressoNotify';";
    const block = '      <body>\n        <EspressoNotify />\n        {children}\n      </body>';
    const was = Buffer.from('      <body>{children}</body>\n').toString('hex');
    const old = LAYOUT(`      {/* @espresso-notify begin web-component sha:${markHash(block)} was:${was} */}\n${block}\n      {/* @espresso-notify end web-component */}`, `import type { Metadata } from 'next';\n// @espresso-notify begin web-import sha:${markHash(imp)}\n${imp}\n// @espresso-notify end web-import\n`);
    expect(plan(webApp('next-app', ROOT, { 'app/layout.tsx': old })).result.kind).toBe('already');
    expect(applySplices(Buffer.from(old), stripMarkLines(old).splices).toString('utf8')).toBe(LAYOUT(block, `import type { Metadata } from 'next';\n${imp}\n`));
  });
});

describe('a <body> that is not safe to edit: no byte, the exact lines and a step by hand (SWW-03.6)', () => {
  const expectManual = (layout: string, why: RegExp, rel = 'app/layout.tsx') => {
    const p = plan(webApp('next-app', ROOT, { [rel]: layout }), rel);
    expect(p.result.kind).toBe('manual');
    const result = p.result as { why: string; snippet: string };
    expect(result.why).toMatch(why);
    expect(result.snippet).toContain("import { EspressoNotify } from '../lib/EspressoNotify';");
    expect(result.snippet).toContain('<EspressoNotify />');
  };

  it('no <body> in the file (it is in a component the layout imports)', () => {
    expectManual(LAYOUT('      <Shell>{children}</Shell>'), /no <body>/);
  });

  it('two <body>', () => {
    expectManual(LAYOUT('      <body>\n        {children}\n      </body>\n      <body>\n        {children}\n      </body>'), /more than one <body>/);
  });

  it('the <body> shares its line with other code', () => {
    expectManual(LAYOUT('      <body>{children}</body> {/* x */}'), /shares its line/);
    expectManual('export default function L({ children }) {\n  return <html><body>{children}</body></html>;\n}\n', /shares its line/);
  });

  it('the first child shares the line of the opening tag', () => {
    expectManual(LAYOUT('      <body className="a" id="b">{children}\n      </body>'), /shares its line/);
  });

  it('a syntax error, a generated file, a file over 1 MiB', () => {
    expectManual('export default function L( {\n', /syntax error/);
    expectManual('// @generated by tool\n' + MULTI, /generated/);
    expectManual(`${MULTI}// ${'a'.repeat(1024 * 1024)}\n`, /1 MiB/);
  });

  it('no layout at all', () => {
    const p = planNextLayout({ fs: memfs({}), path: path.posix }, ROOT, null, `${ROOT}/lib/EspressoNotify.tsx`);
    expect(p.result.kind).toBe('manual');
    expect(p.file).toBeNull();
  });

  it('a component the person changed is not touched by a run, and the way back leaves it (WNM-12)', () => {
    const files = webApp('next-app', ROOT, { 'app/layout.tsx': MULTI });
    const next = apply(MULTI, plan(files)).replace('<EspressoNotify />', '<EspressoNotify debug />');
    expect(plan({ ...files, [`${ROOT}/app/layout.tsx`]: next }).result.kind).toBe('already');
    expect(undone(next)).toContain('<EspressoNotify debug />');
  });
});

describe('the layout compiles with the component in it (SWW-03.4)', () => {
  it('tsc --noEmit on the layout, the component and the module, with the types of the framework stubbed', () => {
    const files = webApp('next-app', ROOT);
    const next = apply(files[`${ROOT}/app/layout.tsx`], plan(files));
    const sources: Record<string, string> = {
      [`${ROOT}/app/layout.tsx`]: next,
      [`${ROOT}/lib/EspressoNotify.tsx`]: componentBody(),
      [`${ROOT}/lib/espresso-notify.ts`]: clientBody('pk_live_abcdefghijkl', 'ts'),
      [`${ROOT}/app/globals.css`]: '',
      [`${ROOT}/env.d.ts`]: [
        "declare module 'next' { export type Metadata = Record<string, unknown>; }",
        "declare module '*.css';",
        'declare namespace React { type ReactNode = unknown; }',
        'declare namespace JSX { type Element = unknown; type ElementType = unknown; interface IntrinsicElements { [name: string]: Record<string, unknown>; } }',
      ].join('\n'),
    };
    const REPO = path.resolve(__dirname, '..', '..', '..');
    const options: ts.CompilerOptions = {
      noEmit: true,
      strict: true,
      skipLibCheck: true,
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      jsx: ts.JsxEmit.Preserve,
      lib: ['lib.es2022.d.ts', 'lib.dom.d.ts'],
      types: [],
      allowArbitraryExtensions: true,
      baseUrl: REPO,
      paths: { '@espresso-notify/web': ['sdk-web/src/index.ts'] },
    };
    const host = ts.createCompilerHost(options);
    const read = host.readFile.bind(host);
    const exists = host.fileExists.bind(host);
    host.fileExists = (file) => file in sources || exists(file);
    host.readFile = (file) => sources[file] ?? read(file);
    const dirExists = host.directoryExists?.bind(host);
    host.directoryExists = (dir) => Object.keys(sources).some((file) => file.startsWith(`${dir}/`)) || (dirExists?.(dir) ?? false);
    const original = host.getSourceFile.bind(host);
    host.getSourceFile = (file, languageVersion, onError) => (file in sources ? ts.createSourceFile(file, sources[file], languageVersion) : original(file, languageVersion, onError));
    const program = ts.createProgram(Object.keys(sources).filter((f) => /\.tsx?$/.test(f)), options, host);
    const diagnostics = [...program.getSyntacticDiagnostics(), ...program.getSemanticDiagnostics()].filter((d) => d.file && d.file.fileName.startsWith(ROOT));
    expect(diagnostics.map((d) => `${d.file?.fileName}: ${ts.flattenDiagnosticMessageText(d.messageText, '\n')}`)).toEqual([]);
  });
});
