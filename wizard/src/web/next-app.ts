/**
 * The layout of the Next.js App Router (SWW-03.4): `<EspressoNotify />` goes in as the first child of the one `<body>` of the
 * file, with its `import`, in blocks marked `web-component` and `web-import`. The layout is a server component, so it does not
 * import the module itself: the client component does, and it runs only in the browser. Babel only locates; the file is never
 * printed again. A layout whose `<body>` is not in this file, is there twice, or shares its line with other code is not edited:
 * the exact lines are a step by hand.
 *
 * `<body>{children}</body>` on one line (what `create-next-app` writes) cannot take a line between its tags without breaking
 * it, so the line is replaced by the block that holds the same `<body>` opened over three lines; the mark keeps the old line
 * and `--undo` puts it back byte for byte.
 */
import type * as t from '@babel/types';
import type { FsIo } from '../detect/fsutil';
import { mergeBlock, replaceWithBlock, type BlockSpec } from '../engine/markers';
import { findBlocks, markHash } from '../engine/marks';
import type { EditResult, Splice } from '../engine/splice';
import { importAnchor, isUnsafe, lineIndent, load, nextLine, restIsBlank, styleOf, type Source, type Unsafe } from '../js/root-component';
import { COMPONENT_NAME, importPathFrom } from './client-module';
import { IMPORT_TAG } from './entry';

export const COMPONENT_TAG = 'web-component';

export interface NextLayoutPlan {
  file: string | null;
  rel: string;
  result: EditResult;
}

function walk(node: t.Node, visit: (node: t.Node, parent: t.Node | null) => void, parent: t.Node | null = null): void {
  visit(node, parent);
  for (const [key, value] of Object.entries(node)) {
    if (key === 'loc' || key.endsWith('Comments')) continue;
    for (const child of Array.isArray(value) ? value : [value]) {
      if (child && typeof child === 'object' && typeof (child as { type?: unknown }).type === 'string') walk(child as t.Node, visit, node);
    }
  }
}

const isBody = (node: t.Node): node is t.JSXElement => node.type === 'JSXElement' && node.openingElement.name.type === 'JSXIdentifier' && node.openingElement.name.name === 'body';

const snippetOf = (path: string, quote = "'", semi = ';'): string =>
  [`import { ${COMPONENT_NAME} } from ${quote}${path}${quote}${semi}`, '', '// as the first child of <body> in the layout:', `<${COMPONENT_NAME} />`].join('\n');

function manual(file: string | null, rel: string, why: string, path: string, style?: { quote: string; semi: string }): NextLayoutPlan {
  return {
    file,
    rel,
    result: {
      kind: 'manual',
      why: `The layout was not changed: ${why.replace(/\.$/, '')}. Add the import after your last import in ${rel}, and the component as the first child of <body>:`,
      snippet: snippetOf(path, style?.quote, style?.semi),
      file: file ?? rel,
    },
  };
}

interface Found {
  body: t.JSXElement;
  parent: t.Node | null;
}

/** The one `<body>` of the file. */
function onlyBody(source: Source): Found | Unsafe {
  const found: Found[] = [];
  walk(source.ast.program, (node, parent) => {
    if (isBody(node)) found.push({ body: node, parent });
  });
  if (found.length === 0) return { why: `${source.rel} has no <body> (it may be in a component the layout imports)` };
  if (found.length > 1) return { why: `${source.rel} has more than one <body>` };
  return found[0];
}

/** The unit of indentation of the file: what the `<body>` adds to its parent when they are on lines of their own, else a tab or two spaces. */
function unitOf(text: string, found: Found, indent: string): string {
  const parent = found.parent;
  if (parent && parent.type === 'JSXElement' && parent.start !== null && parent.start !== undefined) {
    const parentIndent = lineIndent(text, parent.start);
    if (indent.length > parentIndent.length && indent.startsWith(parentIndent) && lineIndent(text, found.body.start ?? 0) === indent) return indent.slice(parentIndent.length);
  }
  return indent.includes('\t') ? '\t' : '  ';
}

const lineStartOf = (text: string, at: number): number => text.lastIndexOf('\n', at - 1) + 1;

/** Whether the component or its import was written by hand, outside the blocks of the wizard. */
function writtenByHand(source: Source): { element: boolean; imported: boolean } {
  const { text, ast } = source;
  const blocks = findBlocks(text).blocks.filter((b) => b.tag === COMPONENT_TAG || b.tag === IMPORT_TAG);
  const inside = (at: number): boolean => blocks.some((b) => at >= b.start && at < b.end);
  let element = false;
  walk(ast.program, (node) => {
    if (node.type === 'JSXOpeningElement' && node.name.type === 'JSXIdentifier' && node.name.name === COMPONENT_NAME && !inside(node.start ?? 0)) element = true;
  });
  const imported = ast.program.body.some((node) => node.type === 'ImportDeclaration' && node.specifiers.some((s) => s.local.name === COMPONENT_NAME) && !inside(node.start ?? 0));
  return { element, imported };
}

/** The edit of one loaded layout; `path` is the import path of the client component seen from the layout. */
export function planLayoutIn(source: Source, path: string): NextLayoutPlan {
  const { text, ast, rel, file } = source;
  const style = styleOf(text, ast.program);
  const fail = (why: string): NextLayoutPlan => manual(file, rel, why, path, style);
  const marks = findBlocks(text);
  const mark = (tag: string) => marks.blocks.find((b) => b.tag === tag);
  const spoiled = (tag: string): boolean => marks.malformed.some((p) => p.tag === tag);
  if (spoiled(COMPONENT_TAG) || spoiled(IMPORT_TAG)) return fail('the marks of the wizard in this file are not well formed');

  const hand = writtenByHand(source);
  const component = mark(COMPONENT_TAG);
  if (hand.element && !component) {
    const note: EditResult = hand.imported ? { kind: 'already', why: `${rel} already renders ${COMPONENT_NAME}.` } : { kind: 'manual', why: `${rel} renders ${COMPONENT_NAME} but does not import it from the module the wizard wrote.`, snippet: snippetOf(path, style.quote, style.semi), file };
    return { file, rel, result: note };
  }

  const importBody = `import { ${COMPONENT_NAME} } from ${style.quote}${path}${style.quote}${style.semi}`;
  const results: EditResult[] = [];
  const importMark = mark(IMPORT_TAG);
  if (!hand.imported || importMark) {
    const anchor: number | Unsafe = importMark ? 0 : importAnchor(text, ast.program);
    if (isUnsafe(anchor)) return fail(anchor.why);
    results.push(mergeBlock(text, { file: rel, tag: IMPORT_TAG, comment: '//', anchor: typeof anchor === 'number' ? anchor : null, body: importBody }));
  }

  if (component) {
    // The block is there: what it holds decides, not the file as it reads now (a one-line body was rewritten into the block).
    const expected = markHash(component.body);
    results.push(component.intact && expected === component.sha && /<EspressoNotify\b/.test(component.body) ? { kind: 'already', why: `The block "${COMPONENT_TAG}" is already in ${rel}.` } : { kind: 'manual', why: `The block "${COMPONENT_TAG}" in ${rel} was edited after the wizard wrote it.`, snippet: snippetOf(path, style.quote, style.semi), file: rel });
  } else {
    const found = onlyBody(source);
    if (isUnsafe(found)) return fail(found.why);
    const { body } = found;
    const opening = body.openingElement;
    if (opening.selfClosing || !body.closingElement) return fail('the <body> has no children to put the component before');
    const start = body.start ?? 0;
    const openEnd = opening.end ?? 0;
    const lineStart = lineStartOf(text, start);
    const indent = lineIndent(text, start);
    const unit = unitOf(text, found, indent);
    const childIndent = `${indent}${unit}`;
    if (restIsBlank(text, openEnd)) {
      const anchor = nextLine(text, openEnd);
      if (anchor === null) return fail('the <body> ends on its first line');
      const first = body.children.find((c) => !(c.type === 'JSXText' && c.value.trim() === ''));
      const firstIndent = first && first.start !== null && first.start !== undefined && text.slice(lineStartOf(text, first.start), first.start).trim() === '' ? lineIndent(text, first.start) : childIndent;
      const spec: BlockSpec = { file: rel, tag: COMPONENT_TAG, comment: '{/*', anchor, body: `${firstIndent}<${COMPONENT_NAME} />`, indent: firstIndent };
      results.push(mergeBlock(text, spec));
    } else {
      const closing = body.closingElement;
      const end = closing.end ?? 0;
      const lineEnd = text.indexOf('\n', end) < 0 ? text.length : text.indexOf('\n', end);
      const alone = text.slice(lineStart, start).trim() === '' && text.slice(end, lineEnd).trim() === '' && !text.slice(start, end).includes('\n');
      if (!alone) return fail('the <body> shares its line with other code');
      const inner = text.slice(openEnd, closing.start ?? end).trim();
      const lines = [`${indent}${text.slice(start, openEnd)}`, `${childIndent}<${COMPONENT_NAME} />`, ...(inner === '' ? [] : [`${childIndent}${inner}`]), `${indent}</body>`];
      const spec: BlockSpec = { file: rel, tag: COMPONENT_TAG, comment: '{/*', anchor: null, body: lines.join('\n'), indent };
      const range = { start: lineStart, end: nextLine(text, start) ?? text.length };
      results.push(replaceWithBlock(text, spec, range));
    }
  }

  const stuck = results.find((r) => r.kind === 'manual');
  if (stuck && stuck.kind === 'manual') return fail(stuck.why);
  const splices: Splice[] = [];
  for (const r of results) if (r.kind === 'edit') splices.push(...r.splices);
  if (splices.length === 0) return { file, rel, result: { kind: 'already', why: `${rel} already renders ${COMPONENT_NAME}.` } };
  return { file, rel, result: { kind: 'edit', splices } };
}

/** Plans the layout at `layoutRel` (from the app folder) for the client component `componentFile`. */
export function planNextLayout(io: FsIo, root: string, layoutRel: string | null, componentFile: string): NextLayoutPlan {
  const guess = io.path.join(root, 'app', 'layout.tsx');
  if (layoutRel === null) return manual(null, 'app/layout', 'no layout was found', importPathFrom(io, guess, componentFile));
  const file = io.path.join(root, ...layoutRel.split('/'));
  const path = importPathFrom(io, file, componentFile);
  const source = load(io, root, file);
  if (isUnsafe(source)) return manual(file, layoutRel, source.why, path);
  return planLayoutIn(source, path);
}
