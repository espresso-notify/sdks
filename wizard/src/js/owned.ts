/**
 * What the JavaScript flows write, recognised from the AST (no comment is read): the imports and the call of the hook in the
 * root component, the background handler of `index.js`, and the key file the wizard creates. Registered with the engine, so a
 * second run and `--undo` find the same edits the run made. The same text inside a comment or a string is nothing.
 */
import { parse } from '@babel/parser';
import type * as t from '@babel/types';
import { registerCreated } from '../engine/created';
import { lineStartOf, registerRecogniser, wholeLines, type Owned, type Trace } from '../engine/owned';
import { ownedInCodeConfig } from './app-config-plugin';
import { configBody, CONFIG_FILE_BASE, keyOf, withoutKey } from './config-file';
import { COMMENT as BG_COMMENT, NOTIFY_KIT } from './index-background-handler';
import { HOOK_SOURCE, KEY_NAME } from './root-component';

export const SCRIPT = /\.(?:[cm]?[jt]sx?)$/i;
export const isRelative = (source: string): boolean => source.startsWith('./') || source.startsWith('../');
/** The last part of an import path, without the extension (`../lib/espresso-notify.ts` is `espresso-notify`). */
export const baseOf = (source: string): string => source.replace(SCRIPT, '').split('/').pop() ?? '';

export function walk(node: unknown, visit: (node: t.Node, parent: t.Node | null) => void, parent: t.Node | null = null): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const child of node) walk(child, visit, parent);
    return;
  }
  const n = node as t.Node;
  if (typeof n.type !== 'string') return;
  visit(n, parent);
  for (const key of Object.keys(n)) {
    if (key === 'loc' || key.endsWith('Comments') || key === 'extra') continue;
    walk((n as unknown as Record<string, unknown>)[key], visit, n);
  }
}

/** Whether `spec` imports `name` under the same name, as a value. */
export const importsName = (spec: t.ImportDeclaration['specifiers'][number], name: string): boolean =>
  spec.type === 'ImportSpecifier' && spec.importKind !== 'type' && spec.local.name === name && (spec.imported.type === 'Identifier' ? spec.imported.name : spec.imported.value) === name;

export interface Script {
  text: string;
  program: t.Program;
  imports: t.ImportDeclaration[];
  /** Where each name is used, outside the import lines. */
  uses: Map<string, number[]>;
  found: Owned[];
}

/** The parsed file, or `null` when Babel cannot read it (then nothing is recognised). */
export function readScript(text: string, rel: string): Script | null {
  let program: t.Program;
  try {
    program = parse(text, { sourceType: 'unambiguous', plugins: /\.ts$/i.test(rel) ? ['typescript'] : ['typescript', 'jsx'], errorRecovery: false }).program;
  } catch {
    return null;
  }
  const uses = new Map<string, number[]>();
  walk(program.body, (node, parent) => {
    if ((node.type === 'Identifier' || node.type === 'JSXIdentifier') && parent?.type !== 'ImportSpecifier' && parent?.type !== 'ImportDefaultSpecifier') {
      const list = uses.get(node.name) ?? [];
      list.push(node.start ?? 0);
      uses.set(node.name, list);
    }
  });
  const imports = program.body.filter((node): node is t.ImportDeclaration => node.type === 'ImportDeclaration');
  return { text, program, imports, uses, found: [] };
}

/** Whether nothing of the file uses `name`, besides what was already recognised. */
export const unused = (script: Script, name: string): boolean => (script.uses.get(name) ?? []).every((at) => script.found.some((owned) => at >= owned.start && at < owned.end));

/** Records the whole lines of `node` (from `from`, when the lines start above it) as a distinctive edit. */
export function own(script: Script, node: t.Node, id: string, from?: number): void {
  const lines = wholeLines(script.text, from ?? node.start ?? 0, node.end ?? 0);
  if (lines) script.found.push({ id, class: 'distinctive', ...lines, snippet: script.text.slice(lines.start, lines.end).trim() });
}

/** The hook, its imports and the background handler. */
export function ownedInScript(text: string, rel: string): Owned[] {
  if (!/usePushNotifications|onBackgroundEvent|ESPRESSO_PUBLIC_KEY/.test(text)) return [];
  const script = readScript(text, rel);
  if (!script) return [];
  const kit = script.imports.find((node) => node.source.value === NOTIFY_KIT && node.specifiers.length === 1 && node.specifiers[0].type === 'ImportDefaultSpecifier');
  const kitLocal = kit?.specifiers[0].local.name;
  walk(script.program.body, (node) => {
    if (node.type !== 'ExpressionStatement' || node.expression.type !== 'CallExpression') return;
    const call = node.expression;
    const [arg] = call.arguments;
    if (call.callee.type === 'Identifier' && call.callee.name === 'usePushNotifications' && call.arguments.length === 1 && arg.type === 'ObjectExpression' && arg.properties.length === 1) {
      const prop = arg.properties[0];
      if (prop.type === 'ObjectProperty' && !prop.computed && prop.key.type === 'Identifier' && prop.key.name === 'projectId' && prop.value.type === 'Identifier' && prop.value.name === KEY_NAME) own(script, node, 'root-hook');
      return;
    }
    const callee = call.callee;
    if (
      kitLocal &&
      callee.type === 'MemberExpression' &&
      !callee.computed &&
      callee.object.type === 'Identifier' &&
      callee.object.name === kitLocal &&
      callee.property.type === 'Identifier' &&
      callee.property.name === 'onBackgroundEvent' &&
      call.arguments.length === 1 &&
      arg.type === 'ArrowFunctionExpression' &&
      arg.async &&
      arg.params.length === 0 &&
      arg.body.type === 'BlockStatement' &&
      text.slice(arg.body.start ?? 0, arg.body.end ?? 0) === '{}'
    ) {
      // The line of explanation the wizard writes above the call goes with it.
      const start = lineStartOf(text, node.start ?? 0);
      const above = start > 0 ? lineStartOf(text, start - 1) : start;
      own(script, node, 'bg-handler', start > 0 && text.slice(above, start).trim() === BG_COMMENT ? above : undefined);
    }
  });
  // The imports, each only when nothing else in the file uses what it brings.
  for (const node of script.imports) {
    const source = node.source.value;
    if (source === HOOK_SOURCE && node.specifiers.length === 1 && importsName(node.specifiers[0], 'usePushNotifications') && unused(script, 'usePushNotifications')) own(script, node, 'root-import');
    else if (isRelative(source) && baseOf(source) === CONFIG_FILE_BASE && node.specifiers.length === 1 && importsName(node.specifiers[0], KEY_NAME) && unused(script, KEY_NAME)) own(script, node, 'root-import');
    else if (node === kit && kitLocal && script.found.some((owned) => owned.id === 'bg-handler') && unused(script, kitLocal)) own(script, node, 'bg-handler-import');
  }
  return script.found;
}

/**
 * The hook and its imports written in a form that is not the wizard's (the person changed the call, or wrote it by hand): each
 * `usePushNotifications(...)` call, import of the hooks entry, and import of the key name from the key file outside `owned`.
 * `--undo` lists them; it never removes them.
 */
export function tracesInScript(text: string, rel: string, owned: readonly Owned[]): Trace[] {
  if (!/usePushNotifications|ESPRESSO_PUBLIC_KEY/.test(text)) return [];
  const script = readScript(text, rel);
  if (!script) return [];
  const covered = (at: number): boolean => owned.some((o) => at >= o.start && at < o.end);
  const lines = new Set<number>();
  const mark = (node: t.Node): void => {
    const at = node.start ?? 0;
    if (!covered(at)) lines.add(text.slice(0, at).split('\n').length);
  };
  for (const node of script.imports) {
    const source = node.source.value;
    if (source === HOOK_SOURCE) mark(node);
    else if (isRelative(source) && baseOf(source) === CONFIG_FILE_BASE && node.specifiers.some((spec) => importsName(spec, KEY_NAME))) mark(node);
  }
  walk(script.program.body, (node) => {
    if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === 'usePushNotifications') mark(node);
  });
  const all = text.split('\n');
  return [...lines].sort((a, b) => a - b).map((line) => ({ line, text: (all[line - 1] ?? '').trim() }));
}

export { keyOf, withoutKey };

registerRecogniser({ name: 'code-config', applies: (rel) => /^app\.config\.[cm]?[jt]s$/i.test(rel), find: ownedInCodeConfig });
registerRecogniser({ name: 'js', applies: (rel) => SCRIPT.test(rel) && !/^app\.config\.[cm]?[jt]s$/i.test(rel) && !/^(?:ios|android)\//i.test(rel), find: ownedInScript, traces: tracesInScript });

registerCreated({
  id: 'key-file',
  path: /^(?:src\/)?configs?\/espresso-notify\.(?:ts|js)$/i,
  claims: (text) => keyOf(text) !== null,
  matches: (text) => withoutKey(text) === withoutKey(configBody('pk_x')),
  ownFolder: true,
});
