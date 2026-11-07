/**
 * The plugin in a config that is code (`app.config.js`, `.ts`, `.mjs`, `.cjs`). When the file exports an object literal
 * (directly, or returned by a function) and its `plugins` is a literal list or missing, the plugin goes in as whole lines
 * inside a block marked `config-plugin` (SW2-03.15). In every other case the file stays as it is and the result is the one
 * the wizard of 0.1.0 gave (SSF-02.3, SSF-02.15, SSF-02.16): the line to add, or a request to check the file.
 */
import { parse } from '@babel/parser';
import type * as t from '@babel/types';
import { findBlocks } from '../engine/marks';
import { mergeBlock, type BlockSpec } from '../engine/markers';
import { isEspressoPlugin, PLUGIN, pluginCounts } from '../engine/json-insert';
import type { EditResult, Splice } from '../engine/splice';
import { MAX_SOURCE_BYTES } from './root-component';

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
  /** The static JSON config beside it (`app.json`, `app.config.json`) and its text, when there is one. */
  json: { name: string; text: string | null } | null;
  platform: string;
  pathModule: PathModule;
}

export interface CodeConfigOutcome {
  result: EditResult;
  /** "Check this" lines for the closing (exit 0). */
  checks: string[];
  /** What the wizard says while it plans, as the wizard of 0.1.0 said it. */
  lines: PrintedLine[];
}

interface Pre {
  lines: PrintedLine[];
  checks: string[];
  /** Set when the backslash in the JSON must be fixed by the person first: the file is left alone. */
  stop: EditResult | null;
}

const line = (stream: PrintedLine['stream'], text: string): PrintedLine => ({ stream, text });
const quoted = JSON.stringify(PLUGIN);

// --- what the heuristics of 0.1.0 read from the text --------------------------------------------------------------

/** `code` with its comments blanked and, when `blankStrings` is set, the inside of its strings too. Length and lines are kept. */
function codeOutside(code: string, blankStrings: boolean): string {
  const blank = (text: string): string => text.replace(/[^\n]/g, ' ');
  let result = '';
  for (let i = 0; i < code.length; ) {
    const c = code[i];
    if (c === '/' && code[i + 1] === '/') {
      let end = code.indexOf('\n', i);
      if (end < 0) end = code.length;
      result += blank(code.slice(i, end));
      i = end;
    } else if (c === '/' && code[i + 1] === '*') {
      const close = code.indexOf('*/', i + 2);
      const end = close < 0 ? code.length : close + 2;
      result += blank(code.slice(i, end));
      i = end;
    } else if (c === '"' || c === "'" || c === '`') {
      let j = i + 1;
      while (j < code.length && code[j] !== c) j += code[j] === '\\' ? 2 : 1;
      const literal = code.slice(i, j + 1);
      result += blankStrings ? c + blank(literal.slice(1, -1)) + (literal.length > 1 ? c : '') : literal;
      i = j + 1;
    } else {
      result += c;
      i += 1;
    }
  }
  return result;
}

/**
 * What a code config does with the `config` Expo fills with the content of `app.json`: `plain` when it only spreads it and
 * never writes `plugins`, `none` when it does not spread it, `unsure` otherwise. A heuristic on the text; it never runs the file.
 */
export function configSpread(code: string): 'plain' | 'none' | 'unsure' {
  const bare = codeOutside(code, true);
  if (!/\.\.\.\s*config\b/.test(bare)) return 'none';
  const plain = /[{,]\s*\.\.\.\s*config\b(?!\s*[.[(?])/.test(bare);
  const parameter = /\([^()]*\bconfig\b[^()]*\)\s*(?::\s*[^=;{]+?)?=>|\bconfig\s*=>|function\s*\w*\s*\([^()]*\bconfig\b[^()]*\)/.test(bare);
  const setsPlugins = /\bplugins\b/.test(codeOutside(code, false));
  return plain && parameter && !setsPlugins ? 'plain' : 'unsure';
}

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

// --- the literal edit ---------------------------------------------------------------------------------------------

type Fn = t.FunctionDeclaration | t.FunctionExpression | t.ArrowFunctionExpression;

function unwrap(node: t.Node | null | undefined): t.Node | null | undefined {
  let current = node;
  while (current && (current.type === 'TSAsExpression' || current.type === 'TSSatisfiesExpression' || current.type === 'TSNonNullExpression' || current.type === 'ParenthesizedExpression')) current = current.expression;
  return current;
}

function returnsOf(node: t.Node, found: t.ReturnStatement[]): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const child of node) returnsOf(child, found);
    return;
  }
  const n = node as t.Node;
  if (typeof n.type !== 'string') return;
  if (n.type === 'ReturnStatement') found.push(n);
  if (n.type === 'FunctionDeclaration' || n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression' || n.type === 'ClassDeclaration' || n.type === 'ClassExpression') return;
  for (const key of Object.keys(n)) if (key !== 'loc' && key !== 'leadingComments' && key !== 'trailingComments' && key !== 'innerComments') returnsOf((n as unknown as Record<string, unknown>)[key] as t.Node, found);
}

/** The object literal a config file exports, directly or as the one `return` of the function it exports. */
function exportedObject(program: t.Program): t.ObjectExpression | null {
  const declared = new Map<string, t.Node | null | undefined>();
  for (const node of program.body) {
    if (node.type === 'VariableDeclaration') {
      for (const d of node.declarations) if (d.id.type === 'Identifier') declared.set(d.id.name, d.init);
    } else if (node.type === 'FunctionDeclaration' && node.id) declared.set(node.id.name, node);
  }
  let start: t.Node | null | undefined = null;
  for (const node of program.body) {
    if (node.type === 'ExportDefaultDeclaration') start = node.declaration;
    else if (node.type === 'ExpressionStatement' && node.expression.type === 'AssignmentExpression') {
      const left = node.expression.left;
      if (left.type === 'MemberExpression' && left.object.type === 'Identifier' && left.object.name === 'module' && left.property.type === 'Identifier' && left.property.name === 'exports') start = node.expression.right;
    }
  }
  let current = unwrap(start);
  for (let step = 0; step < 8 && current; step += 1) {
    if (current.type === 'ObjectExpression') return current;
    if (current.type === 'Identifier') {
      current = unwrap(declared.get(current.name));
    } else if (current.type === 'ArrowFunctionExpression' || current.type === 'FunctionExpression' || current.type === 'FunctionDeclaration') {
      const fn: Fn = current;
      if (fn.body.type !== 'BlockStatement') {
        current = unwrap(fn.body);
      } else {
        const returns: t.ReturnStatement[] = [];
        returnsOf(fn.body.body as unknown as t.Node, returns);
        if (returns.length !== 1) return null;
        current = unwrap(returns[0].argument);
      }
    } else return null;
  }
  return null;
}

const keyName = (property: t.ObjectProperty | t.ObjectMethod): string | null =>
  property.computed ? null : property.key.type === 'Identifier' ? property.key.name : property.key.type === 'StringLiteral' ? property.key.value : null;

const lineIndent = (text: string, at: number): string => /^[ \t]*/.exec(text.slice(text.lastIndexOf('\n', at - 1) + 1))?.[0] ?? '';
const nextLine = (text: string, at: number): number | null => {
  const newline = text.indexOf('\n', at);
  return newline < 0 ? null : newline + 1;
};
function restIsBlank(text: string, at: number): boolean {
  const end = text.indexOf('\n', at);
  const rest = text.slice(at, end < 0 ? text.length : end).trim();
  return rest === '' || rest.startsWith('//') || (rest.startsWith('/*') && rest.endsWith('*/'));
}
const startsItsLine = (text: string, at: number): boolean => text.slice(text.lastIndexOf('\n', at - 1) + 1, at).trim() === '';
const unitOf = (indent: string): string => (indent.includes('\t') ? '\t' : '  ');

type Literal = { kind: 'edit' | 'already'; result: EditResult } | { kind: 'fallback' } | { kind: 'manual'; why: string };

function literalPlan(text: string, rel: string, program: t.Program, platform: string, pathModule: PathModule): Literal {
  const root = exportedObject(program);
  if (!root) return { kind: 'fallback' };
  const props = (object: t.ObjectExpression): t.ObjectExpression['properties'] => object.properties;
  if (props(root).some((p) => p.type === 'SpreadElement')) return { kind: 'fallback' };
  const wrapper = props(root).find((p): p is t.ObjectProperty => p.type === 'ObjectProperty' && keyName(p) === 'expo');
  const target = wrapper ? (unwrap(wrapper.value) as t.Node | undefined) : root;
  if (!target || target.type !== 'ObjectExpression') return { kind: 'fallback' };
  if (props(target).some((p) => p.type === 'SpreadElement')) return { kind: 'fallback' };
  const plugins = props(target).find((p) => (p.type === 'ObjectProperty' || p.type === 'ObjectMethod') && keyName(p) === 'plugins');
  if (plugins && (plugins.type !== 'ObjectProperty' || plugins.shorthand || unwrap(plugins.value)?.type !== 'ArrayExpression')) return { kind: 'fallback' };

  const marks = findBlocks(text, '//');
  const hasMark = marks.blocks.some((b) => b.tag === 'config-plugin') || marks.malformed.some((p) => p.tag === 'config-plugin');
  const array = plugins && plugins.type === 'ObjectProperty' ? (unwrap(plugins.value) as t.ArrayExpression) : null;
  const elements = (array?.elements ?? []).filter((e): e is NonNullable<typeof e> => e !== null);
  {
    for (const element of elements) {
      const entry = element.type === 'StringLiteral' ? element.value : element.type === 'ArrayExpression' && element.elements[0]?.type === 'StringLiteral' ? element.elements[0].value : null;
      if (entry !== null && pluginCounts(entry, platform, pathModule)) return { kind: 'already', result: { kind: 'already', why: `${rel} already lists the plugin.` } };
    }
  }

  const first = elements[0];
  const quote = (() => {
    for (const e of elements) {
      const literal = e.type === 'StringLiteral' ? e : e.type === 'ArrayExpression' && e.elements[0]?.type === 'StringLiteral' ? e.elements[0] : null;
      if (literal) return text[literal.start ?? 0];
    }
    const named = props(target).find((p): p is t.ObjectProperty => p.type === 'ObjectProperty' && p.value.type === 'StringLiteral');
    return named ? text[named.value.start ?? 0] : '"';
  })();
  const spec = (anchor: number | null, indent: string, body: string): BlockSpec => ({ file: rel, tag: 'config-plugin', comment: '//', anchor, body, indent });
  const element = (indent: string): string => `${indent}${quote}${PLUGIN}${quote},`;
  const failed = (why: string): Literal => ({ kind: 'manual', why });

  if (array) {
    const open = array.start ?? 0;
    if (elements.length === 0) {
      if (!restIsBlank(text, open + 1)) return failed('its "plugins" list is written on one line');
      const anchor = nextLine(text, open + 1);
      if (anchor === null) return failed('its "plugins" list is written on one line');
      const base = lineIndent(text, open);
      const indent = `${base}${unitOf(base)}`;
      return built(mergeBlock(text, spec(anchor, indent, element(indent))));
    }
    const last = elements[elements.length - 1];
    const lastEnd = last.end ?? 0;
    const after = /^[ \t]*(,)?/.exec(text.slice(lastEnd));
    if (after?.[1]) {
      if (!startsItsLine(text, last.start ?? 0)) return failed('the last item of its "plugins" list shares its line with another');
      const comma = lastEnd + after[0].length;
      if (!restIsBlank(text, comma)) return failed('the last item of its "plugins" list shares its line with code');
      const anchor = nextLine(text, comma);
      if (anchor === null) return failed('its "plugins" list is written on one line');
      const indent = lineIndent(text, last.start ?? 0);
      return built(mergeBlock(text, spec(anchor, indent, element(indent))));
    }
    // No comma after the last item: a whole line can only go before the first one, and the plugin must not come before expo-notifications.
    const hasNotifications = elements.some((e) => (e.type === 'StringLiteral' && e.value === 'expo-notifications') || (e.type === 'ArrayExpression' && e.elements[0]?.type === 'StringLiteral' && e.elements[0].value === 'expo-notifications'));
    if (hasNotifications) return failed('the last item of its "plugins" list has no comma after it and expo-notifications, which must come first, is in the list');
    if (!first || !startsItsLine(text, first.start ?? 0)) return failed('the first item of its "plugins" list shares its line');
    const anchor = text.lastIndexOf('\n', (first.start ?? 0) - 1) + 1;
    return built(mergeBlock(text, spec(anchor, lineIndent(text, first.start ?? 0), element(lineIndent(text, first.start ?? 0)))));
  }

  const open = target.start ?? 0;
  if (!restIsBlank(text, open + 1)) return failed('the object it exports is written on one line');
  const anchor = nextLine(text, open + 1);
  if (anchor === null) return failed('the object it exports is written on one line');
  const firstProp = props(target)[0];
  const base = lineIndent(text, open);
  const indent = firstProp ? lineIndent(text, firstProp.start ?? 0) : `${base}${unitOf(base)}`;
  const unit = unitOf(indent);
  return built(mergeBlock(text, spec(anchor, indent, [`${indent}plugins: [`, `${indent}${unit}${quote}${PLUGIN}${quote},`, `${indent}],`].join('\n'))));

  function built(result: EditResult): Literal {
    return { kind: result.kind === 'already' ? 'already' : 'edit', result };
  }
}

// --- the cases the wizard of 0.1.0 handled, kept as they were -----------------------------------------------------

function fallbackPlan(input: CodeConfigInput, code: string, file: string, before: Pre): CodeConfigOutcome {
  const { name: dynamic, json, pathModule } = input;
  const lines: PrintedLine[] = [...before.lines];
  const out = (text: string): void => void lines.push(line('out', text));
  const checks: string[] = [...before.checks];
  const manualResult = (step: string): EditResult => ({ kind: 'manual', why: step, snippet: quoted, file });
  const alreadyResult = (why: string): EditResult => ({ kind: 'already', why });

  const staticPlugins = json?.text ? jsonPlugins(json.text) : null;
  const staticListsPlugin = Array.isArray(staticPlugins) && staticPlugins.some((entry) => isEspressoPlugin(entry, pathModule));
  const jsonName = json?.name ?? '';
  const spread = staticListsPlugin ? configSpread(code) : 'none';

  {
    if (code.includes(PLUGIN)) {
      out(`      ${dynamic} is code, so the wizard does not edit it. It mentions "${PLUGIN}"; make sure the name is in its "plugins" list.`);
      checks.push(`Check that ${dynamic} lists "${PLUGIN}" in "plugins": the name is in the file, but the wizard cannot tell code from a comment.`);
      return { result: alreadyResult(`${dynamic} mentions the plugin.`), checks, lines };
    }
    if (spread === 'plain') {
      out(`      ${jsonName} lists the plugin and ${dynamic} spreads "config" (Expo fills it with ${jsonName}), but the wizard does not run ${dynamic}, so it cannot be sure that the plugin reaches Expo.`);
      checks.push(`Check that ${dynamic} keeps "${PLUGIN}" in the "plugins" it returns: ${jsonName} lists it and ${dynamic} spreads "config", but the wizard does not run the file, so it cannot be sure that the plugin gets through.`);
      return { result: alreadyResult(`${jsonName} lists the plugin.`), checks, lines };
    }
    if (spread === 'unsure') {
      out(`      ${jsonName} lists the plugin, but the wizard cannot tell that ${dynamic} keeps it: Expo uses what ${dynamic} returns, and ${dynamic} sets "plugins" or spreads "config" in a way the wizard does not recognise.`);
      checks.push(`Check that ${dynamic} keeps "${PLUGIN}" in the "plugins" it returns: ${jsonName} lists it, but the wizard cannot tell whether ${dynamic} passes it on.`);
      return { result: alreadyResult(`${jsonName} lists the plugin.`), checks, lines };
    }
    if (staticListsPlugin) {
      out(`      ${jsonName} lists the plugin, but Expo uses what ${dynamic} returns, and ${dynamic} does not seem to pass ${jsonName} on (it has no "...config").`);
      out(`      ${dynamic} is code, so the wizard does not edit it. Add this line to its "plugins" list, or return "...config" from it:`);
      out(`        "${PLUGIN}"`);
      return { result: manualResult(`add "${PLUGIN}" to the "plugins" list of ${dynamic}, or spread "...config" in it: Expo uses what ${dynamic} returns, not ${jsonName}`), checks, lines };
    }
    out(`      ${dynamic} found: it is code, so the wizard does not edit it. Add this line to its "plugins" list:`);
    out(`        "${PLUGIN}"`);
    return { result: manualResult(`add "${PLUGIN}" to the "plugins" list of ${dynamic}`), checks, lines };
  }
}

/** The plan for the plugin in a config that is code. */
export function planCodeConfig(input: CodeConfigInput): CodeConfigOutcome {
  const { name, bytes } = input;
  let text = '';
  let parsed: t.File | null = null;
  if (bytes) {
    text = bytes.toString('utf8');
    const strict = Buffer.from(text, 'utf8').equals(bytes) && bytes.length <= MAX_SOURCE_BYTES;
    if (strict) {
      try {
        parsed = parse(text, { sourceType: 'unambiguous', plugins: /\.ts$/i.test(name) ? ['typescript'] : ['typescript', 'jsx'], errorRecovery: false });
      } catch {
        parsed = null;
      }
    }
  }
  const file = name;
  const pre = backslashPre(input, file);
  if (pre.stop) return { result: pre.stop, checks: pre.checks, lines: pre.lines };
  if (parsed) {
    const literal = literalPlan(text, name, parsed.program, input.platform, input.pathModule);
    if (literal.kind === 'edit' || literal.kind === 'already') return { result: literal.result, checks: pre.checks, lines: pre.lines };
    if (literal.kind === 'manual') {
      return {
        result: { kind: 'manual', why: `add "${PLUGIN}" to the "plugins" list of ${name}: ${literal.why}`, snippet: quoted, file },
        checks: pre.checks,
        lines: [...pre.lines, line('out', `      ${name} found: ${literal.why}, so the wizard does not edit it. Add this line to its "plugins" list:`), line('out', `        "${PLUGIN}"`)],
      };
    }
  }
  return fallbackPlan(input, text, file, pre);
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

export type { Splice };
