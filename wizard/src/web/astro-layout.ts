/**
 * The client of an Astro site (SWF-07). Astro renders on the server and hydrates islands one by one, so the place of the code
 * decides whether it runs once: a `<script>` with no attribute in a component is processed (bundled, typed, deduplicated and
 * loaded once as a module in the browser), where `is:inline` would repeat it per instance and a component with a `client:*`
 * directive would run it per island. The wizard therefore adds one such `<script>` at the end of the shared layout (or, with
 * no layout, of the only page that has `<html`), never inside a component, never with `is:inline` and never in an existing
 * script: a layout that already has its own `<script>` gets a second one.
 */
import { allDependencies, listDir, readPackage, type FsIo } from '../detect/fsutil';
import { commentLine, markHash } from '../engine/marks';
import { mergeBlock, type BlockSpec } from '../engine/markers';
import { insertionAt } from '../engine/splice';
import { isUnsafe } from '../js/root-component';
import { importPathFrom } from './client-module';
import type { WebDetection } from './detect';
import { IMPORT_TAG, importLine, manual, type EntryPlan } from './entry';
import { readInside } from './safe-path';

const MAX_FILES = 2000;
const MAX_DEPTH = 8;
const INDENT = '  ';

/** `.astro` files under `src/<folder>`, as paths of the app written with `/`, in a stable order. */
function astroFiles(io: FsIo, root: string, folder: string): string[] {
  const src = listDir(io, root).find((entry) => entry.directory && entry.name.toLowerCase() === 'src')?.name;
  if (!src) return [];
  const found: string[] = [];
  let visited = 0;
  const walk = (rel: string, depth: number): void => {
    if (depth > MAX_DEPTH) return;
    for (const entry of listDir(io, io.path.join(root, ...rel.split('/'))).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      visited += 1;
      if (visited > MAX_FILES || entry.name.startsWith('.')) continue;
      if (entry.directory) walk(`${rel}/${entry.name}`, depth + 1);
      else if (/\.astro$/i.test(entry.name)) found.push(`${rel}/${entry.name}`);
    }
  };
  const layoutDir = listDir(io, io.path.join(root, src)).find((entry) => entry.directory && entry.name.toLowerCase() === folder)?.name;
  if (layoutDir) walk(`${src}/${layoutDir}`, 0);
  return found;
}

/** The markup of an `.astro` file: what follows the frontmatter fence, with the comments of HTML taken out. */
function markupOf(text: string): string {
  const fence = /^\s*---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
  return (fence ? text.slice(fence[0].length) : text).replace(/<!--[\s\S]*?-->/g, '');
}

const hasHtml = (text: string): boolean => /<html[\s>]/i.test(markupOf(text));
const hasSlot = (text: string): boolean => /<slot[\s/>]/i.test(markupOf(text));

const readText = (io: FsIo, root: string, rel: string): string | null => {
  const text = readInside(io, root, rel);
  return isUnsafe(text) ? null : text;
};

/** The files that could hold the script: the layouts with `<html` and `<slot`, else the pages with `<html`. */
export function astroCandidates(io: FsIo, root: string): string[] {
  const layouts = astroFiles(io, root, 'layouts').filter((rel) => {
    const text = readText(io, root, rel);
    return text !== null && hasHtml(text) && hasSlot(text);
  });
  if (layouts.length > 0) return layouts;
  return astroFiles(io, root, 'pages').filter((rel) => {
    const text = readText(io, root, rel);
    return text !== null && hasHtml(text);
  });
}

/** The quote and the semicolon of the imports of the frontmatter, else the plain ones. */
function styleOfFrontmatter(text: string): { quote: string; semi: string } {
  const found = /^[ \t]*import\b[^\n]*?(['"])[^\n'"]*\1(;?)[ \t]*$/m.exec(text);
  return found ? { quote: found[1], semi: found[2] } : { quote: "'", semi: ';' };
}

/** The framework name a `client:only` directive takes, from what the app depends on. */
function islandFramework(io: FsIo, root: string): string {
  const pkg = readPackage(io, root);
  const deps = pkg ? allDependencies(pkg) : {};
  return ['react', 'preact', 'vue', 'svelte', 'solid-js'].find((name) => deps[name] !== undefined) ?? '<framework>';
}

/** The lines of the processed script around the marked block. `body` is the import line, indented. */
export function astroScript(body: string): string {
  return ['<script>', commentLine('//', `@espresso-notify begin ${IMPORT_TAG} sha:${markHash(body)}`, INDENT), body, commentLine('//', `@espresso-notify end ${IMPORT_TAG}`, INDENT), '</script>'].join('\n');
}

export function planAstro(io: FsIo, root: string, web: Pick<WebDetection, 'framework' | 'label'>, clientFile: string): EntryPlan {
  const candidates = astroCandidates(io, root);
  const sample = importPathFrom(io, io.path.join(root, 'src', 'layouts', 'Layout.astro'), clientFile);
  const sampleScript = astroScript(`${INDENT}${importLine(sample)}`);
  const byHand = (why: string, rel: string, file: string | null = null): EntryPlan => {
    const plan = manual(file, rel, why, sample);
    const note =
      `${why}. Put this script at the end of the layout every page uses, outside any component with a client: directive and without is:inline:\n\n${sampleScript.split('\n').map((l) => `    ${l}`).join('\n')}\n\n` +
      `  Or import the module from a component that you load with client:only="${islandFramework(io, root)}".`;
    return { ...plan, result: { kind: 'manual', why: note, snippet: sampleScript, file: file ?? rel } };
  };

  if (candidates.length === 0) return byHand('no layout or page with <html was found under src', 'your Astro layout');
  if (candidates.length > 1) return byHand(`more than one file could hold the script (${candidates.join(', ')})`, candidates[0]);

  const rel = candidates[0];
  const file = io.path.join(root, ...rel.split('/'));
  const text = readInside(io, root, rel);
  if (isUnsafe(text)) return byHand(text.why, rel, file);
  const style = styleOfFrontmatter(text);
  const path = importPathFrom(io, file, clientFile);
  const body = `${INDENT}${importLine(path, style.quote, style.semi)}`;
  const base = { file, rel, create: false, dirNew: false };

  // The block is already there (or was edited, or is malformed): the engine says which.
  const spec: BlockSpec = { file: rel, tag: IMPORT_TAG, comment: '//', anchor: null, body, indent: INDENT };
  if (/@espresso-notify (?:begin|end) web-import/.test(text)) {
    const result = mergeBlock(text, spec);
    return { ...base, result: result.kind === 'manual' ? { ...result, why: `The client was not added: ${result.why}`, snippet: astroScript(body) } : result };
  }
  try {
    return { ...base, result: { kind: 'edit', splices: [insertionAt(text, text.length, astroScript(body), 'add the processed script that loads the client')] } };
  } catch {
    return byHand(`the end of ${rel} is not a line the wizard can add to`, rel, file);
  }
}
