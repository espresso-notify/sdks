// feature: platform.installer
// SWF-09.8 and SWF-10.9: what the person wrote outside the block stays byte for byte in every mechanical variant of the file
// (CRLF, BOM, tabs, no final line break, double quotes, no semicolon), and a file of any shape never makes a strategy throw.
import { undo } from '../../src/engine/undo';
import { applySplices } from '../../src/engine/splice';
import { astroCandidates, planAstro } from '../../src/web/astro-layout';
import { planEntry, type EntryPlan } from '../../src/web/entry';
import { planReactEntry } from '../../src/web/react-entry';
import { applyPlan, ROOT, setupApp, undoBlocks } from '../helpers/entry-plan';
import { rig } from '../helpers/io';
import { VARIANT_NAMES, variantOf, type VariantName } from '../helpers/variants';
import type { WebFrameworkTemplate, WebTemplate } from '../helpers/web';

type Template = WebTemplate | WebFrameworkTemplate;
/** One fixture per strategy and the file the strategy edits. */
const CASES: { template: Template; file: string }[] = [
  { template: 'vite-react-ts', file: 'src/main.tsx' },
  { template: 'vite-preact-ts', file: 'src/main.tsx' },
  { template: 'vite-vue-ts', file: 'src/main.ts' },
  { template: 'vite-svelte-ts', file: 'src/main.ts' },
  { template: 'vite-solid-ts', file: 'src/index.tsx' },
  { template: 'vue-cli', file: 'src/main.js' },
  { template: 'solidstart', file: 'src/entry-client.tsx' },
  { template: 'angular', file: 'src/main.ts' },
  { template: 'angular-ngmodule', file: 'src/main.ts' },
  { template: 'remix', file: 'app/entry.client.tsx' },
  { template: 'astro-layout', file: 'src/layouts/Layout.astro' },
  { template: 'astro', file: 'src/pages/index.astro' },
  { template: 'astro-island', file: 'src/pages/index.astro' },
];
const MORE_VARIANTS = ['double-quotes', 'no-semicolon'] as const;
type Variant = VariantName | (typeof MORE_VARIANTS)[number];
const ALL_VARIANTS: Variant[] = [...VARIANT_NAMES, ...MORE_VARIANTS];

/** The shapes of an import that the person may write; applied to the import lines only. */
function variant(text: string, name: Variant): string {
  if (name === 'double-quotes') return text.replace(/^(\s*import\b[^\n]*?)'([^'\n]*)'/gm, '$1"$2"');
  if (name === 'no-semicolon') return text.replace(/^(\s*import\b[^\n]*?);[ \t]*$/gm, '$1');
  return variantOf(text, name);
}

function planFor(template: Template, file: string, text: string): EntryPlan {
  const app = setupApp(template, { [file]: text });
  if (app.web.framework === 'astro') return planAstro(app.io, ROOT, app.web, app.client.moduleFile);
  if (app.web.framework === 'remix' || app.web.framework === 'react-router') return planReactEntry(app.io, ROOT, app.web, app.client.moduleFile, app.language);
  return planEntry(app.io, ROOT, app.web, app.client.moduleFile, app.language);
}
/** The edit of a plan applies to the text it was made for without a throw. */
const appliesTo = (text: string, plan: EntryPlan): void => {
  const result = plan.result;
  if (result.kind === 'edit') expect(() => applySplices(Buffer.from(text), result.splices)).not.toThrow();
};
/**
 * The file as it was before the wizard: the engine takes the block out by its marks, and an Astro file also loses the `<script>`
 * the wizard opened around it, which only the real `--undo` knows, so an Astro file goes through it.
 */
async function withoutBlock(template: Template, file: string, text: string): Promise<string> {
  if (!file.endsWith('.astro')) return undoBlocks(text);
  const r = rig({ files: setupApp(template, { [file]: text }).files, git: '', tty: false });
  expect(await undo(r.io, { yes: true, dryRun: false })).toBe(0);
  return r.fs.files.get(`${ROOT}/${file}`)!.toString('utf8');
}
const originalOf = (template: Template, file: string): string => setupApp(template).files[`${ROOT}/${file}`];

describe('the person\'s bytes stay outside the block in every mechanical variant (SWF-09.8)', () => {
  it.each(CASES.flatMap(({ template, file }) => ALL_VARIANTS.map((name) => ({ template, file, name }))))('$template, $file as $name', async ({ template, file, name }) => {
    const shaped = variant(originalOf(template, file), name);
    const plan = planFor(template, file, shaped);
    // A variant never turns an edit into a failure: the file is still one the wizard can edit.
    expect(plan.result.kind).toBe('edit');
    const next = applyPlan(shaped, plan);
    expect(next).not.toBe(shaped);
    // What the person wrote is intact: taking the block out gives the file as it was, to the byte.
    expect(await withoutBlock(template, file, next)).toBe(shaped);
    if (name === 'bom') expect(next.startsWith('﻿')).toBe(true);
    if (name === 'double-quotes' && !file.endsWith('.astro')) expect(next).toMatch(/import "[^"\n]*espresso-notify"/);
    // The second run reads the block it wrote and says it is already there.
    expect(planFor(template, file, next).result.kind).toBe('already');
  });

  it('the Astro layout with CRLF and a BOM keeps every byte before the script', async () => {
    const shaped = variant(variant(originalOf('astro-layout', 'src/layouts/Layout.astro'), 'crlf'), 'bom');
    const next = applyPlan(shaped, planFor('astro-layout', 'src/layouts/Layout.astro', shaped));
    expect(next.startsWith(shaped.replace(/\r\n$/, ''))).toBe(true);
    expect(await withoutBlock('astro-layout', 'src/layouts/Layout.astro', next)).toBe(shaped);
  });
});

// --- arbitrary input --------------------------------------------------------------------------------------------------

/** A small deterministic generator, so a failure repeats. */
function lcg(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}
const MAX = 1024 * 1024;
const HOSTILE: Record<string, (text: string) => string> = {
  empty: () => '',
  'truncated in the middle': (text) => text.slice(0, Math.floor(text.length / 2)),
  'truncated after one byte': (text) => text.slice(0, 1),
  'invalid syntax': () => 'import {{{ from from ;;;\n<<<>>> )(\n',
  'two mebibytes': () => `// ${'x'.repeat(2 * MAX)}\nimport a from 'a';\n`,
  binary: () => `import a from 'a';\n\0\u0001\u0002�${'\u0000'.repeat(64)}`,
  'begin without end': (text) => `// @espresso-notify begin web-import sha:000000000000\nimport './old';\n${text}`,
  'end without begin': (text) => `${text}\n// @espresso-notify end web-import\n`,
  'wrong sha': (text) => `// @espresso-notify begin web-import sha:ffffffffffff\nimport './espresso-notify';\n// @espresso-notify end web-import\n${text}`,
  'two begins': (text) => `// @espresso-notify begin web-import sha:000000000000\n// @espresso-notify begin web-import sha:000000000000\n${text}`,
  'a begin with no sha': () => '// @espresso-notify begin',
};
/**
 * The shapes that must come back as a step by hand or a refusal, never as an edit. The comment lines of the wizard of 0.2.0
 * (well formed or not) decide nothing any more: the plan reads the code only (WNM-06), and the run drops or reports them.
 */
const NEVER_AN_EDIT = ['invalid syntax', 'two mebibytes', 'binary'];

describe('a file of any shape never makes a strategy throw (SWF-10.9)', () => {
  it.each(CASES.flatMap(({ template, file }) => Object.keys(HOSTILE).map((shape) => ({ template, file, shape }))))('$template, $file: $shape', ({ template, file, shape }) => {
    const hostile = HOSTILE[shape](originalOf(template, file));
    let plan: EntryPlan | undefined;
    expect(() => {
      plan = planFor(template, file, hostile);
    }).not.toThrow();
    expect(['edit', 'manual', 'already']).toContain(plan!.result.kind);
    if (NEVER_AN_EDIT.includes(shape)) {
      expect(plan!.result.kind).not.toBe('edit');
      if (plan!.result.kind === 'manual') expect(plan!.result.why.length).toBeGreaterThan(0);
    }
    // What the plan would write applies without a throw, too.
    appliesTo(hostile, plan!);
  });

  it('generated input: random cuts and random bytes of every file never throw and never produce an edit that cannot be applied', () => {
    const random = lcg(20261106);
    const junk = ['', '\0', '\r', '{', '}', '`', '/*', '*/', '<script>', '</script>', '---', '// @espresso-notify begin web-import sha:', '﻿', "'", '"'];
    for (const { template, file } of CASES) {
      const original = originalOf(template, file);
      for (let round = 0; round < 40; round += 1) {
        const cut = Math.floor(random() * original.length);
        const at = Math.floor(random() * original.length);
        const text = `${original.slice(0, at)}${junk[Math.floor(random() * junk.length)]}${original.slice(at, cut + 1 > at ? cut + 1 : original.length)}`;
        let plan: EntryPlan | undefined;
        expect(() => {
          plan = planFor(template, file, text);
        }).not.toThrow();
        appliesTo(text, plan!);
      }
    }
  });

  it('the Astro candidates of a tree of arbitrary files never throw', () => {
    const app = setupApp('astro-layout', { 'src/layouts/Bad.astro': '\0\0\0', 'src/layouts/Empty.astro': '', 'src/pages/x.astro': '<html' });
    expect(() => astroCandidates(app.io, ROOT)).not.toThrow();
  });
});
