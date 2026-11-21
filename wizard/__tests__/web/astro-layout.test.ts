// feature: platform.installer
// SWF-07.1 to .4, .6: the processed script of the Astro layout, once per page and never in an island.
import { MARK_TEXT } from '../../src/engine/insert';
import { markHash, stripMarkLines } from '../../src/engine/marks';
import { undoBlocks } from '../helpers/entry-plan';
import { applySplices } from '../../src/engine/splice';
import { astroCandidates, planAstro } from '../../src/web/astro-layout';
import type { EntryPlan } from '../../src/web/entry';
import { ROOT, setupApp, applyPlan } from '../helpers/entry-plan';

const planOf = (template: Parameters<typeof setupApp>[0], extra: Parameters<typeof setupApp>[1] = {}) => {
  const app = setupApp(template, extra);
  return { ...app, entry: planAstro(app.io, ROOT, app.web, app.client.moduleFile) as EntryPlan };
};

const SCRIPT = /<script>\n {2}import '\.\.\/(?:lib\/)?espresso-notify';\n<\/script>\n$/;

describe('SWF-07.1, .2: one layout, or the only page with <html', () => {
  it('astro-layout: the script goes at the end of the layout, with the import relative to it', () => {
    const { entry, files, web, fs } = planOf('astro-layout');
    expect(web.framework).toBe('astro');
    expect(entry).toMatchObject({ file: `${ROOT}/src/layouts/Layout.astro`, rel: 'src/layouts/Layout.astro', create: false });
    const original = files[`${ROOT}/src/layouts/Layout.astro`];
    const next = applyPlan(original, entry);
    expect(next.startsWith(original)).toBe(true);
    expect(next.slice(original.length)).toMatch(/^<script>\n/);
    expect(next).toMatch(SCRIPT);
    expect(next).not.toContain('is:inline');
    expect(next).not.toContain('data-astro-rerun');
    expect(fs.writes).toEqual([]);
  });

  it('astro (minimal): the page with <html gets it', () => {
    const { entry, files } = planOf('astro');
    expect(entry).toMatchObject({ file: `${ROOT}/src/pages/index.astro`, rel: 'src/pages/index.astro' });
    const original = files[`${ROOT}/src/pages/index.astro`];
    const next = applyPlan(original, entry);
    expect(next.startsWith(original)).toBe(true);
    expect(next).toMatch(/<script>\n {2}import '\.\.\/(?:lib\/)?espresso-notify';\n<\/script>/);
    expect(MARK_TEXT.test(next)).toBe(false);
  });

  it('applying again says already, and the script is recognised from the code and comes out', () => {
    const first = planOf('astro-layout');
    const original = first.files[`${ROOT}/src/layouts/Layout.astro`];
    const next = applyPlan(original, first.entry);
    expect(planOf('astro-layout', { 'src/layouts/Layout.astro': next }).entry.result.kind).toBe('already');
    expect(undoBlocks(next, 'src/layouts/Layout.astro')).toBe(original);
  });

  it('a layout of 0.2.0 (the import between marks in the script) reads as done; only the mark lines go (WNM-15)', () => {
    const line = "  import '../lib/espresso-notify';";
    const old = `<html><body><slot /></body></html>\n<script>\n  // @espresso-notify begin web-import sha:${markHash(line)}\n${line}\n  // @espresso-notify end web-import\n</script>\n`;
    expect(planOf('astro-layout', { 'src/layouts/Layout.astro': old }).entry.result.kind).toBe('already');
    expect(applySplices(Buffer.from(old), stripMarkLines(old).splices).toString('utf8')).toBe(`<html><body><slot /></body></html>\n<script>\n${line}\n</script>\n`);
  });

  it('a file with CRLF, a BOM and no final line break keeps its bytes before the script', () => {
    const original = '﻿<html>\r\n<body><slot /></body>\r\n</html>';
    const { entry } = planOf('astro-layout', { 'src/layouts/Layout.astro': original });
    const next = applyPlan(original, entry);
    expect(next.startsWith(original + '\r\n<script>\r\n')).toBe(true);
    expect(next.endsWith('</script>')).toBe(true);
    expect(next.replace(/\r\n/g, '')).not.toContain('\n');
  });

  it('the quotes and the semicolon of the frontmatter imports are kept', () => {
    const layout = '---\nimport Foo from "../components/Foo.astro"\n---\n<html><body><slot /></body></html>\n';
    const { entry } = planOf('astro-layout', { 'src/layouts/Layout.astro': layout });
    expect(applyPlan(layout, entry)).toMatch(/\n {2}import "\.\.\/(?:lib\/)?espresso-notify"\n/);
  });
});

describe('SWF-07.3: more than one candidate is a step by hand', () => {
  it('two layouts: the list, the script and the client:only alternative; no file is written', () => {
    const second = '<html><body><slot /></body></html>\n';
    const { entry, fs } = planOf('astro-island', { 'src/layouts/A.astro': second, 'src/layouts/B.astro': second });
    expect(entry.result.kind).toBe('manual');
    expect(entry.result).toMatchObject({
      why: expect.stringContaining('src/layouts/A.astro, src/layouts/B.astro'),
      snippet: expect.stringMatching(/^<script>\n {2}import [\s\S]*<\/script>$/),
    });
    expect((entry.result as { why: string }).why).toContain('client:only="react"');
    expect(fs.writes).toEqual([]);
  });

  it('two pages with <html and no layout', () => {
    const page = '<html><body>x</body></html>\n';
    const { entry } = planOf('astro', { 'src/pages/about.astro': page });
    expect(astroCandidates(setupApp('astro', { 'src/pages/about.astro': page }).io, ROOT)).toEqual(['src/pages/about.astro', 'src/pages/index.astro']);
    expect(entry.result).toMatchObject({ kind: 'manual', why: expect.stringContaining('src/pages/about.astro, src/pages/index.astro') });
  });

  it('no layout and no page with <html', () => {
    const { entry } = planOf('astro', { 'src/pages/index.astro': '<h1>x</h1>\n' });
    expect(entry.result).toMatchObject({ kind: 'manual', why: expect.stringContaining('no layout or page') });
  });

  it('a layout without <slot is not a layout, so the page is the candidate', () => {
    const { entry } = planOf('astro', { 'src/layouts/Plain.astro': '<html><body>no slot</body></html>\n' });
    expect(entry.rel).toBe('src/pages/index.astro');
  });
});

describe('SWF-07.6: a layout that has its own script', () => {
  it('gets a second script and the existing one stays byte for byte', () => {
    const layout = '<html>\n<body><slot /></body>\n</html>\n\n<script>\n  console.log("mine");\n</script>\n';
    const { entry } = planOf('astro-layout', { 'src/layouts/Layout.astro': layout });
    const next = applyPlan(layout, entry);
    expect(next.startsWith(layout)).toBe(true);
    expect(next.match(/<script>/g)).toHaveLength(2);
    expect(next).not.toContain('is:inline');
  });
});

describe('SWF-07.4: never inside an island', () => {
  it('astro-island: the page with a client: component keeps it intact and the script is outside it', () => {
    const { entry, files } = planOf('astro-island');
    const original = files[`${ROOT}/src/pages/index.astro`];
    const next = applyPlan(original, entry);
    expect(next.startsWith(original)).toBe(true);
    const added = next.slice(original.length);
    expect(added).not.toMatch(/client:/);
    expect(original).toContain('client:visible');
    expect(added).not.toContain('is:inline');
    expect(Buffer.from(applySplices(Buffer.from(original), entry.result.kind === 'edit' ? entry.result.splices : [])).toString()).toBe(next);
  });
});
