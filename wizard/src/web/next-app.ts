/**
 * The layout of the Next.js App Router (SWW-03.4): `<EspressoNotify />` goes in as the first child of the one `<body>` of the
 * file, with its `import`, and nothing that marks them: the element and its import are what a second run and `--undo` read.
 * The layout is a server component, so it does not import the module itself: the client component does, and it runs only in
 * the browser. Babel only locates; the file is never printed again. A layout whose `<body>` is not in this file, is there
 * twice, or shares its line with other code is not edited: the exact lines are a step by hand.
 *
 * `<body>{children}</body>` on one line (what `create-next-app` writes) takes the element inline, right after the opening tag
 * (`<body><EspressoNotify />{children}</body>`), so no line of the person is rewritten and `--undo` takes out exactly that text.
 */
import type * as t from '@babel/types';
import type { FsIo } from '../detect/fsutil';
import { insertSnippet } from '../engine/insert';
import type { EditResult, Splice } from '../engine/splice';
import { importAnchor, isUnsafe, lineIndent, load, nextLine, restIsBlank, styleOf, type Source, type Unsafe } from '../js/root-component';
import { COMPONENT_NAME, importPathFrom } from './client-module';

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

/** Whether the component and its import are in the file (written by the wizard or by hand: the code is the only proof). */
function present(source: Source): { element: boolean; imported: boolean } {
  const { ast } = source;
  let element = false;
  walk(ast.program, (node) => {
    if (node.type === 'JSXOpeningElement' && node.name.type === 'JSXIdentifier' && node.name.name === COMPONENT_NAME) element = true;
  });
  const imported = ast.program.body.some((node) => node.type === 'ImportDeclaration' && node.specifiers.some((s) => s.local.name === COMPONENT_NAME));
  return { element, imported };
}

/** The edit of one loaded layout; `path` is the import path of the client component seen from the layout. */
export function planLayoutIn(source: Source, path: string): NextLayoutPlan {
  const { text, ast, rel, file } = source;
  const style = styleOf(text, ast.program);
  const fail = (why: string): NextLayoutPlan => manual(file, rel, why, path, style);

  const found = present(source);
  if (found.element) {
    const note: EditResult = found.imported ? { kind: 'already', why: `${rel} already renders ${COMPONENT_NAME}.` } : { kind: 'manual', why: `${rel} renders ${COMPONENT_NAME} but does not import it from the module the wizard wrote.`, snippet: snippetOf(path, style.quote, style.semi), file };
    return { file, rel, result: note };
  }

  const results: EditResult[] = [];
  if (!found.imported) {
    const anchor: number | Unsafe = importAnchor(text, ast.program);
    if (isUnsafe(anchor)) return fail(anchor.why);
    results.push(insertSnippet(text, { file: rel, anchor, body: `import { ${COMPONENT_NAME} } from ${style.quote}${path}${style.quote}${style.semi}`, why: `import ${COMPONENT_NAME}` }));
  }

  const body = onlyBody(source);
  if (isUnsafe(body)) return fail(body.why);
  const opening = body.body.openingElement;
  if (opening.selfClosing || !body.body.closingElement) return fail('the <body> has no children to put the component before');
  const start = body.body.start ?? 0;
  const openEnd = opening.end ?? 0;
  const indent = lineIndent(text, start);
  const childIndent = `${indent}${unitOf(text, body, indent)}`;
  if (restIsBlank(text, openEnd)) {
    const anchor = nextLine(text, openEnd);
    if (anchor === null) return fail('the <body> ends on its first line');
    const first = body.body.children.find((c) => !(c.type === 'JSXText' && c.value.trim() === ''));
    const firstIndent = first && first.start !== null && first.start !== undefined && text.slice(lineStartOf(text, first.start), first.start).trim() === '' ? lineIndent(text, first.start) : childIndent;
    results.push(insertSnippet(text, { file: rel, anchor, body: `${firstIndent}<${COMPONENT_NAME} />`, why: `render ${COMPONENT_NAME} first in <body>` }));
  } else {
    const closing = body.body.closingElement;
    const end = closing.end ?? 0;
    const lineEnd = text.indexOf('\n', end) < 0 ? text.length : text.indexOf('\n', end);
    const alone = text.slice(lineStartOf(text, start), start).trim() === '' && text.slice(end, lineEnd).trim() === '' && !text.slice(start, end).includes('\n');
    if (!alone) return fail('the <body> shares its line with other code');
    results.push(insertSnippet(text, { file: rel, anchor: openEnd, body: `<${COMPONENT_NAME} />`, inline: true, why: `render ${COMPONENT_NAME} first in <body>` }));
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
