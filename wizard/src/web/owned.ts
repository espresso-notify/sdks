/**
 * What the web flows write, recognised from the code (no comment is read): the `import` of the client module in the entry, the
 * `<EspressoNotify />` of a Next.js layout and its import, the processed `<script>` of an Astro layout, and the files the flow
 * creates (the client module, the component, the Nuxt plugin, `hooks.client`, `entry.client`, the worker). Registered with
 * the engine for a second run and for `--undo`.
 */
import { registerCreated, type CreatedContext } from '../engine/created';
import { lineStartOf, registerRecogniser, wholeLines, type Owned, type Trace } from '../engine/owned';
import type { FsIo } from '../detect/fsutil';
import { baseOf, importsName, isRelative, own, readScript, SCRIPT, unused, walk, withoutKey } from '../js/owned';
import { CLIENT_BASE, clientBody, COMPONENT_NAME, componentBody, pluginBody } from './client-module';
import { REACT_ROUTER_ENTRY_CLIENT, REMIX_ENTRY_CLIENT } from './react-entry';
import { readPackageWorker, WORKER_MARKERS } from './service-worker';

/** The import of the client module and the component of a Next.js layout. */
export function ownedInWebScript(text: string, rel: string): Owned[] {
  if (!text.includes(CLIENT_BASE) && !text.includes(COMPONENT_NAME)) return [];
  const script = readScript(text, rel);
  if (!script) return [];
  walk(script.program.body, (node) => {
    if (node.type !== 'JSXElement') return;
    const opening = node.openingElement;
    if (!opening.selfClosing || opening.attributes.length > 0 || opening.name.type !== 'JSXIdentifier' || opening.name.name !== COMPONENT_NAME) return;
    const start = node.start ?? 0;
    const end = node.end ?? 0;
    const lines = wholeLines(text, start, end);
    if (lines) script.found.push({ id: 'web-component', class: 'distinctive', ...lines, snippet: `<${COMPONENT_NAME} />` });
    // `<body><EspressoNotify />{children}</body>` on one line: the component went in right after the opening tag.
    else if (/<body\b[^<>]*>$/.test(text.slice(lineStartOf(text, start), start))) script.found.push({ id: 'web-component', class: 'distinctive', start, end, snippet: `<${COMPONENT_NAME} />` });
  });
  for (const node of script.imports) {
    const source = node.source.value;
    if (!isRelative(source)) continue;
    if (baseOf(source) === CLIENT_BASE && node.specifiers.length === 0) own(script, node, 'web-import');
    else if (baseOf(source) === COMPONENT_NAME && node.specifiers.length === 1 && importsName(node.specifiers[0], COMPONENT_NAME) && unused(script, COMPONENT_NAME)) own(script, node, 'web-import');
  }
  return script.found;
}

/** The processed `<script>` of an Astro layout that holds only the import of the client module. */
export function ownedInAstro(text: string): Owned[] {
  const found: Owned[] = [];
  const pattern = /(^|\n)(<script>[ \t]*\r?\n[ \t]*import[ \t]+(['"])(\.{1,2}\/[^'"\n]*)\3;?[ \t]*\r?\n<\/script>[ \t]*(?:\r?\n|$))/g;
  for (let m = pattern.exec(text); m; m = pattern.exec(text)) {
    if (baseOf(m[4]) !== CLIENT_BASE) continue;
    const start = m.index + m[1].length;
    found.push({ id: 'web-import', class: 'distinctive', start, end: start + m[2].length, snippet: m[2].trim() });
  }
  return found;
}

/**
 * The import of the client module and the component written in a form that is not the wizard's (with names imported, with
 * attributes): `--undo` lists each line to remove by hand and never removes it.
 */
export function tracesInWebScript(text: string, rel: string, owned: readonly Owned[]): Trace[] {
  if (!text.includes(CLIENT_BASE) && !text.includes(COMPONENT_NAME)) return [];
  const script = readScript(text, rel);
  if (!script) return [];
  const lines = new Set<number>();
  const mark = (at: number): void => {
    if (!owned.some((o) => at >= o.start && at < o.end)) lines.add(text.slice(0, at).split('\n').length);
  };
  for (const node of script.imports) {
    const source = node.source.value;
    if (isRelative(source) && (baseOf(source) === CLIENT_BASE || baseOf(source) === COMPONENT_NAME)) mark(node.start ?? 0);
  }
  walk(script.program.body, (node) => {
    if (node.type === 'JSXOpeningElement' && node.name.type === 'JSXIdentifier' && node.name.name === COMPONENT_NAME) mark(node.start ?? 0);
  });
  const all = text.split('\n');
  return [...lines].sort((a, b) => a - b).map((line) => ({ line, text: (all[line - 1] ?? '').trim() }));
}

const notNative = (rel: string): boolean => !/^(?:ios|android)\//i.test(rel);
registerRecogniser({ name: 'web', applies: (rel) => SCRIPT.test(rel) && notNative(rel) && !/^app\.config\.[cm]?[jt]s$/i.test(rel), find: ownedInWebScript, traces: tracesInWebScript });
registerRecogniser({ name: 'astro', applies: (rel) => /\.astro$/i.test(rel), find: (text) => ownedInAstro(text) });

/** `base` with `line` added after its last top-level `import` line (what the wizard does to the default `entry.client`). */
export function withImportAfterLastImport(base: string, line: string): string {
  const lines = base.split('\n');
  let last = -1;
  lines.forEach((text, i) => {
    if (/^import\b/.test(text)) last = i;
  });
  lines.splice(last + 1, 0, line);
  return lines.join('\n');
}

/** The relative import of the client module, as the wizard writes it in a file it creates. */
const clientImport = (text: string): string | null => /^import '(\.{1,2}\/(?:[^'\n]*\/)?espresso-notify)';$/m.exec(text)?.[1] ?? null;
const CLIENT_DIRS = '(?:src\\/lib|lib|src\\/utils|utils|src)';

registerCreated({
  id: 'client-module',
  path: new RegExp(`^${CLIENT_DIRS}\\/espresso-notify\\.(?:ts|js)$`, 'i'),
  claims: (text) => text.includes('@espresso-notify/web'),
  matches: (text, rel) => withoutKey(text) === withoutKey(clientBody('pk_x', /\.ts$/i.test(rel) ? 'ts' : 'js')),
  // `lib/` at the root is the folder the flow makes when the app has none of the five; the others were the app's.
  ownFolder: (rel) => /^lib\//i.test(rel),
});
registerCreated({ id: 'next-component', path: new RegExp(`^${CLIENT_DIRS}\\/EspressoNotify\\.(?:tsx|jsx)$`, 'i'), matches: (text) => text === componentBody() });
registerCreated({
  id: 'nuxt-plugin',
  path: /^(?:app\/)?plugins\/espresso-notify\.client\.(?:ts|js)$/i,
  matches: (text) => {
    const path = clientImport(text);
    return path !== null && text === pluginBody(path);
  },
});
registerCreated({
  id: 'hooks-client',
  path: /^src\/hooks\.client\.(?:ts|js)$/i,
  shared: true,
  matches: (text) => {
    const path = clientImport(text);
    return path !== null && text === `import '${path}';\n`;
  },
});
registerCreated({
  id: 'entry-client',
  path: /^app\/entry\.client\.(?:tsx|jsx)$/i,
  shared: true,
  matches: (text) => {
    const path = clientImport(text);
    return path !== null && [REMIX_ENTRY_CLIENT, REACT_ROUTER_ENTRY_CLIENT].some((base) => text === withImportAfterLastImport(base, `import '${path}';`));
  },
});

/** The worker of the package the app installed. */
function packageWorker(context: CreatedContext | null): Buffer | null {
  if (!context) return null;
  const read = readPackageWorker(context.io as unknown as FsIo, context.root);
  return read.ok ? read.bytes : null;
}

registerCreated({
  id: 'worker',
  path: /(?:^|\/)push\/espressonotify\/espresso-notify-sw\.js$/i,
  claims: (text) => WORKER_MARKERS.every((marker) => text.includes(marker)),
  matches: (text, _rel, context) => {
    const bytes = packageWorker(context);
    return bytes !== null && text === bytes.toString('utf8');
  },
  ownFolder: true,
});
