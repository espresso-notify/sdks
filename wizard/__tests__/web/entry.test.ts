// feature: platform.installer
// SWW-03.3, .5, .6, .10 and SWW-05.1: the `import` of the client module in the entry point of each framework, and the way back.
import path from 'node:path';
import { readPackage } from '../../src/detect/fsutil';
import { findBlocks } from '../../src/engine/marks';
import { removeBlocks } from '../../src/engine/markers';
import { applySplices } from '../../src/engine/splice';
import { detectWeb, type WebDetection } from '../../src/web/detect';
import { clientFolder, planClientFile, type Language } from '../../src/web/client-module';
import { editsEntry, planEntry, type EntryPlan } from '../../src/web/entry';
import { memfs } from '../helpers/memfs';
import { VARIANT_NAMES, variantOf, type VariantName } from '../helpers/variants';
import { webApp, type WebTemplate } from '../helpers/web';

const ROOT = '/work/app';
const KEY = 'pk_live_abcdefghijkl';

function setup(files: Record<string, string>, fsOverride?: (fs: ReturnType<typeof memfs>) => void) {
  const fs = memfs(files);
  fsOverride?.(fs);
  const io = { fs, path: path.posix };
  const web = detectWeb(io, ROOT, readPackage(io, ROOT), true) as WebDetection;
  const language: Language = 'ts';
  const client = planClientFile(io, ROOT, { language, key: KEY });
  return { io, web, client, language, fs };
}
const entryOf = (files: Record<string, string>) => {
  const s = setup(files);
  return { ...s, entry: planEntry(s.io, ROOT, s.web, s.client.moduleFile, s.language) };
};
const apply = (original: string, plan: EntryPlan): string => {
  if (plan.result.kind !== 'edit') throw new Error(`not an edit: ${plan.result.kind}`);
  return applySplices(Buffer.from(original), plan.result.splices).toString('utf8');
};
const undone = (text: string): string => {
  const { blocks } = findBlocks(text);
  return applySplices(Buffer.from(text), removeBlocks(text, blocks).splices).toString('utf8');
};

const CASES: { template: WebTemplate; file: string; line: string; after: string }[] = [
  { template: 'vite-react-ts', file: 'src/main.tsx', line: "import './espresso-notify'", after: "import App from './App.tsx'" },
  { template: 'vite-vanilla', file: 'src/main.js', line: "import './espresso-notify'", after: "import { setupCounter } from './counter.js'" },
  { template: 'cra', file: 'src/index.tsx', line: "import './espresso-notify'", after: "import reportWebVitals from './reportWebVitals'" },
  { template: 'next-pages', file: 'pages/_app.tsx', line: "import '../lib/espresso-notify'", after: "import type { AppProps } from 'next/app'" },
  { template: 'angular', file: 'src/main.ts', line: "import './espresso-notify'", after: "import { App } from './app/app'" },
  { template: 'remix', file: 'app/entry.client.tsx', line: "import '../lib/espresso-notify'", after: "import { hydrateRoot } from 'react-dom/client'" },
];

describe('the import goes after the last import, in a block marked web-import (SWW-03.3, .5)', () => {
  it.each(CASES)('$template: $file', ({ template, file, line, after }) => {
    const files = webApp(template, ROOT);
    const { entry } = entryOf(files);
    expect(entry).toMatchObject({ file: `${ROOT}/${file}`, rel: file, create: false });
    const original = files[`${ROOT}/${file}`];
    const next = apply(original, entry);
    const lines = next.split('\n');
    const at = lines.findIndex((l) => l.startsWith(after));
    expect(lines[at + 1]).toMatch(/^\/\/ @espresso-notify begin web-import sha:[0-9a-f]{12}$/);
    expect(lines[at + 2]).toMatch(new RegExp(`^${line.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
    expect(lines[at + 3]).toBe('// @espresso-notify end web-import');
    // the rest of the file is as the person wrote it
    expect(undone(next)).toBe(original);
  });

  it('applying again changes nothing', () => {
    const files = webApp('vite-react-ts', ROOT);
    const first = entryOf(files).entry;
    const next = apply(files[`${ROOT}/src/main.tsx`], first);
    const again = entryOf({ ...files, [`${ROOT}/src/main.tsx`]: next }).entry;
    expect(again.result.kind).toBe('already');
  });

  it('the quotes, the semicolon and the line ending of the file are kept, and so are the BOM and the tabs', () => {
    const original = '﻿import React from "react"\r\nimport App from "./App"\r\n\r\nrender(App)\r\n';
    const files = webApp('vite-react-ts', ROOT, {});
    files[`${ROOT}/src/main.tsx`] = original;
    const next = apply(original, entryOf(files).entry);
    expect(next.startsWith('﻿')).toBe(true);
    expect(next).toContain('import App from "./App"\r\n// @espresso-notify begin web-import');
    expect(next).toContain('import "./espresso-notify"\r\n// @espresso-notify end web-import\r\n');
    expect(next.replace(/\r\n/g, '')).not.toContain('\n');
    expect(undone(next)).toBe(original);
  });

  it.each(VARIANT_NAMES)('%s: insert and undo give the bytes back', (variant: VariantName) => {
    for (const { template, file } of CASES) {
      const files = webApp(template, ROOT);
      const original = variantOf(files[`${ROOT}/${file}`], variant);
      files[`${ROOT}/${file}`] = original;
      const { entry } = entryOf(files);
      expect(entry.result.kind).toBe('edit');
      const next = apply(original, entry);
      expect(undone(next)).toBe(original);
      expect(entryOf({ ...files, [`${ROOT}/${file}`]: next }).entry.result.kind).toBe('already');
    }
  });

  it('Vite: the entry is the module script of index.html', () => {
    const files = webApp('vite-react-ts', ROOT, { 'src/boot.tsx': "import './main.tsx';\n" });
    files[`${ROOT}/index.html`] = files[`${ROOT}/index.html`].replace('/src/main.tsx', '/src/boot.tsx');
    const { entry } = entryOf(files);
    expect(entry.rel).toBe('src/boot.tsx');
    expect(apply(files[`${ROOT}/src/boot.tsx`], entry)).toContain("import './espresso-notify'");
  });

  it('a file with no import takes the block at the top; a directive stays first', () => {
    const files = webApp('vite-vanilla', ROOT);
    files[`${ROOT}/src/main.js`] = "'use strict';\nrun();\n";
    const next = apply(files[`${ROOT}/src/main.js`], entryOf(files).entry);
    expect(next.split('\n').slice(0, 2)).toEqual(["'use strict';", expect.stringMatching(/begin web-import/)]);
  });
});

describe('SvelteKit and the frameworks that have no entry to edit (SWW-03.5, .6)', () => {
  it('SvelteKit without hooks.client creates it with only the import', () => {
    const { entry, client } = entryOf(webApp('sveltekit', ROOT));
    expect(entry).toMatchObject({ create: true, rel: 'src/hooks.client.ts', file: `${ROOT}/src/hooks.client.ts` });
    const text = apply('', entry);
    expect(text.split('\n')[0]).toMatch(/^\/\/ @espresso-notify created sha:[0-9a-f]{12} dir:existing$/);
    expect(text.split('\n')[1]).toBe(`import '../lib/espresso-notify';`.replace('../lib', client.moduleFile.includes('/src/lib/') ? './lib' : '../lib'));
    expect(text.split('\n')).toHaveLength(3);
  });

  it('SvelteKit with `export const init` receives only the import after its imports', () => {
    const hooks = "import type { ClientInit } from '@sveltejs/kit';\n\nexport const init: ClientInit = async () => {\n  setup();\n};\n";
    const files = webApp('sveltekit', ROOT, { 'src/hooks.client.ts': hooks });
    const { entry } = entryOf(files);
    expect(entry.create).toBe(false);
    const next = apply(hooks, entry);
    expect(next.startsWith("import type { ClientInit } from '@sveltejs/kit';\n// @espresso-notify begin web-import")).toBe(true);
    expect(next.endsWith(hooks.slice(hooks.indexOf('\n\nexport'))) ).toBe(true);
    expect(undone(next)).toBe(hooks);
  });

  it('SvelteKit: the hooks file the wizard made is "already" on the next run', () => {
    const files = webApp('sveltekit', ROOT);
    const { entry } = entryOf(files);
    const made = apply('', entry);
    const again = entryOf({ ...files, [`${ROOT}/src/hooks.client.ts`]: made }).entry;
    expect(again.result.kind).toBe('already');
  });

  it.each([
    ['nuxt', false],
    ['next-app', false],
    ['astro', false],
    ['plain', false],
    ['next-pages', true],
    ['angular', true],
    ['cra', true],
    ['sveltekit', true],
    ['remix', true],
  ] as const)('%s edits the entry: %s', (template, expected) => {
    const files = webApp(template, ROOT);
    const io = { fs: memfs(files), path: path.posix };
    const web = detectWeb(io, ROOT, readPackage(io, ROOT), true) as WebDetection;
    expect(editsEntry(web)).toBe(expected);
  });

  it('Astro and a page without a bundler give a step by hand, not a byte', () => {
    for (const template of ['astro', 'plain'] as const) {
      const { entry } = entryOf(webApp(template, ROOT));
      expect(entry.result.kind).toBe('manual');
      expect((entry.result as { snippet: string }).snippet).toMatch(/^import '.*espresso-notify';$/);
    }
  });
});

describe('an entry that is not safe to edit gives no byte, the exact line and the exit step (SWW-03.6)', () => {
  const base = (): Record<string, string> => webApp('vite-react-ts', ROOT);
  const manual = (files: Record<string, string>, fs?: (fs: ReturnType<typeof memfs>) => void) => {
    const s = setup(files, fs);
    const entry = planEntry(s.io, ROOT, s.web, s.client.moduleFile, s.language);
    expect(entry.result.kind).toBe('manual');
    expect((entry.result as { snippet: string }).snippet).toBe("import './espresso-notify';");
    expect((entry.result as { why: string }).why).toContain('src/main.tsx');
    return entry.result as { why: string };
  };

  it('a syntax error', () => {
    const files = base();
    files[`${ROOT}/src/main.tsx`] = "import x from 'x';\nconst = ;\n";
    expect(manual(files).why).toContain('syntax error');
  });

  it('a generated file', () => {
    const files = base();
    files[`${ROOT}/src/main.tsx`] = "// @generated by tool\nimport x from 'x';\n";
    expect(manual(files).why).toContain('generated');
  });

  it('a file that is not UTF-8', () => {
    const files = base();
    expect(
      manual(files, (fs) => {
        fs.files.set(`${ROOT}/src/main.tsx`, Buffer.from([0x69, 0x6d, 0xff, 0xfe, 0x0a]));
      }).why,
    ).toContain('UTF-8');
  });

  it('a file over 1 MiB', () => {
    const files = base();
    files[`${ROOT}/src/main.tsx`] = `import x from 'x';\n// ${'a'.repeat(1024 * 1024)}\n`;
    expect(manual(files).why).toContain('1 MiB');
  });

  it('more than one file that could be the entry', () => {
    const files = webApp('cra', ROOT, { 'src/index.jsx': "import 'x';\n" });
    const s = setup(files);
    const entry = planEntry(s.io, ROOT, s.web, s.client.moduleFile, s.language);
    expect(entry.result.kind).toBe('manual');
    expect((entry.result as { why: string }).why).toContain('more than one file');
  });

  it('the last import shares its line with other code', () => {
    const files = base();
    files[`${ROOT}/src/main.tsx`] = "import a from 'a'; run();\n";
    expect(manual(files).why).toContain('shares its line');
  });

  it('marks of web-import that are not well formed', () => {
    const files = base();
    files[`${ROOT}/src/main.tsx`] = "import a from 'a';\n// @espresso-notify begin web-import sha:000000000000\nimport './x';\n";
    const s = setup(files);
    expect(planEntry(s.io, ROOT, s.web, s.client.moduleFile, s.language).result.kind).toBe('manual');
  });

  it('an app with no entry file at all', () => {
    const files = base();
    delete files[`${ROOT}/src/main.tsx`];
    const s = setup(files);
    const entry = planEntry(s.io, ROOT, s.web, s.client.moduleFile, s.language);
    expect(entry.result.kind).toBe('manual');
    expect(entry.file).toBeNull();
  });
});

describe('what the person wrote is never removed (SWW-05.1)', () => {
  it('an import written by hand counts as done, and the way back does not take it out', () => {
    const files = webApp('vite-react-ts', ROOT);
    const mine = "import './App.tsx'\nimport './espresso-notify.ts'\n\nrender();\n";
    files[`${ROOT}/src/main.tsx`] = mine;
    const { entry } = entryOf(files);
    expect(entry.result.kind).toBe('already');
    expect(undone(mine)).toBe(mine);
  });

  it('the folder of the module is the one of the rule, so the import path follows it', () => {
    const files = webApp('vite-react-ts', ROOT, { 'src/lib/util.ts': 'export {};\n' });
    const { entry, io } = entryOf(files);
    expect(clientFolder(io, ROOT).folder).toBe(`${ROOT}/src/lib`);
    expect(apply(files[`${ROOT}/src/main.tsx`], entry)).toContain("import './lib/espresso-notify'");
  });
});
