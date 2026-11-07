/**
 * The entry point of a web app and the one `import` the wizard puts in it (SWW-03.3, .5, .6). The client module does the work;
 * the entry only loads it. The line goes in a block marked `web-import` after the last `import`, with the quotes, the
 * semicolon and the line ending the file already uses. If the entry cannot be read and located with certainty (more than one
 * candidate, a syntax error, a generated file, a file that is not UTF-8, a file over 1 MiB) no byte is written: the exact line
 * and the place for it are a step by hand. Nothing here prints a file again; Babel only locates.
 */
import type * as t from '@babel/types';
import { listDir, type FsIo } from '../detect/fsutil';
import { createdHeader } from '../engine/marks';
import { mergeBlock, type BlockSpec } from '../engine/markers';
import type { EditResult } from '../engine/splice';
import { importAnchor, isUnsafe, styleOf, type Source, type Unsafe } from '../js/root-component';
import type { Language } from './client-module';
import { importPathFrom } from './client-module';
import { exhaustive, FRAMEWORK_LABELS, type WebDetection } from './detect';
import { loadInside, readInside } from './safe-path';

export const IMPORT_TAG = 'web-import';
const SCRIPT_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'];

export interface EntryPlan {
  /** Absolute path of the entry; `null` when none was found. */
  file: string | null;
  /** The path from the app folder, written with `/`. */
  rel: string;
  /** The file does not exist yet (SvelteKit without `hooks.client`): the plan is against an empty file. */
  create: boolean;
  result: EditResult;
  /** The file is created with the header of a file the wizard wrote (and holds nothing else). */
  dirNew: boolean;
}

const slashed = (io: FsIo, root: string, file: string): string => io.path.relative(root, file).split(io.path.sep).join('/');

/** The frameworks whose entry takes the `import`: the Next.js App Router has its own plan (the layout), Nuxt a plugin, the rest a step by hand. */
export function editsEntry(web: Pick<WebDetection, 'framework' | 'router' | 'entry'>): boolean {
  switch (web.framework) {
    case 'vite':
    case 'cra':
    case 'angular':
    case 'sveltekit':
    case 'vue-cli':
    case 'solidstart':
      return true;
    case 'next':
      return web.router === 'pages';
    case 'remix':
    case 'react-router':
      return web.entry !== null;
    case 'nuxt':
    case 'astro':
    case 'other':
    case 'plain':
      return false;
    default:
      return exhaustive(web.framework);
  }
}

/** The line, as the file writes its imports. */
export const importLine = (path: string, quote = "'", semi = ';'): string => `import ${quote}${path}${quote}${semi}`;

export function manual(file: string | null, rel: string, why: string, path: string, create = false): EntryPlan {
  return {
    file,
    rel,
    create,
    dirNew: false,
    result: {
      kind: 'manual',
      why: `The client was not imported: ${why}. Add this line after your last import in ${rel}, so the module loads in the browser:`,
      snippet: importLine(path),
      file: file ?? rel,
    },
  };
}

/** Files that could be the entry in the same folder as `file`: the same name with another script extension. */
export function siblings(io: FsIo, file: string): string[] {
  const dir = io.path.dirname(file);
  const base = io.path.basename(file).replace(/\.[^.]+$/, '').toLowerCase();
  return listDir(io, dir)
    .filter((entry) => !entry.directory && SCRIPT_EXTENSIONS.some((ext) => entry.name.toLowerCase() === `${base}${ext}`))
    .map((entry) => entry.name);
}

/** The module is already imported by hand (outside the block): the same specifier, with or without an extension. */
function importedByHand(program: t.Program, text: string, path: string): boolean {
  const strip = (source: string): string => source.replace(/\.(?:[cm]?[jt]sx?)$/, '');
  const marked = (at: number): boolean => {
    const begin = text.lastIndexOf('@espresso-notify begin web-import', at);
    const end = text.lastIndexOf('@espresso-notify end web-import', at);
    return begin >= 0 && begin > end;
  };
  return program.body.some((node) => node.type === 'ImportDeclaration' && strip(node.source.value) === strip(path) && !marked(node.start ?? 0));
}

/** Plans the `import` of the client module in the entry of the app. `clientFile` is the absolute path of the module. */
export function planEntry(io: FsIo, root: string, web: Pick<WebDetection, 'framework' | 'router' | 'entry' | 'label' | 'entryWhy'>, clientFile: string, language: Language): EntryPlan {
  const guess = io.path.join(root, 'src', 'main');
  if (web.framework === 'sveltekit' && web.entry === null) return planHooksClient(io, root, clientFile, language);
  if (!editsEntry(web)) {
    const rel = web.entry ?? 'the entry point of your app';
    return manual(web.entry ? io.path.join(root, ...web.entry.split('/')) : null, rel, `the wizard does not edit the entry of ${web.label || FRAMEWORK_LABELS[web.framework]}`, importPathFrom(io, web.entry ? io.path.join(root, ...web.entry.split('/')) : guess, clientFile));
  }
  if (web.entry === null) return manual(null, 'the entry point of your app', web.entryWhy ?? 'no entry point was found', importPathFrom(io, guess, clientFile));
  const file = io.path.join(root, ...web.entry.split('/'));
  const rel = web.entry;
  const path = importPathFrom(io, file, clientFile);
  const found = siblings(io, file);
  if (found.length > 1 && !namedByHtml(io, root, file)) {
    return manual(file, rel, `more than one file could be the entry (${found.join(', ')})`, path);
  }
  const source = loadInside(io, root, file);
  if (isUnsafe(source)) return manual(file, rel, source.why, path);
  return planImportIn(source, path);
}

/** The page names the entry in a `<script type="module" src>`: then no other file of that name is a candidate. */
function namedByHtml(io: FsIo, root: string, file: string): boolean {
  const html = readInside(io, root, 'index.html');
  if (typeof html !== 'string') return false;
  const name = io.path.basename(file).toLowerCase();
  return (html.match(/<script\b[^>]*>/gi) ?? []).some((tag) => /\btype\s*=\s*["']module["']/i.test(tag) && tag.toLowerCase().includes(`/${name}`));
}

/** The edit of one loaded source: the block with the `import`, "already" when the module is imported, a step by hand when the place is not clear. */
export function planImportIn(source: Source, path: string): EntryPlan {
  const { text, ast, rel, file } = source;
  const base = { file, rel, create: false, dirNew: false };
  if (importedByHand(ast.program, text, path)) {
    return { ...base, result: { kind: 'already', why: `${rel} already imports the client module.` } };
  }
  const anchor: number | Unsafe = importAnchor(text, ast.program);
  if (isUnsafe(anchor)) return manual(file, rel, anchor.why, path);
  const style = styleOf(text, ast.program);
  const spec: BlockSpec = { file: rel, tag: IMPORT_TAG, comment: '//', anchor, body: importLine(path, style.quote, style.semi) };
  const result = mergeBlock(text, spec);
  if (result.kind === 'manual') return { ...base, result: { ...result, why: `The client was not imported: ${result.why} Add this line after your last import in ${rel}.`, snippet: importLine(path, style.quote, style.semi) } };
  return { ...base, result };
}

/** SvelteKit without `src/hooks.client.*`: a file that holds only the `import`, made with the header of a file the wizard wrote. */
function planHooksClient(io: FsIo, root: string, clientFile: string, language: Language): EntryPlan {
  const srcName = listDir(io, root).find((entry) => entry.directory && entry.name.toLowerCase() === 'src')?.name;
  const rel = `src/hooks.client.${language}`;
  if (!srcName) return manual(null, rel, 'the app has no src folder', importPathFrom(io, io.path.join(root, 'src', `hooks.client.${language}`), clientFile));
  const file = io.path.join(root, srcName, `hooks.client.${language}`);
  const body = `${importLine(importPathFrom(io, file, clientFile))}\n`;
  const text = `${createdHeader('//', body, false)}\n${body}`;
  return { file, rel, create: true, dirNew: false, result: { kind: 'edit', splices: [{ start: 0, end: 0, text, why: 'create the client hook that loads the module' }] } };
}
