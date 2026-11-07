/**
 * The root component of the app and the two blocks the wizard puts in it: the imports (`root-import`) and the call of the
 * hook (`root-hook`). Babel only locates things; the file is never printed again. A root component counts as "found with
 * safety" only when it is a function with a multi-line body whose opening brace ends its line, so the call goes in as a
 * whole line; anything else gives no byte and a snippet to paste (SW2-03.5 to .8).
 */
import { parse } from '@babel/parser';
import type * as t from '@babel/types';
import type { Mode } from '../args';
import type { EditResult, Splice } from '../engine/splice';
import { findBlocks } from '../engine/marks';
import { mergeBlock, type BlockSpec } from '../engine/markers';
import { findFile } from '../engine/json-insert';
import { listDir, readPackage, type FsIo } from '../detect/fsutil';

export const MAX_SOURCE_BYTES = 1024 * 1024;
export const HOOK_SOURCE = '@espresso-notify/react-native/hooks';
export const KEY_NAME = 'ESPRESSO_PUBLIC_KEY';
const EXTENSIONS = ['.tsx', '.jsx', '.ts', '.js'];

type Fn = t.FunctionDeclaration | t.FunctionExpression | t.ArrowFunctionExpression;

export interface RootInput {
  /** The file that holds the key (absolute); the root component imports it by a relative path written with `/`. */
  configFile: string;
}

/** `../config/espresso-notify` for the file `configFile` seen from `from`: relative, no extension, always written with `/` (also on Windows). */
export function importPathTo(io: FsIo, from: string, configFile: string): string {
  const relative = io.path.relative(io.path.dirname(from), configFile.replace(/\.(?:[cm]?[jt]sx?)$/, '')).split(io.path.sep).join('/');
  return relative.startsWith('.') ? relative : `./${relative}`;
}

export interface RootPlan {
  /** Absolute path of the root component, when one was found. */
  file: string | null;
  rel: string;
  result: EditResult;
  /** Lines for the closing that ask the person to check something (exit 0). */
  checks: string[];
  /** Plain information for the report (a file the wizard ignored). */
  notes: string[];
}

export interface Unsafe {
  why: string;
}

export interface Source {
  file: string;
  rel: string;
  text: string;
  ast: t.File;
}

export const unsafe = (why: string): Unsafe => ({ why });
export const isUnsafe = (value: unknown): value is Unsafe => typeof value === 'object' && value !== null && 'why' in value && Object.keys(value).length === 1;

function relOf(io: FsIo, root: string, file: string): string {
  return io.path.relative(root, file).split(io.path.sep).join('/');
}

/** Reads a source file as strict UTF-8 under the size limit and parses it; why not otherwise. */
export function load(io: FsIo, root: string, file: string): Source | Unsafe {
  const rel = relOf(io, root, file);
  let bytes: Buffer;
  try {
    bytes = io.fs.readFileSync(file);
  } catch {
    return unsafe(`${rel} could not be read`);
  }
  if (bytes.length > MAX_SOURCE_BYTES) return unsafe(`${rel} is larger than 1 MiB`);
  const text = bytes.toString('utf8');
  if (!Buffer.from(text, 'utf8').equals(bytes)) return unsafe(`${rel} is not saved as UTF-8 text`);
  if (/^(?:﻿)?(?:\s*\/\/[^\n]*\n){0,4}/.exec(text)?.[0].match(/@generated|auto-?generated|do not edit|do not modify/i)) return unsafe(`${rel} is a generated file`);
  try {
    const ast = parse(text, { sourceType: 'unambiguous', plugins: /\.ts$/i.test(file) ? ['typescript'] : ['typescript', 'jsx'], errorRecovery: false });
    return { file, rel, text, ast };
  } catch {
    return unsafe(`${rel} has a syntax error the wizard cannot read past`);
  }
}

// --- finding the file ---------------------------------------------------------------------------------------------

function filesNamed(io: FsIo, dir: string, base: string): string[] {
  const entries = listDir(io, dir);
  const found: string[] = [];
  for (const ext of EXTENSIONS) {
    const hit = findFile(entries, [`${base}${ext}`.toLowerCase()]);
    if (hit && !found.includes(hit)) found.push(hit);
  }
  return found.map((name) => io.path.join(dir, name));
}

function folderNamed(io: FsIo, dir: string, name: string): string | null {
  const hit = listDir(io, dir).find((entry) => entry.directory && entry.name.toLowerCase() === name);
  return hit ? io.path.join(dir, hit.name) : null;
}

/** A relative import (`./App`, `../x/y`) as the file it names, or `null`. */
function resolveRelative(io: FsIo, from: string, source: string): string | null {
  if (!source.startsWith('.')) return null;
  const target = io.path.resolve(io.path.dirname(from), source);
  const dir = io.path.dirname(target);
  const base = io.path.basename(target);
  const direct = listDir(io, dir).find((entry) => !entry.directory && entry.name.toLowerCase() === base.toLowerCase());
  if (direct && /\.(tsx?|jsx?)$/i.test(direct.name)) return io.path.join(dir, direct.name);
  const withExt = filesNamed(io, dir, base);
  if (withExt.length > 0) return withExt[0];
  const folder = folderNamed(io, dir, base.toLowerCase());
  if (folder) {
    const index = filesNamed(io, folder, 'index');
    if (index.length > 0) return index[0];
  }
  return null;
}

// --- reading a program --------------------------------------------------------------------------------------------

interface Scope {
  declared: Map<string, t.Node>;
  imports: Map<string, { source: string; imported: string }>;
}

export function scopeOf(program: t.Program): Scope {
  const declared = new Map<string, t.Node>();
  const imports = new Map<string, { source: string; imported: string }>();
  const variables = (declaration: t.VariableDeclaration): void => {
    for (const d of declaration.declarations) if (d.id.type === 'Identifier' && d.init) declared.set(d.id.name, d.init);
  };
  for (const node of program.body) {
    if (node.type === 'ImportDeclaration') {
      for (const spec of node.specifiers) {
        const imported = spec.type === 'ImportDefaultSpecifier' ? 'default' : spec.type === 'ImportNamespaceSpecifier' ? '*' : spec.imported.type === 'Identifier' ? spec.imported.name : spec.imported.value;
        imports.set(spec.local.name, { source: node.source.value, imported });
      }
    } else if (node.type === 'FunctionDeclaration' || node.type === 'ClassDeclaration') {
      if (node.id) declared.set(node.id.name, node);
    } else if (node.type === 'VariableDeclaration') {
      variables(node);
    } else if (node.type === 'ExportNamedDeclaration' && node.declaration) {
      const d = node.declaration;
      if (d.type === 'FunctionDeclaration' || d.type === 'ClassDeclaration') {
        if (d.id) declared.set(d.id.name, d);
      } else if (d.type === 'VariableDeclaration') variables(d);
    }
  }
  return { declared, imports };
}

type Resolved = { fn: Fn } | { binding: { source: string; imported: string } } | Unsafe;

/** Follows wrappers (`memo(App)`, `Sentry.wrap(App)`, `App as X`) and local names until a function or an import. */
function resolveExpression(node: t.Node | null | undefined, scope: Scope): Resolved {
  let current: t.Node | null | undefined = node;
  for (let step = 0; step < 12 && current; step += 1) {
    switch (current.type) {
      case 'FunctionDeclaration':
      case 'FunctionExpression':
      case 'ArrowFunctionExpression':
        return { fn: current };
      case 'ClassDeclaration':
      case 'ClassExpression':
        return unsafe('the root component is a class');
      case 'TSAsExpression':
      case 'TSSatisfiesExpression':
      case 'TSNonNullExpression':
      case 'TypeCastExpression':
      case 'ParenthesizedExpression':
        current = current.expression;
        break;
      case 'CallExpression':
        current = current.arguments[0];
        break;
      case 'Identifier': {
        const imported = scope.imports.get(current.name);
        if (imported) return { binding: imported };
        current = scope.declared.get(current.name);
        break;
      }
      default:
        return unsafe('the root component is not a function the wizard can find');
    }
  }
  return unsafe('the root component is not a function the wizard can find');
}

/** What a module exports under `name` (`default` or a name), as an expression of its own scope. */
function exportedExpression(program: t.Program, name: string): t.Node | null | undefined | Unsafe {
  for (const node of program.body) {
    if (name === 'default' && node.type === 'ExportDefaultDeclaration') return node.declaration;
    if (node.type === 'ExportNamedDeclaration') {
      if (node.declaration && name !== 'default') {
        const d = node.declaration;
        if ((d.type === 'FunctionDeclaration' || d.type === 'ClassDeclaration') && d.id?.name === name) return d;
        if (d.type === 'VariableDeclaration') {
          for (const v of d.declarations) if (v.id.type === 'Identifier' && v.id.name === name) return v.init;
        }
      }
      if (!node.source) {
        for (const spec of node.specifiers) {
          if (spec.type !== 'ExportSpecifier') continue;
          const exported = spec.exported.type === 'Identifier' ? spec.exported.name : spec.exported.value;
          if (exported === name) return spec.local;
        }
      } else if (node.specifiers.some((s) => s.type === 'ExportSpecifier' && (s.exported.type === 'Identifier' ? s.exported.name : s.exported.value) === name)) {
        return unsafe('the root component is re-exported from another file');
      }
    }
  }
  return null;
}

interface Located {
  source: Source;
  fn: Fn;
}

/** The function behind `node` of `source`, following imports into other files. */
function locate(io: FsIo, root: string, source: Source, node: t.Node | null | undefined | Unsafe, depth = 0): Located | Unsafe {
  if (isUnsafe(node)) return node;
  const resolved = resolveExpression(node, scopeOf(source.ast.program));
  if (isUnsafe(resolved)) return resolved;
  if ('fn' in resolved) return { source, fn: resolved.fn };
  if (depth >= 3) return unsafe('the root component is too many imports away');
  const file = resolveRelative(io, source.file, resolved.binding.source);
  if (!file) return unsafe(`the root component comes from "${resolved.binding.source}", which the wizard cannot follow`);
  const next = load(io, root, file);
  if (isUnsafe(next)) return next;
  const exported = exportedExpression(next.ast.program, resolved.binding.imported === '*' ? 'default' : resolved.binding.imported);
  if (exported === null || exported === undefined) return unsafe(`${next.rel} does not export the root component`);
  if (isUnsafe(exported)) return exported;
  return locate(io, root, next, exported, depth + 1);
}

export function calls(program: t.Program, matches: (callee: t.Node) => boolean): t.CallExpression[] {
  const found: t.CallExpression[] = [];
  const visit = (node: unknown): void => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    const n = node as t.Node;
    if (typeof n.type !== 'string') return;
    if (n.type === 'CallExpression' && matches(n.callee)) found.push(n);
    for (const key of Object.keys(n)) if (key !== 'loc' && key !== 'leadingComments' && key !== 'trailingComments' && key !== 'innerComments') visit((n as unknown as Record<string, unknown>)[key]);
  };
  visit(program.body);
  return found;
}

export const calleeName = (callee: t.Node): string | null =>
  callee.type === 'Identifier' ? callee.name : callee.type === 'MemberExpression' && !callee.computed && callee.property.type === 'Identifier' ? callee.property.name : null;

/** The entry file of the app: `main` of package.json, `index.js` otherwise. */
export function entryFile(io: FsIo, root: string): string | null {
  const main = readPackage(io, root)?.main;
  if (typeof main === 'string' && main !== '' && !main.startsWith('expo')) {
    const file = io.path.resolve(root, main);
    const dir = io.path.dirname(file);
    const hit = listDir(io, dir).find((entry) => !entry.directory && entry.name.toLowerCase() === io.path.basename(file).toLowerCase());
    if (hit) return io.path.join(dir, hit.name);
  }
  return filesNamed(io, root, 'index')[0] ?? null;
}

interface Lookup {
  located: Located | Unsafe;
  notes: string[];
  rel: string;
}

function lookupRoot(io: FsIo, root: string, kind: Mode): Lookup {
  const notes: string[] = [];
  const app = (...parts: string[]): string | null => {
    let dir: string | null = root;
    for (const part of parts) {
      dir = dir ? folderNamed(io, dir, part) : null;
    }
    return dir;
  };

  // 1. Expo Router: app/_layout, then src/app/_layout
  if (kind === 'expo') {
    for (const dir of [app('app'), app('src', 'app')]) {
      if (!dir) continue;
      const layouts = filesNamed(io, dir, '_layout');
      if (layouts.length === 0) continue;
      if (layouts.length > 1) {
        return { located: unsafe(`there are ${layouts.length} candidates for the root layout (${layouts.map((f) => io.path.basename(f)).join(', ')})`), notes, rel: relOf(io, root, layouts[0]) };
      }
      const source = load(io, root, layouts[0]);
      if (isUnsafe(source)) return { located: source, notes, rel: relOf(io, root, layouts[0]) };
      const ignored = [...filesNamed(io, root, 'App'), ...(app('src') ? filesNamed(io, app('src') as string, 'App') : [])];
      if (ignored.length > 0) notes.push(`Expo Router uses ${source.rel}; the wizard ignored ${relOf(io, root, ignored[0])}.`);
      return { located: locate(io, root, source, exportedExpression(source.ast.program, 'default')), notes, rel: source.rel };
    }
  }

  // 2 and 3. registerRootComponent (Expo) or AppRegistry.registerComponent (React Native) in the entry file
  const entry = entryFile(io, root);
  if (entry) {
    const source = load(io, root, entry);
    if (!isUnsafe(source)) {
      const registrations =
        kind === 'expo'
          ? calls(source.ast.program, (c) => calleeName(c) === 'registerRootComponent')
          : calls(source.ast.program, (c) => c.type === 'MemberExpression' && calleeName(c) === 'registerComponent');
      if (registrations.length > 1) return { located: unsafe(`${source.rel} registers more than one component`), notes, rel: source.rel };
      if (registrations.length === 1) {
        const call = registrations[0];
        let target: t.Node | null | undefined = kind === 'expo' ? call.arguments[0] : call.arguments[1];
        if (kind === 'bare') {
          if (target && (target.type === 'ArrowFunctionExpression' || target.type === 'FunctionExpression')) {
            if (target.body.type !== 'BlockStatement') target = target.body;
            else {
              const returns = target.body.body.filter((s): s is t.ReturnStatement => s.type === 'ReturnStatement');
              target = returns.length === 1 ? returns[0].argument : null;
            }
          } else target = null;
        }
        return { located: locate(io, root, source, target), notes, rel: source.rel };
      }
    }
  }

  // Expo without a registration the wizard can read: App next to the entry
  if (kind === 'expo') {
    for (const dir of [root, app('src')]) {
      if (!dir) continue;
      const apps = filesNamed(io, dir, 'App');
      if (apps.length === 0) continue;
      if (apps.length > 1) return { located: unsafe(`there are ${apps.length} candidates for the root component (${apps.map((f) => io.path.basename(f)).join(', ')})`), notes, rel: relOf(io, root, apps[0]) };
      const source = load(io, root, apps[0]);
      if (isUnsafe(source)) return { located: source, notes, rel: relOf(io, root, apps[0]) };
      return { located: locate(io, root, source, exportedExpression(source.ast.program, 'default')), notes, rel: source.rel };
    }
  }
  return { located: unsafe('no root component was found'), notes, rel: kind === 'expo' ? 'App.tsx' : 'index.js' };
}

// --- the edit -----------------------------------------------------------------------------------------------------

/** Start of the line after the one that holds `at`, or `null` when there is none. */
export function nextLine(text: string, at: number): number | null {
  const newline = text.indexOf('\n', at);
  return newline < 0 ? null : newline + 1;
}

/** Whether nothing but blanks or a comment follows `at` on its line. */
export function restIsBlank(text: string, at: number): boolean {
  const end = text.indexOf('\n', at);
  const rest = text.slice(at, end < 0 ? text.length : end).trim();
  return rest === '' || rest.startsWith('//') || (rest.startsWith('/*') && rest.endsWith('*/'));
}

export const lineIndent = (text: string, at: number): string => /^[ \t]*/.exec(text.slice(text.lastIndexOf('\n', at - 1) + 1))?.[0] ?? '';

export interface Style {
  quote: string;
  semi: string;
}

export function styleOf(text: string, program: t.Program): Style {
  const imports = program.body.filter((n): n is t.ImportDeclaration => n.type === 'ImportDeclaration');
  const last = imports[imports.length - 1];
  if (!last) return { quote: "'", semi: ';' };
  return { quote: text[last.source.start ?? 0] === '"' ? '"' : "'", semi: text[(last.end ?? 1) - 1] === ';' ? ';' : '' };
}

export function importAnchor(text: string, program: t.Program): number | Unsafe {
  const imports = program.body.filter((n): n is t.ImportDeclaration => n.type === 'ImportDeclaration');
  const last = imports[imports.length - 1];
  if (last) {
    const end = last.end ?? 0;
    if (!restIsBlank(text, end)) return unsafe('the last import shares its line with other code');
    return nextLine(text, end) ?? text.length;
  }
  const directive = program.directives[program.directives.length - 1];
  if (directive) return nextLine(text, directive.end ?? 0) ?? text.length;
  if (program.interpreter) return nextLine(text, program.interpreter.end ?? 0) ?? text.length;
  return 0;
}

interface HookPoint {
  anchor: number;
  indent: string;
}

function hookAnchor(text: string, fn: Fn): HookPoint | Unsafe {
  if (fn.body.type !== 'BlockStatement') return unsafe('the root component has a body that is an expression');
  const body = fn.body;
  const open = body.start ?? 0;
  if (!restIsBlank(text, open + 1)) return unsafe('the body of the root component starts on the same line as its opening brace');
  let after = open + 1;
  const lastDirective = body.directives[body.directives.length - 1];
  if (lastDirective) after = lastDirective.end ?? after;
  if (!restIsBlank(text, after)) return unsafe('the first statement of the root component shares its line');
  const anchor = nextLine(text, after);
  if (anchor === null) return unsafe('the root component ends on its first line');
  const first = lastDirective ?? body.body[0];
  const braceIndent = lineIndent(text, open);
  // The indent of the body is the one of its first line; an empty body takes the one of the brace plus one level.
  const indent = first ? lineIndent(text, first.start ?? 0) : `${braceIndent}${braceIndent.includes('\t') ? '\t' : '  '}`;
  return { anchor, indent };
}

/** The `usePushNotifications` calls of a program, outside the blocks the wizard wrote. */
function hookCalls(program: t.Program): t.CallExpression[] {
  return calls(program, (callee) => calleeName(callee) === 'usePushNotifications');
}

function sameKey(call: t.CallExpression): boolean {
  const config = call.arguments[0];
  if (!config || config.type !== 'ObjectExpression') return false;
  const prop = config.properties.find((p): p is t.ObjectProperty => p.type === 'ObjectProperty' && ((p.key.type === 'Identifier' && p.key.name === 'projectId') || (p.key.type === 'StringLiteral' && p.key.value === 'projectId')));
  return !!prop && prop.value.type === 'Identifier' && prop.value.name === KEY_NAME;
}

function combine(results: EditResult[], rel: string): EditResult {
  const manual = results.find((r) => r.kind === 'manual');
  if (manual) return manual;
  const splices: Splice[] = [];
  for (const r of results) if (r.kind === 'edit') splices.push(...r.splices);
  if (splices.length > 0) return { kind: 'edit', splices };
  return { kind: 'already', why: `The imports and the call of the hook are already in ${rel}.` };
}

function snippetFor(style: Style, importPath: string): string {
  return [
    `import { usePushNotifications } from ${style.quote}${HOOK_SOURCE}${style.quote}${style.semi}`,
    `import { ${KEY_NAME} } from ${style.quote}${importPath}${style.quote}${style.semi}`,
    '',
    `// first line of your root component:`,
    `usePushNotifications({ projectId: ${KEY_NAME} })${style.semi}`,
  ].join('\n');
}

/** The edit that puts the imports and the call of the hook in the root component; pure over the text of one file. */
export function planHookInText(source: Source, fn: Fn | null, why: string | null, importPath: string): { result: EditResult; checks: string[] } {
  const { text, ast, rel, file } = source;
  const style = styleOf(text, ast.program);
  const checks: string[] = [];
  const marks = findBlocks(text, '//');
  const hasMark = (tag: string): boolean => marks.blocks.some((b) => b.tag === tag) || marks.malformed.some((p) => p.tag === tag);

  if (!hasMark('root-hook')) {
    const written = hookCalls(ast.program).filter((c) => !marks.blocks.some((b) => (c.start ?? 0) >= b.start && (c.end ?? 0) <= b.end));
    if (written.length > 0) {
      if (!written.every(sameKey)) checks.push(`Check ${rel}: it already calls usePushNotifications, with a key other than the one of this project. The wizard did not change it.`);
      return { result: { kind: 'already', why: `usePushNotifications is already called in ${rel}.` }, checks };
    }
    const imported = [...scopeOf(ast.program).imports.keys()].includes('usePushNotifications');
    if (imported && !hasMark('root-import')) {
      return { result: { kind: 'manual', why: `${rel} already imports usePushNotifications but does not call it. Call it as the first line of the root component.`, snippet: snippetFor(style, importPath), file }, checks };
    }
  }

  const importBody = [
    `import { usePushNotifications } from ${style.quote}${HOOK_SOURCE}${style.quote}${style.semi}`,
    `import { ${KEY_NAME} } from ${style.quote}${importPath}${style.quote}${style.semi}`,
  ].join('\n');
  const needImport = !hasMark('root-import');
  const needHook = !hasMark('root-hook');
  const failure = (reason: string): { result: EditResult; checks: string[] } => ({
    result: { kind: 'manual', why: `The root component was not changed: ${reason}. Add the two imports after your last import and the call as the first line of the root component of ${rel}.`, snippet: snippetFor(style, importPath), file },
    checks,
  });
  let importPoint: number | Unsafe | null = null;
  let hookPoint: HookPoint | Unsafe | null = null;
  if (needImport) importPoint = importAnchor(text, ast.program);
  if (needHook) hookPoint = why ? unsafe(why) : fn ? hookAnchor(text, fn) : unsafe('no root component was found');
  if (importPoint !== null && isUnsafe(importPoint)) return failure(importPoint.why);
  if (hookPoint !== null && isUnsafe(hookPoint)) return failure(hookPoint.why);

  const importSpec: BlockSpec = { file: rel, tag: 'root-import', comment: '//', anchor: typeof importPoint === 'number' ? importPoint : null, body: importBody };
  const hookIndent = hookPoint && !isUnsafe(hookPoint) ? hookPoint.indent : '';
  const hookSpec: BlockSpec = {
    file: rel,
    tag: 'root-hook',
    comment: '//',
    anchor: hookPoint && !isUnsafe(hookPoint) ? hookPoint.anchor : null,
    body: `${hookIndent}usePushNotifications({ projectId: ${KEY_NAME} })${style.semi}`,
    indent: hookIndent,
  };
  const results = [mergeBlock(text, importSpec), mergeBlock(text, hookSpec)];
  return { result: combine(results, rel), checks };
}

/** Finds the root component of the app in `root` and plans the imports and the call of the hook. */
export function planRootComponent(io: FsIo, root: string, kind: Mode, input: RootInput): RootPlan {
  const found = lookupRoot(io, root, kind);
  const missing = (why: string, rel: string): RootPlan => ({
    file: null,
    rel,
    result: {
      kind: 'manual',
      why: `The root component was not changed: ${why}. Add the two imports after your last import and the call as the first line of your root component.`,
      snippet: snippetFor({ quote: "'", semi: ';' }, importPathTo(io, io.path.join(root, 'App'), input.configFile)),
      file: rel,
    },
    checks: [],
    notes: found.notes,
  });
  if (isUnsafe(found.located)) return missing(found.located.why, found.rel);
  const { source, fn } = found.located;
  const { result, checks } = planHookInText(source, fn, null, importPathTo(io, source.file, input.configFile));
  return { file: source.file, rel: source.rel, result, checks, notes: found.notes };
}

