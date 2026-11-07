// feature: platform.installer
// SWF-06.3 to .7: the import in app/entry.client of Remix 2 and React Router 7, edited when it exists and created when it does not.
import { parse } from '@babel/parser';
import { parseCreatedHeader } from '../../src/engine/marks';
import { createdEntryClient, planReactEntry, REACT_ROUTER_ENTRY_CLIENT, REMIX_ENTRY_CLIENT } from '../../src/web/react-entry';
import { applyPlan, ROOT, setupApp, undoBlocks } from '../helpers/entry-plan';
import { webFixture } from '../helpers/web';

const planOf = (template: Parameters<typeof setupApp>[0], extra: Parameters<typeof setupApp>[1] = {}) => {
  const app = setupApp(template, extra);
  return { ...app, entry: planReactEntry(app.io, ROOT, app.web, app.client.moduleFile, app.language) };
};

// The examples of the documentation (research.md): Remix 2 `entry.client` and React Router 7 `entry.client.tsx`.
const REMIX_DOC = [
  "import { RemixBrowser } from '@remix-run/react';",
  "import { startTransition, StrictMode } from 'react';",
  "import { hydrateRoot } from 'react-dom/client';",
  '',
  'startTransition(() => {',
  '  hydrateRoot(',
  '    document,',
  '    <StrictMode>',
  '      <RemixBrowser />',
  '    </StrictMode>',
  '  );',
  '});',
  '',
].join('\n');
const REACT_ROUTER_DOC = [
  "import { startTransition, StrictMode } from 'react';",
  "import { hydrateRoot } from 'react-dom/client';",
  "import { HydratedRouter } from 'react-router/dom';",
  '',
  'startTransition(() => {',
  '  hydrateRoot(',
  '    document,',
  '    <StrictMode>',
  '      <HydratedRouter />',
  '    </StrictMode>',
  '  );',
  '});',
  '',
].join('\n');

/** The created file without its header line and without the block. */
const stripped = (text: string): string => text.split('\n').slice(1).join('\n').replace(/\/\/ @espresso-notify begin web-import[^\n]*\n[^\n]*\n\/\/ @espresso-notify end web-import\n/, '');

describe('SWF-06.3, .4: an entry.client that exists gets the block after its last import', () => {
  it('Remix 2', () => {
    const { entry, files, fs } = planOf('remix');
    expect(entry).toMatchObject({ file: `${ROOT}/app/entry.client.tsx`, rel: 'app/entry.client.tsx', create: false });
    const original = files[`${ROOT}/app/entry.client.tsx`];
    const next = applyPlan(original, entry);
    const lines = next.split('\n');
    const at = lines.findIndex((l) => l.startsWith("import { hydrateRoot } from 'react-dom/client'"));
    expect(lines[at + 1]).toMatch(/^\/\/ @espresso-notify begin web-import sha:[0-9a-f]{12}$/);
    expect(lines[at + 2]).toBe("import '../lib/espresso-notify';");
    expect(lines[at + 3]).toBe('// @espresso-notify end web-import');
    expect(undoBlocks(next)).toBe(original);
    expect(fs.writes).toEqual([]);
  });

  it('React Router 7 in framework mode', () => {
    const { entry, files } = planOf('react-router-fw', { 'app/entry.client.tsx': REACT_ROUTER_DOC });
    expect(entry).toMatchObject({ rel: 'app/entry.client.tsx', create: false });
    const next = applyPlan(REACT_ROUTER_DOC, entry);
    expect(next).toContain("import { HydratedRouter } from 'react-router/dom';\n// @espresso-notify begin web-import");
    expect(undoBlocks(next)).toBe(REACT_ROUTER_DOC);
    expect(files[`${ROOT}/app/root.tsx`]).toBeDefined();
  });

  it('applying again says already', () => {
    const first = planOf('remix');
    const next = applyPlan(first.files[`${ROOT}/app/entry.client.tsx`], first.entry);
    expect(planOf('remix', { 'app/entry.client.tsx': next }).entry.result.kind).toBe('already');
  });
});

describe('SWF-06.5: an entry.client that does not exist is created with the documented default', () => {
  it.each([
    ['remix-no-entry', REMIX_DOC, 'remix'],
    ['react-router-fw', REACT_ROUTER_DOC, 'react-router'],
  ] as const)('%s', (template, doc, framework) => {
    const { entry, web, fs } = planOf(template);
    expect(web.framework).toBe(framework);
    expect(entry).toMatchObject({ file: `${ROOT}/app/entry.client.tsx`, rel: 'app/entry.client.tsx', create: true, dirNew: false });
    const text = applyPlan('', entry);
    const lines = text.split('\n');
    expect(lines[0]).toMatch(/^\/\/ @espresso-notify created sha:[0-9a-f]{12} dir:existing$/);
    expect(parseCreatedHeader(text)).toMatchObject({ dir: 'existing', intact: true });
    expect(text).toMatch(/\/\/ @espresso-notify begin web-import sha:[0-9a-f]{12}\nimport '\.\.\/lib\/espresso-notify';\n\/\/ @espresso-notify end web-import\n/);
    expect(stripped(text)).toBe(doc);
    expect(createdEntryClient(framework)).toBe(doc);
    // valid TSX, and the one file written is the entry
    expect(() => parse(text, { sourceType: 'module', plugins: ['typescript', 'jsx'] })).not.toThrow();
    expect(fs.writes).toEqual([]);
  });

  it('the Remix default is the entry.client of the pinned Remix template', () => {
    expect(REMIX_ENTRY_CLIENT).toBe(webFixture('remix')['app/entry.client.tsx']);
    expect(REACT_ROUTER_ENTRY_CLIENT).toContain("import { HydratedRouter } from 'react-router/dom';");
  });

  it('a JavaScript app gets entry.client.jsx', () => {
    const { entry } = planOf('remix-no-entry', { 'tsconfig.json': null });
    expect(entry).toMatchObject({ rel: 'app/entry.client.jsx', create: true });
  });

  it('the file it made is "already" on the next run, and the way back leaves the default content', () => {
    const first = planOf('react-router-fw');
    const text = applyPlan('', first.entry);
    const again = planOf('react-router-fw', { 'app/entry.client.tsx': text });
    expect(again.web.entry).toBe('app/entry.client.tsx');
    expect(again.entry.result.kind).toBe('already');
    expect(undoBlocks(text).split('\n').slice(1).join('\n')).toBe(REACT_ROUTER_DOC);
  });

  it('an app with no app folder is a step by hand', () => {
    const { entry } = planOf('remix-no-entry', { 'app/root.tsx': null, 'app/entry.server.tsx': null, 'app/routes/_index.tsx': null, 'app/tailwind.css': null });
    expect(entry.result.kind).toBe('manual');
    expect(entry.create).toBe(false);
  });
});

describe('SWF-06.6: what cannot be edited with certainty gets no byte', () => {
  const cases: [string, Record<string, string>, string][] = [
    ['two extensions', { 'app/entry.client.jsx': 'run();\n' }, 'more than one file'],
    ['a syntax error', { 'app/entry.client.tsx': "import x from 'x';\nconst = ;\n" }, 'syntax error'],
    ['a generated file', { 'app/entry.client.tsx': "// @generated by tool\nimport x from 'x';\n" }, 'generated'],
    ['a file over 1 MiB', { 'app/entry.client.tsx': `import x from 'x';\n// ${'a'.repeat(1024 * 1024)}\n` }, '1 MiB'],
  ];
  it.each(cases)('%s', (_name, extra, why) => {
    const { entry, fs } = planOf('remix', extra);
    expect(entry.result.kind).toBe('manual');
    expect(entry.result).toMatchObject({ why: expect.stringContaining(why), snippet: expect.stringContaining('espresso-notify') });
    expect(fs.writes).toEqual([]);
  });

  it('a file that is not UTF-8', () => {
    const app = setupApp('remix');
    app.fs.files.set(`${ROOT}/app/entry.client.tsx`, Buffer.from([0x69, 0xff, 0xfe, 0x0a]));
    const entry = planReactEntry(app.io, ROOT, app.web, app.client.moduleFile, app.language);
    expect(entry.result).toMatchObject({ kind: 'manual', why: expect.stringContaining('UTF-8') });
  });
});

describe('SWF-06.7 and the hand-written import', () => {
  it('react-router-dom without @react-router/dev is a Vite + React app, not this module', () => {
    const pkg = JSON.stringify({ dependencies: { react: '^19.0.0', 'react-dom': '^19.0.0', 'react-router-dom': '^7.0.0' }, devDependencies: { vite: '^6.0.0' } });
    const { web } = planOf('vite-react-ts', { 'package.json': pkg });
    expect(web.framework).toBe('vite');
    expect(web.label).toBe('Vite');
  });

  it('@react-router/* packages without @react-router/dev are refused by this module', () => {
    const pkg = JSON.stringify({ dependencies: { '@react-router/node': '^7.0.0', react: '^19.0.0', 'react-router': '^7.0.0' } });
    const { entry, web } = planOf('react-router-fw', { 'package.json': pkg });
    expect(web.framework).toBe('react-router');
    expect(entry.result).toMatchObject({ kind: 'manual', why: expect.stringContaining('framework mode') });
  });

  it('an entry.client that already imports the client by hand counts as configured', () => {
    const mine = "import { RemixBrowser } from '@remix-run/react';\nimport { WebPushClient } from '@espresso-notify/web';\n\nnew WebPushClient({ projectId: 'pk_live_xxxxxxxxxxxx' });\n";
    const { entry } = planOf('remix', { 'app/entry.client.tsx': mine });
    expect(entry.result.kind).toBe('already');
  });
});
