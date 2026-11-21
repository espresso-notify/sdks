/**
 * The plugins in an Expo config written as code (`app.config.ts`, `.js`, `.mjs`, `.cjs`). The file is read with `@babel/parser`
 * only: it is never run, required or transpiled, and nothing it imports is read (WAC-13). Babel locates the object Expo gets
 * and the edit is a text splice at the offsets of the AST, so every byte outside the inserted text stays as the person wrote it
 * (comments, quotes, indentation, trailing commas): the same guarantee a printer such as recast gives, without a second bundled
 * library. No marker comment is written; a second run and `--undo` find the plugin from the AST.
 *
 * Where the plugins go (`locate`):
 * - the value exported (`export default`, `module.exports`, `exports.default`), through `as`, `satisfies`, `!`, parentheses,
 *   a same-file `const` or function, a call (`defineConfig({...})`, `withX({...})`: its first argument) and a function (arrow,
 *   expression or declaration, async or not: every value it returns) down to an object literal, and into its `expo` member;
 * - `plugins` that is a list written in the file (or a same-file `const` bound to one): the missing names are added to it;
 * - `plugins` that is any other expression: it becomes `[...(EXPR ?? []), <names>]`, with `EXPR` kept byte for byte;
 * - no `plugins` in an object that spreads the `config` Expo passes (filled from `app.json`), with no spread after it, and a
 *   static `app.json` or `app.config.json` beside it: the names go into that JSON file (the caller writes it);
 * - no `plugins` otherwise: a `plugins` member is added (after the last spread, as `[...(<config>.plugins ?? []), <names>]`
 *   when the object spreads the config).
 * A value the file does not hold (`export default require('./other')`, a function imported from another file), a file that does
 * not parse or is over the size cap is left alone: the person gets the exact line to add, and why (WAC-12).
 */
import { parse } from '@babel/parser';
import type * as t from '@babel/types';
import { isEspressoPlugin, PLUGIN, pluginCounts } from '../engine/json-insert';
import { wholeLines, type Owned } from '../engine/owned';
import { byteOffset, type EditResult, type Splice } from '../engine/splice';
import { MAX_SOURCE_BYTES } from './root-component';
import { composeInsertions, readCodeValues, type CodeSet } from './app-config-values';

type PathModule = { normalize(path: string): string };

export interface PrintedLine {
  stream: 'out' | 'err';
  text: string;
}

export interface CodeConfigInput {
  /** The name on disk (`app.config.ts`). */
  name: string;
  /** Its bytes, `null` when it could not be read. */
  bytes: Buffer | null;
  /** Why the file was not read at all (a symbolic link, outside the app folder, WAC-14): nothing is planned for it. */
  refused?: string;
  /** The static JSON config beside it (`app.json`, `app.config.json`) and its text, when there is one. */
  json: { name: string; text: string | null } | null;
  platform: string;
  pathModule: PathModule;
  /** The names the plugin list must hold; `[PLUGIN]` when not given. */
  plugins?: readonly string[];
  /** Identity values to write where the code does not set them (WAC-18); the caller read them as absent with `readCodeValues`. */
  sets?: (CodeSet & { label: string })[];
}

export interface CodeConfigOutcome {
  result: EditResult;
  /** "Check this" lines for the closing (exit 0). */
  checks: string[];
  /** What the wizard says while it plans. */
  lines: PrintedLine[];
  /** `json` when the names belong in the static JSON config beside the code (the code spreads it and sets no plugins). */
  route?: 'json';
  /** The names the edit adds, when it is an edit. */
  added?: string[];
  /** The labels of `sets` the edit writes. */
  setsDone?: string[];
}

const line = (stream: PrintedLine['stream'], text: string): PrintedLine => ({ stream, text });
const quoted = JSON.stringify(PLUGIN);
const parseJson = (text: string): unknown => JSON.parse(text.replace(/^﻿/, ''));

function jsonPlugins(text: string): unknown[] | null {
  try {
    const json = parseJson(text) as Record<string, unknown> | null;
    if (json === null || typeof json !== 'object' || Array.isArray(json)) return null;
    const target = (json.expo ?? json) as Record<string, unknown>;
    return Array.isArray(target.plugins) ? (target.plugins as unknown[]) : [];
  } catch {
    return null;
  }
}

const specifierOf = (entry: unknown): unknown => (Array.isArray(entry) ? entry[0] : entry);

/** The first entry of `plugins` that is this plugin written with a backslash. */
export function backslashPlugin(plugins: unknown, pathModule: PathModule): unknown {
  if (!Array.isArray(plugins)) return undefined;
  return plugins.find((entry) => isEspressoPlugin(entry, pathModule) && String(specifierOf(entry)).includes('\\'));
}

// --- reading the code -----------------------------------------------------------------------------------------------------

/** The program of a code config, or `null` when Babel cannot read it. */
export function parseCodeConfig(text: string, name: string): t.Program | null {
  try {
    return parse(text, { sourceType: 'unambiguous', plugins: /\.ts$/i.test(name) ? ['typescript'] : ['typescript', 'jsx'], errorRecovery: false }).program;
  } catch {
    return null;
  }
}

export function unwrap(node: t.Node | null | undefined): t.Node | null | undefined {
  let current = node;
  while (current && (current.type === 'TSAsExpression' || current.type === 'TSSatisfiesExpression' || current.type === 'TSNonNullExpression' || current.type === 'ParenthesizedExpression' || current.type === 'TSTypeAssertion')) current = current.expression;
  return current;
}

export const keyName = (property: t.ObjectProperty | t.ObjectMethod): string | null =>
  property.computed ? null : property.key.type === 'Identifier' ? property.key.name : property.key.type === 'StringLiteral' ? property.key.value : null;

/** The `return` statements of a function body, not those of the functions inside it. */
function returnsOf(node: unknown, found: t.ReturnStatement[]): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const child of node) returnsOf(child, found);
    return;
  }
  const n = node as t.Node;
  if (typeof n.type !== 'string') return;
  if (n.type === 'ReturnStatement') found.push(n);
  if (n.type === 'FunctionDeclaration' || n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression' || n.type === 'ClassDeclaration' || n.type === 'ClassExpression' || n.type === 'ObjectMethod' || n.type === 'ClassMethod') return;
  for (const key of Object.keys(n)) if (key !== 'loc' && !key.endsWith('Comments') && key !== 'extra') returnsOf((n as unknown as Record<string, unknown>)[key], found);
}

/** How the code names the `config` Expo passes to the function: a local name (`config` of `({ config })`), or `ctx.config`. */
export interface ConfigRef {
  /** Whether `node` is that config. */
  is(node: t.Node): boolean;
}

function configRefOf(fn: t.FunctionDeclaration | t.FunctionExpression | t.ArrowFunctionExpression): ConfigRef | null {
  const [first] = fn.params;
  if (!first) return null;
  const param = first.type === 'AssignmentPattern' ? first.left : first;
  if (param.type === 'Identifier') {
    const name = param.name;
    return { is: (node) => node.type === 'MemberExpression' && !node.computed && node.object.type === 'Identifier' && node.object.name === name && node.property.type === 'Identifier' && node.property.name === 'config' };
  }
  if (param.type === 'ObjectPattern') {
    for (const property of param.properties) {
      if (property.type !== 'ObjectProperty' || property.computed || property.key.type !== 'Identifier' || property.key.name !== 'config') continue;
      const value = property.value.type === 'AssignmentPattern' ? property.value.left : property.value;
      if (value.type === 'Identifier') {
        const name = value.name;
        return { is: (node) => node.type === 'Identifier' && node.name === name };
      }
    }
  }
  return null;
}

/** Where the names go in one object Expo gets. */
export type Target =
  | { kind: 'array'; array: t.ArrayExpression }
  | { kind: 'merge'; value: t.Node; shorthand: boolean }
  | { kind: 'member'; object: t.ObjectExpression; after: t.Node | null; config: t.Node | null }
  /** The names go into the static JSON config; `member` is the edit of the code when some other object needs one too. */
  | { kind: 'json'; member: { kind: 'member'; object: t.ObjectExpression; after: t.Node | null; config: t.Node | null } };

/** An object Expo may get, with the `config` its function was given (to tell a spread of it). */
export interface Scope {
  object: t.ObjectExpression;
  config: ConfigRef | null;
}

export type Located = { ok: true; targets: Target[]; objects: Scope[] } | { ok: false; why: string };

export interface Bindings {
  values: Map<string, t.Node | null | undefined>;
  imported: Set<string>;
}

export function bindingsOf(program: t.Program): Bindings {
  const values = new Map<string, t.Node | null | undefined>();
  const imported = new Set<string>();
  const declare = (node: t.Node): void => {
    if (node.type === 'VariableDeclaration') {
      for (const d of node.declarations) if (d.id.type === 'Identifier') values.set(d.id.name, d.init);
    } else if (node.type === 'FunctionDeclaration' && node.id) values.set(node.id.name, node);
  };
  for (const node of program.body) {
    if (node.type === 'ImportDeclaration') for (const spec of node.specifiers) imported.add(spec.local.name);
    else if (node.type === 'ExportNamedDeclaration' && node.declaration) declare(node.declaration);
    else declare(node);
  }
  return { values, imported };
}

/** The node the file exports as its config, or `null`. */
function exportedNode(program: t.Program): t.Node | null {
  let start: t.Node | null = null;
  for (const node of program.body) {
    if (node.type === 'ExportDefaultDeclaration') start = node.declaration;
    else if (node.type === 'ExpressionStatement' && node.expression.type === 'AssignmentExpression' && node.expression.operator === '=') {
      const left = node.expression.left;
      if (left.type !== 'MemberExpression' || left.computed || left.property.type !== 'Identifier') continue;
      if (left.object.type === 'Identifier' && left.object.name === 'module' && left.property.name === 'exports') start = node.expression.right;
      else if (left.object.type === 'Identifier' && left.object.name === 'exports' && left.property.name === 'default') start = node.expression.right;
      else if (left.object.type === 'MemberExpression' && !left.object.computed && left.object.object.type === 'Identifier' && left.object.object.name === 'module' && left.object.property.type === 'Identifier' && left.object.property.name === 'exports' && left.property.name === 'default') start = node.expression.right;
    }
  }
  return start;
}

/** Keys of an Expo config (`ExpoConfig` of `@expo/config-types`), and `expo`, the wrapper of app.json. */
const CONFIG_KEYS = new Set([
  'expo', 'name', 'slug', 'plugins', 'ios', 'android', 'web', 'extra', 'version', 'scheme', 'owner', 'sdkVersion', 'platforms',
  'orientation', 'icon', 'splash', 'updates', 'runtimeVersion', 'userInterfaceStyle', 'newArchEnabled', 'experiments', 'description',
]);

function looksLikeConfig(object: t.ObjectExpression): boolean {
  return object.properties.some((p) => p.type === 'SpreadElement' || ((p.type === 'ObjectProperty' || p.type === 'ObjectMethod') && CONFIG_KEYS.has(keyName(p) ?? '')));
}

const describeNode = (node: t.Node): string => {
  if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === 'require') return 'a require of another file';
  if (node.type === 'CallExpression') return 'the result of a call that has no object or function written in the file';
  if (node.type === 'Identifier') return `"${node.name}", which is not defined in the file`;
  const kinds: Record<string, string> = {
    ArrayExpression: 'a list, not an object',
    StringLiteral: 'a string, not an object',
    TemplateLiteral: 'a string, not an object',
    NumericLiteral: 'a number, not an object',
    MemberExpression: 'a property of another value, which the file does not hold as an object',
    LogicalExpression: 'a value chosen with && or ||, which the wizard cannot follow to one object',
    NewExpression: 'an object built with new',
  };
  return kinds[node.type] ?? 'a value the wizard cannot follow to an object written in the file';
};

/**
 * Every object literal Expo may get from the code, and where the names go in each. `hasJson` says whether a static JSON
 * config is beside the code.
 */
export function locate(program: t.Program, text: string, hasJson: boolean): Located {
  const bindings = bindingsOf(program);
  const start = exportedNode(program);
  if (!start) return { ok: false, why: 'it exports nothing the wizard can read (no `export default`, no `module.exports`)' };
  const targets: Target[] = [];
  const objects: Scope[] = [];

  const resolve = (node: t.Node | null | undefined, config: ConfigRef | null, depth: number): string | null => {
    const current = unwrap(node);
    if (!current) return 'it exports nothing the wizard can read';
    if (depth > 12) return 'its export goes through too many steps';
    switch (current.type) {
      case 'ObjectExpression':
        return onObject(current, config, depth);
      case 'Identifier': {
        if (bindings.imported.has(current.name)) return `it exports "${current.name}", which comes from another file`;
        if (!bindings.values.has(current.name)) return `it exports ${describeNode(current)}`;
        return resolve(bindings.values.get(current.name), config, depth + 1);
      }
      case 'ArrowFunctionExpression':
      case 'FunctionExpression':
      case 'FunctionDeclaration': {
        const ref = configRefOf(current);
        if (current.body.type !== 'BlockStatement') return resolve(current.body, ref, depth + 1);
        const returns: t.ReturnStatement[] = [];
        returnsOf(current.body.body, returns);
        if (returns.length === 0) return 'the function it exports returns nothing the wizard can read';
        for (const r of returns) {
          const why = resolve(r.argument, ref, depth + 1);
          if (why) return why;
        }
        return null;
      }
      case 'CallExpression': {
        const callee = current.callee;
        if (callee.type === 'Identifier' && callee.name === 'require') return `it exports ${describeNode(current)}`;
        const [first] = current.arguments;
        if (!first || first.type === 'SpreadElement' || first.type === 'ArgumentPlaceholder') return `it exports ${describeNode(current)}`;
        const inner = unwrap(first as t.Node);
        if (inner && inner.type === 'Identifier' && !bindings.values.has(inner.name)) return `it exports ${describeNode(current)}`;
        // `defineConfig({...})`, `withX({...})` pass the config; `makeConfig({ variant })` passes options of a function the
        // file does not hold. An object with no key of an Expo config (and no spread) is not taken for the config.
        const object = inner && inner.type === 'Identifier' ? unwrap(bindings.values.get(inner.name)) : inner;
        if (object && object.type === 'ObjectExpression' && !looksLikeConfig(object)) return `it exports ${describeNode(current)}`;
        return resolve(first as t.Node, config, depth + 1);
      }
      case 'AwaitExpression':
        return resolve(current.argument, config, depth + 1);
      case 'ConditionalExpression':
        // `cond ? {...} : {...}`: Expo may get either object, so both are edited
        return resolve(current.consequent, config, depth + 1) ?? resolve(current.alternate, config, depth + 1);
      default:
        return `it exports ${describeNode(current)}`;
    }
  };

  const onObject = (object: t.ObjectExpression, config: ConfigRef | null, depth: number): string | null => {
    const props = object.properties;
    const expo = [...props].reverse().find((p): p is t.ObjectProperty => p.type === 'ObjectProperty' && keyName(p) === 'expo');
    if (expo) {
      let value = unwrap(expo.value as t.Node);
      if (value && value.type === 'Identifier' && bindings.values.has(value.name)) value = unwrap(bindings.values.get(value.name));
      if (value && value.type === 'ObjectExpression') return onObject(value, config, depth + 1);
      return 'its "expo" member is not an object written in the file';
    }
    objects.push({ object, config });
    const plugins = [...props].reverse().find((p): p is t.ObjectProperty | t.ObjectMethod => (p.type === 'ObjectProperty' || p.type === 'ObjectMethod') && keyName(p) === 'plugins');
    if (plugins) {
      if (plugins.type === 'ObjectMethod') return 'its "plugins" is a method';
      let value = unwrap(plugins.value as t.Node);
      if (value && value.type === 'Identifier' && bindings.values.has(value.name)) {
        const bound = unwrap(bindings.values.get(value.name));
        if (bound && bound.type === 'ArrayExpression') value = bound;
      }
      if (value && value.type === 'ArrayExpression') targets.push({ kind: 'array', array: value });
      else targets.push({ kind: 'merge', value: plugins.value as t.Node, shorthand: plugins.shorthand });
      return null;
    }
    const spreads = props.filter((p): p is t.SpreadElement => p.type === 'SpreadElement');
    const configSpread = config ? spreads.findIndex((s) => config.is(unwrap(s.argument) as t.Node)) : -1;
    const spread = configSpread >= 0 ? spreads[configSpread] : null;
    const laterSpread = spread !== null && spreads.slice(configSpread + 1).length > 0;
    const lastSpread = spreads.length > 0 ? spreads[spreads.length - 1] : null;
    const member = { kind: 'member' as const, object, after: lastSpread, config: spread ? spread.argument : null };
    if (spread && !laterSpread && hasJson) {
      targets.push({ kind: 'json', member });
      return null;
    }
    targets.push(member);
    return null;
  };

  const why = resolve(start, null, 0);
  if (why) return { ok: false, why };
  // An object reached twice (a const used by two returns) is edited once.
  const seen = new Set<t.Node>();
  const unique = targets.filter((target) => {
    const key = target.kind === 'array' ? target.array : target.kind === 'merge' ? target.value : target.kind === 'member' ? target.object : null;
    if (key === null) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  void text;
  return { ok: true, targets: unique, objects };
}

// --- the edit -------------------------------------------------------------------------------------------------------------

export interface CharEdit {
  start: number;
  end: number;
  text: string;
}

const lineStart = (text: string, at: number): number => text.lastIndexOf('\n', at - 1) + 1;
/** The end of the content of the line at `at`: before its `\r\n` or `\n`. */
export const lineEnd = (text: string, at: number): number => {
  const newline = text.indexOf('\n', at);
  if (newline < 0) return text.length;
  return newline > 0 && text[newline - 1] === '\r' ? newline - 1 : newline;
};
export const indentAt = (text: string, at: number): string => /^[ \t]*/.exec(text.slice(lineStart(text, at)))![0];
export const startsLine = (text: string, at: number): boolean => text.slice(lineStart(text, at), at).trim() === '';
/** The rest of the line after `at` is blank or a comment. */
export function restIsBlank(text: string, at: number): boolean {
  const rest = text.slice(at, lineEnd(text, at)).trim();
  return rest === '' || rest.startsWith('//') || (rest.startsWith('/*') && rest.endsWith('*/') && !rest.slice(2, -2).includes('*/'));
}
export const eolOf = (text: string, at: number): string => {
  const end = lineEnd(text, at);
  return text[end] === '\r' ? '\r\n' : end < text.length ? '\n' : /\r\n/.test(text) ? '\r\n' : '\n';
};
/** One level of indentation, as the file writes it. */
export function unitOf(text: string): string {
  if (/^\t/m.test(text) && !/^ {2,}\S/m.test(text)) return '\t';
  const sizes = (text.match(/^( +)\S/gm) ?? []).map((m) => m.length - 1).filter((n) => n > 0);
  const smallest = sizes.length > 0 ? Math.min(...sizes) : 2;
  return ' '.repeat(Math.min(Math.max(smallest, 2), 8));
}

/** The text of the names as list elements, with the quote of the file. */
export const literal = (name: string, quote: string): string => `${quote}${name.replace(/\\/g, '\\\\').split(quote).join(`\\${quote}`)}${quote}`;

export function quoteOf(text: string, program: t.Program, array: t.ArrayExpression | null): string {
  const strings: t.StringLiteral[] = [];
  const visit = (node: unknown): void => {
    if (!node || typeof node !== 'object' || strings.length > 0) return;
    if (Array.isArray(node)) return node.forEach(visit);
    const n = node as t.Node;
    if (typeof n.type !== 'string') return;
    if (n.type === 'StringLiteral' && n.start !== null && n.start !== undefined && (text[n.start] === '"' || text[n.start] === "'")) strings.push(n);
    for (const key of Object.keys(n)) if (key !== 'loc' && !key.endsWith('Comments') && key !== 'extra' && key !== 'source') visit((n as unknown as Record<string, unknown>)[key]);
  };
  if (array) visit(array.elements);
  if (strings.length === 0) visit(program.body);
  return strings.length > 0 ? text[strings[0].start ?? 0] : '"';
}

/** The name a list element stands for: a string, or the first string of a tuple; `null` otherwise. */
function elementName(element: t.Node | null): string | null {
  const node = unwrap(element);
  if (!node) return null;
  if (node.type === 'StringLiteral') return node.value;
  if (node.type === 'ArrayExpression') {
    const first = unwrap(node.elements[0] as t.Node | null);
    if (first && first.type === 'StringLiteral') return first.value;
  }
  return null;
}

/** Whether `names` holds `wanted` (the SDK plugin by its path rule, the others by name). */
function holds(names: readonly string[], wanted: string, platform: string, pathModule: PathModule): boolean {
  return names.some((name) => (wanted === PLUGIN ? pluginCounts(name, platform, pathModule) : name === wanted));
}

/** The edits that add `names` at the end of `array`. */
function intoArray(text: string, array: t.ArrayExpression, names: string[], quote: string, unit: string): CharEdit[] {
  const elements = array.elements.filter((e): e is NonNullable<typeof e> => e !== null);
  const open = array.start ?? 0;
  const close = (array.end ?? 0) - 1;
  const items = names.map((name) => literal(name, quote));
  const multiline = text.slice(open, close).includes('\n');
  if (elements.length === 0) {
    if (multiline && restIsBlank(text, open + 1) && startsLine(text, close)) {
      const indent = `${indentAt(text, open)}${unit}`;
      const eol = eolOf(text, open);
      return [{ start: lineEnd(text, open + 1), end: lineEnd(text, open + 1), text: items.map((item) => `${eol}${indent}${item},`).join('') }];
    }
    return [{ start: open + 1, end: open + 1, text: items.join(', ') }];
  }
  const last = elements[elements.length - 1];
  const lastEnd = last.end ?? 0;
  const comma = /^[ \t]*,/.exec(text.slice(lastEnd));
  const afterLast = comma ? lastEnd + comma[0].length : lastEnd;
  if (multiline && startsLine(text, last.start ?? 0) && restIsBlank(text, afterLast) && startsLine(text, close)) {
    const indent = indentAt(text, last.start ?? 0);
    const eol = eolOf(text, lastEnd);
    const edits: CharEdit[] = [];
    if (!comma) edits.push({ start: lastEnd, end: lastEnd, text: ',' });
    const at = lineEnd(text, afterLast);
    const tail = comma ? ',' : '';
    edits.push({ start: at, end: at, text: items.map((item, i) => `${eol}${indent}${item}${i < items.length - 1 || tail ? ',' : ''}`).join('') });
    return edits;
  }
  return [{ start: lastEnd, end: lastEnd, text: items.map((item) => `, ${item}`).join('') }];
}

/** Whether the merge wrapper needs parentheses around `EXPR` (an operator that binds looser than `??` or mixes with it). */
const needsParens = (node: t.Node): boolean =>
  ['ConditionalExpression', 'LogicalExpression', 'BinaryExpression', 'SequenceExpression', 'AssignmentExpression', 'ArrowFunctionExpression', 'YieldExpression', 'AwaitExpression', 'TSAsExpression', 'TSSatisfiesExpression'].includes(node.type);

/** `plugins: EXPR` becomes `plugins: [...(EXPR ?? []), <names>]`, `EXPR` kept byte for byte. */
function mergeEdit(text: string, value: t.Node, shorthand: boolean, names: string[], quote: string): CharEdit[] {
  const start = value.start ?? 0;
  const end = value.end ?? 0;
  const items = names.map((name) => literal(name, quote));
  return [
    { start, end: start, text: `${shorthand ? `${text.slice(start, end)}: ` : ''}${needsParens(value) ? '[...((' : '[...('}` },
    { start: end, end, text: `${needsParens(value) ? ')' : ''} ?? []), ${items.join(', ')}]` },
  ];
}

/** A `plugins` member added to `object` (after its last spread, or first). */
function memberEdit(text: string, target: Extract<Target, { kind: 'member' }>, names: string[], quote: string, unit: string): CharEdit[] {
  const { object, after, config } = target;
  const items = names.map((name) => literal(name, quote));
  const head = config ? [`...(${text.slice(config.start ?? 0, config.end ?? 0)}.plugins ?? [])`] : [];
  const elements = [...head, ...items];
  const open = object.start ?? 0;
  const close = (object.end ?? 0) - 1;
  const props = object.properties;
  const multiline = text.slice(open, close).includes('\n');
  if (props.length === 0) {
    if (multiline && restIsBlank(text, open + 1) && startsLine(text, close)) {
      const indent = `${indentAt(text, open)}${unit}`;
      const eol = eolOf(text, open);
      const block = [`plugins: [`, ...elements.map((e) => `${unit}${e},`), `],`].map((l) => `${eol}${indent}${l}`).join('');
      return [{ start: lineEnd(text, open + 1), end: lineEnd(text, open + 1), text: block }];
    }
    return [{ start: open + 1, end: open + 1, text: ` plugins: [${elements.join(', ')}] ` }];
  }
  const anchor = after ?? null;
  if (anchor === null) {
    // First member: after the `{` line, or inline after `{`.
    const first = props[0];
    if (multiline && restIsBlank(text, open + 1) && startsLine(text, first.start ?? 0)) {
      const indent = indentAt(text, first.start ?? 0);
      const eol = eolOf(text, open);
      const block = [`plugins: [`, ...elements.map((e) => `${unit}${e},`), `],`].map((l) => `${eol}${indent}${l}`).join('');
      return [{ start: lineEnd(text, open + 1), end: lineEnd(text, open + 1), text: block }];
    }
    return [{ start: first.start ?? 0, end: first.start ?? 0, text: `plugins: [${elements.join(', ')}], ` }];
  }
  const anchorEnd = anchor.end ?? 0;
  const comma = /^[ \t]*,/.exec(text.slice(anchorEnd));
  const afterAnchor = comma ? anchorEnd + comma[0].length : anchorEnd;
  const isLast = props[props.length - 1] === anchor;
  if (multiline && startsLine(text, anchor.start ?? 0) && restIsBlank(text, afterAnchor)) {
    const indent = indentAt(text, anchor.start ?? 0);
    const eol = eolOf(text, anchorEnd);
    const edits: CharEdit[] = [];
    if (!comma) edits.push({ start: anchorEnd, end: anchorEnd, text: ',' });
    const trailing = !isLast || comma ? ',' : '';
    const lines = [`plugins: [`, ...elements.map((e) => `${unit}${e},`), `]${trailing}`];
    const at = lineEnd(text, afterAnchor);
    edits.push({ start: at, end: at, text: lines.map((l) => `${eol}${indent}${l}`).join('') });
    return edits;
  }
  return [{ start: anchorEnd, end: anchorEnd, text: `, plugins: [${elements.join(', ')}]` }];
}

export function toSplices(text: string, edits: CharEdit[], why: string): Splice[] {
  return [...edits].sort((a, b) => a.start - b.start).map((e) => ({ start: byteOffset(text, e.start), end: byteOffset(text, e.end), text: e.text, why }));
}

/** The names a list target already holds. */
const namesIn = (array: t.ArrayExpression): string[] => array.elements.map((e) => elementName(e as t.Node | null)).filter((n): n is string => n !== null);

export interface CodeEdit {
  kind: 'edit' | 'already' | 'json' | 'manual';
  splices?: Splice[];
  why?: string;
  /** The names the edit adds (in the order of `names`). */
  added?: string[];
  /** The edit as insertions on the characters of the text. */
  edits?: CharEdit[];
}

/** The edit of the code that puts `names` in every object Expo may get. */
export function editCodeConfig(text: string, name: string, names: readonly string[], options: { hasJson: boolean; platform: string; pathModule: PathModule }): CodeEdit {
  const program = parseCodeConfig(text, name);
  if (!program) return { kind: 'manual', why: 'the wizard cannot read it as JavaScript or TypeScript' };
  const located = locate(program, text, options.hasJson);
  if (!located.ok) return { kind: 'manual', why: located.why };
  if (located.targets.every((target) => target.kind === 'json')) return { kind: 'json' };
  const unit = unitOf(text);
  const edits: CharEdit[] = [];
  const added = new Set<string>();
  for (const target of located.targets) {
    if (target.kind === 'array') {
      const present = namesIn(target.array);
      const missing = names.filter((wanted) => !holds(present, wanted, options.platform, options.pathModule));
      if (missing.length > 0) edits.push(...intoArray(text, target.array, missing, quoteOf(text, program, target.array), unit));
      for (const n of missing) added.add(n);
    } else if (target.kind === 'merge') {
      edits.push(...mergeEdit(text, target.value, target.shorthand, [...names], quoteOf(text, program, null)));
      for (const n of names) added.add(n);
    } else {
      // An object that spreads the config of app.json, next to one that does not: both get a `plugins` member, the first one
      // as `[...(config.plugins ?? []), <names>]`, so what app.json lists is kept.
      edits.push(...memberEdit(text, target.kind === 'json' ? target.member : target, [...names], quoteOf(text, program, null), unit));
      for (const n of names) added.add(n);
    }
  }
  if (edits.length === 0) return { kind: 'already' };
  const list = names.filter((n) => added.has(n));
  return { kind: 'edit', splices: toSplices(text, edits, `add ${list.map((n) => JSON.stringify(n)).join(', ')} to the plugins of ${name}`), added: list, edits };
}

// --- the plan -------------------------------------------------------------------------------------------------------------

/** The plan for the plugins in a config that is code. */
export function planCodeConfig(input: CodeConfigInput): CodeConfigOutcome {
  const { name, bytes } = input;
  const names = input.plugins ?? [PLUGIN];
  const file = name;
  const pre = backslashPre(input, file);
  if (pre.stop) return { result: pre.stop, checks: pre.checks, lines: pre.lines };
  const listed = names.map((n) => JSON.stringify(n)).join(', ');
  // The JSON beside the code lists the plugin: that is no proof, Expo uses what the code returns (SSF-02.16, M30).
  const jsonList = input.json?.text ? jsonPlugins(input.json.text) : null;
  const precedence =
    input.json && jsonList && jsonList.some((entry) => isEspressoPlugin(entry, input.pathModule))
      ? `; ${input.json.name} lists it, but Expo uses what ${name} returns, not ${input.json.name}, unless ${name} spreads "...config"`
      : '';
  const manual = (why: string): CodeConfigOutcome => ({
    result: { kind: 'manual', why: `add ${listed} to the "plugins" list of ${name}: ${why}${precedence}`, snippet: names.map((n) => JSON.stringify(n)).join(',\n'), file },
    checks: pre.checks,
    lines: [...pre.lines, line('out', `      ${name}: ${why}, so the wizard cannot edit it safely. Add these to the "plugins" list Expo gets from it:`), ...names.map((n) => line('out', `        "${n}"`))],
  });
  if (input.refused) return manual(input.refused);
  if (!bytes) return manual('it could not be read');
  const text = bytes.toString('utf8');
  if (!Buffer.from(text, 'utf8').equals(bytes)) return manual('it is not saved as UTF-8 text');
  if (bytes.length > MAX_SOURCE_BYTES) return manual(`it is larger than ${MAX_SOURCE_BYTES} bytes`);
  const hasJson = Boolean(input.json && input.json.text !== null);
  const edit = editCodeConfig(text, name, names, { hasJson, platform: input.platform, pathModule: input.pathModule });
  if (edit.kind === 'manual') return manual(edit.why ?? 'its shape is not one the wizard reads');
  // The identity values (WAC-18) go in after the plugins: read on the text with the plugins in, joined as insertions.
  const pluginEdits = edit.kind === 'edit' ? edit.edits ?? [] : [];
  let valueEdits: CharEdit[] = [];
  const setsDone: string[] = [];
  if (input.sets && input.sets.length > 0) {
    const withPlugins = applyCharEdits(text, pluginEdits);
    const values = readCodeValues(withPlugins, name, hasJson);
    if (values) {
      const wanted = input.sets.filter((set) => values.read(set.path).kind === 'absent');
      valueEdits = values.edits(wanted);
      if (valueEdits.length > 0) setsDone.push(...wanted.map((set) => set.label));
    }
  }
  const all = composeInsertions(pluginEdits, valueEdits);
  const why = [edit.kind === 'edit' ? `add the plugins to ${name}` : null, setsDone.length > 0 ? `set ${setsDone.join(', ')} in ${name}` : null].filter(Boolean).join(' and ');
  const result: EditResult = all.length > 0 ? { kind: 'edit', splices: toSplices(text, all, why) } : { kind: 'already', why: `${name} already lists the plugins.` };
  if (edit.kind === 'json') {
    const jsonName = input.json?.name ?? 'app.json';
    // the JSON engine reads the JSON beside the code again (and its backslash rule): what `pre` found is not said twice
    return { result, checks: [], lines: [line('out', `      ${name} spreads "config" (Expo fills it with ${jsonName}) and sets no "plugins", so the plugins go into ${jsonName}.`)], route: 'json', added: [], setsDone };
  }
  return { result, checks: pre.checks, lines: pre.lines, added: edit.kind === 'edit' ? edit.added ?? [...names] : [], setsDone };
}

/** `text` with insertions made (character offsets of `text`). */
function applyCharEdits(text: string, edits: CharEdit[]): string {
  let out = text;
  for (const e of [...edits].sort((a, b) => b.start - a.start)) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  return out;
}

interface Pre {
  lines: PrintedLine[];
  checks: string[];
  /** Set when the backslash in the JSON must be fixed by the person first: the file is left alone. */
  stop: EditResult | null;
}

/** The JSON beside the code lists the plugin with a backslash: off Windows Expo cannot resolve it, so that is fixed first; on Windows it is only a check. */
function backslashPre(input: CodeConfigInput, file: string): Pre {
  const { json, platform, pathModule } = input;
  const pre: Pre = { lines: [], checks: [], stop: null };
  const plugins = json?.text ? jsonPlugins(json.text) : null;
  const entry = backslashPlugin(plugins, pathModule);
  if (entry === undefined || !json) return pre;
  const spelled = JSON.stringify(specifierOf(entry));
  if (platform === 'win32') {
    pre.lines.push(line('out', `      ${json.name} lists the plugin as ${spelled}, written with "\\": that resolves on Windows, but EAS Build runs on Linux or macOS, where Expo cannot resolve it. Write it as "${PLUGIN}".`));
    pre.checks.push(`Check ${json.name}: the plugin is written with "\\" (${spelled}), and EAS Build (Linux or macOS) needs "${PLUGIN}" with "/".`);
    return pre;
  }
  pre.lines.push(
    line(
      'err',
      `[espresso-notify] ${json.name} lists the plugin as ${spelled}, a path written with "\\". Expo cannot resolve that on macOS and Linux ` +
        `(EAS Build runs there), so the file was left alone. Write it as "${PLUGIN}" (with "/") yourself.`,
    ),
  );
  pre.stop = { kind: 'manual', why: `write the plugin as "${PLUGIN}" (with "/", not "\\") in the "plugins" list of ${json.name}: Expo cannot resolve ${spelled} on macOS and Linux, where EAS Build runs`, snippet: quoted, file };
  return pre;
}

// --- what --undo finds ----------------------------------------------------------------------------------------------------

/**
 * The plugin element the wizard writes in a config that is code, found from the AST (WNM-06): `"@espresso-notify/react-native"`
 * as an element of a `plugins` list (a line of its own, or `, "x"` inside a line); the whole `plugins` member when, without it,
 * it holds nothing but the spread of the config the wizard writes (`...(config.plugins ?? [])`) or nothing at all (the member
 * the wizard adds to an object that had none); and `[...(EXPR ?? [])]` back to `EXPR` when the plugin was all that followed.
 * Distinctive: only the wizard's setup names it.
 */
export function ownedInCodeConfig(text: string, rel: string): Owned[] {
  if (!text.includes(PLUGIN)) return [];
  const program = parseCodeConfig(text, rel);
  if (!program) return [];
  const found: Owned[] = [];
  const bindings = bindingsOf(program);
  const visit = (node: unknown): void => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const child of node) visit(child);
      return;
    }
    const n = node as t.Node;
    if (typeof n.type !== 'string') return;
    if (n.type === 'ObjectExpression') {
      for (const property of n.properties) {
        if (property.type !== 'ObjectProperty' || keyName(property) !== 'plugins') continue;
        let array = unwrap(property.value as t.Node);
        let bound = false;
        if (array && array.type === 'Identifier' && bindings.values.has(array.name)) {
          array = unwrap(bindings.values.get(array.name));
          bound = true;
        }
        if (!array || array.type !== 'ArrayExpression') continue;
        const owned = ownedInPlugins(text, n, property, array, bound);
        if (owned) found.push(...owned);
      }
    }
    for (const key of Object.keys(n)) if (key !== 'loc' && !key.endsWith('Comments') && key !== 'extra') visit((n as unknown as Record<string, unknown>)[key]);
  };
  visit(program.body);
  // the same element may be reached from a bound list; keep each range once
  const seen = new Set<string>();
  return found.filter((o) => (seen.has(`${o.start}:${o.end}`) ? false : (seen.add(`${o.start}:${o.end}`), true)));
}

const isOurs = (element: t.Node | null): boolean => {
  const node = unwrap(element);
  return Boolean(node && node.type === 'StringLiteral' && node.value === PLUGIN);
};

/** `...(X ?? [])` as the wizard writes it: the spread of the config's plugins, or of the value it wrapped. */
function isMergeSpread(element: t.Node | null): t.Node | null {
  if (!element || element.type !== 'SpreadElement') return null;
  const inner = unwrap(element.argument);
  if (!inner || inner.type !== 'LogicalExpression' || inner.operator !== '??') return null;
  const right = unwrap(inner.right);
  if (!right || right.type !== 'ArrayExpression' || right.elements.length !== 0) return null;
  return inner.left;
}

function ownedInPlugins(text: string, object: t.ObjectExpression, property: t.ObjectProperty, array: t.ArrayExpression, bound = false): Owned[] | null {
  const elements = array.elements;
  const ours = elements.filter((e) => isOurs(e as t.Node | null));
  if (ours.length === 0) return null;
  const rest = elements.filter((e) => !isOurs(e as t.Node | null));
  const snippet = quoted;
  // Nothing left but the merge spread or nothing: the member goes, or the wrapper collapses to the value it wrapped.
  // A one-line list on lines of its own (`plugins: [],` the person wrote) keeps its member: only the element goes.
  const memberComma = /^[ \t]*,/.exec(text.slice(property.end ?? 0));
  const memberTo = memberComma ? (property.end ?? 0) + memberComma[0].length : property.end ?? 0;
  const oneLineMember = !text.slice(array.start ?? 0, array.end ?? 0).includes('\n') && wholeLines(text, property.start ?? 0, memberTo) !== null && rest.length === 0;
  if (!bound && !oneLineMember && (rest.length === 0 || (rest.length === 1 && isMergeSpread(rest[0] as t.Node | null)))) {
    const wrapped = rest.length === 1 ? isMergeSpread(rest[0] as t.Node | null) : null;
    const isConfigPlugins = wrapped && wrapped.type === 'MemberExpression' && !wrapped.computed && wrapped.property.type === 'Identifier' && wrapped.property.name === 'plugins';
    if (wrapped && !isConfigPlugins) {
      // `plugins: [...(EXPR ?? []), "x"]` back to `plugins: EXPR` (with the parentheses the wizard added, if any)
      const source = text.slice(wrapped.start ?? 0, wrapped.end ?? 0);
      const value = property.value as t.Node;
      // `{ plugins }` became `{ plugins: [...(plugins ?? []), "x"] }`: it goes back to the shorthand
      if (wrapped.type === 'Identifier' && wrapped.name === 'plugins' && keyName(property) === 'plugins' && property.key.type === 'Identifier') {
        return [{ id: 'config-plugin', class: 'distinctive', start: property.start ?? 0, end: value.end ?? 0, text: 'plugins', snippet }];
      }
      return [{ id: 'config-plugin', class: 'distinctive', start: value.start ?? 0, end: value.end ?? 0, text: source, snippet }];
    }
    return memberRanges(text, object, property).map((range) => ({ id: 'config-plugin', class: 'distinctive' as const, ...range, snippet: `plugins: [${snippet}]` }));
  }
  const found: Owned[] = [];
  for (const element of ours) {
    const node = element as t.Node;
    const index = elements.indexOf(element);
    const comma = /^[ \t]*,/.exec(text.slice(node.end ?? 0));
    const to = comma ? (node.end ?? 0) + comma[0].length : node.end ?? 0;
    const lines = wholeLines(text, node.start ?? 0, to);
    const before = index > 0 ? (elements[index - 1] as t.Node | null) : null;
    if (lines) {
      found.push({ id: 'config-plugin', class: 'distinctive', ...lines, snippet });
      // The last element with no comma after it: the wizard put a comma after the element before it, which goes too.
      const added = !comma && before && index === elements.length - 1 ? /^[ \t]*,/.exec(text.slice(before.end ?? 0)) : null;
      if (added && before) found.push({ id: 'config-plugin', class: 'distinctive', start: before.end ?? 0, end: (before.end ?? 0) + added[0].length, snippet });
      continue;
    }
    if (before) found.push({ id: 'config-plugin', class: 'distinctive', start: before.end ?? 0, end: node.end ?? 0, snippet });
    else {
      const next = elements[index + 1] as t.Node | null | undefined;
      found.push({ id: 'config-plugin', class: 'distinctive', start: node.start ?? 0, end: next ? next.start ?? 0 : to, snippet });
    }
  }
  return found;
}

/** The ranges of a `plugins` member: its lines (with its comma) when it sits on lines of its own, else the inline text. */
function memberRanges(text: string, object: t.ObjectExpression, property: t.ObjectProperty): { start: number; end: number }[] {
  const props = object.properties;
  const index = props.indexOf(property);
  const start = property.start ?? 0;
  const end = property.end ?? 0;
  const comma = /^[ \t]*,/.exec(text.slice(end));
  const to = comma ? end + comma[0].length : end;
  const lines = wholeLines(text, start, to);
  if (lines) {
    const before = index > 0 ? props[index - 1] : null;
    // The last member with no comma after it: the wizard put a comma after the member before it, which goes too.
    const added = !comma && before && index === props.length - 1 ? /^[ \t]*,/.exec(text.slice(before.end ?? 0)) : null;
    return added && before ? [{ start: before.end ?? 0, end: (before.end ?? 0) + added[0].length }, lines] : [lines];
  }
  if (index > 0) return [{ start: props[index - 1].end ?? 0, end }];
  const next = props[index + 1];
  if (next) return [{ start, end: next.start ?? 0 }];
  // alone in a one-line object: ` plugins: [...] ` inside the braces
  return [{ start: (object.start ?? 0) + 1, end: (object.end ?? 0) - 1 }];
}
