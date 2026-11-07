/**
 * What kind of web app this is: the framework, the folder the server serves at the root (where the service worker goes),
 * the entry point the client is imported from, the development port and the base prefix. Reads only. The configuration
 * files (`vite.config.*`, `next.config.*`, `svelte.config.*`, `nuxt.config.*`, `astro.config.*`, `angular.json`) are
 * read as text by a parser that locates literals; the file is never run, and a value that is not a literal is never
 * guessed: the worker then becomes a step the person does by hand, with the exact path.
 */
import type * as t from '@babel/types';
import { allDependencies, isFile, listDir, readPackage, type FsIo, type PackageJson } from '../detect/fsutil';
import { installedVersion, majorFromRange } from '../detect/versions';
import { findFile, findFolder } from '../engine/json-insert';
import { angularWorkspace } from './angular-entry';
import { isUnsafe } from '../js/root-component';
import { loadInside, readInside, resolveInside } from './safe-path';

export type WebFramework = 'next' | 'nuxt' | 'sveltekit' | 'angular' | 'remix' | 'react-router' | 'astro' | 'cra' | 'vue-cli' | 'solidstart' | 'vite' | 'other' | 'plain';

/** The interface library of a Vite app (SWF-01): the one `package.json` names, never guessed from a plugin. */
export type WebUi = 'react' | 'preact' | 'vue' | 'svelte' | 'solid';

/** Makes a `switch` over a closed union fail to compile when a case is forgotten. */
export function exhaustive(value: never): never {
  throw new Error(`unhandled case: ${String(value)}`);
}

export const FRAMEWORK_LABELS: Record<WebFramework, string> = {
  next: 'Next.js',
  nuxt: 'Nuxt',
  sveltekit: 'SvelteKit',
  angular: 'Angular',
  remix: 'Remix',
  'react-router': 'React Router',
  astro: 'Astro',
  cra: 'Create React App',
  'vue-cli': 'Vue CLI',
  solidstart: 'SolidStart',
  vite: 'Vite',
  other: 'web app',
  plain: 'a page without a bundler',
};

/** The lowest versions the wizard edits (SWW-01.7). */
export const NEXT_FLOOR = 13;
export const ANGULAR_FLOOR = 17;
export const REMIX_FLOOR = 2;
export const REACT_ROUTER_FLOOR = 7;
export const ASTRO_FLOOR = 4;
export const SOLIDSTART_FLOOR = 1;

export interface WebDetection {
  framework: WebFramework;
  /** The name the person reads (`Next.js`). */
  label: string;
  /** Next.js only. */
  router?: 'app' | 'pages';
  /** Vite only: the one interface library the dependencies name (`null` for none or for more than one). */
  ui: WebUi | null;
  /** The major version of the framework, when the installed package or the range names one. */
  version: number | null;
  hasPackageJson: boolean;
  /** False for a page with an `index.html` and no bundler: the package cannot be imported there. */
  hasBundler: boolean;
  /** The folder the server serves at the root, from the app folder, written with `/`; `null` when it is not a literal the wizard can read. */
  publicDir: string | null;
  /** When `publicDir` is `null`: why, and the path to put the worker in by hand. */
  publicManual?: { why: string; path: string };
  /** The file the client is imported from (the layout for the Next.js App Router), from the app folder with `/`; `null` when none was found. */
  entry: string | null;
  /** Why `entry` is `null` when the app declares more than one candidate or a value the wizard cannot read (it then is a step by hand). */
  entryWhy?: string;
  /** Angular: the applications of `angular.json` (more than one means no entry was chosen). */
  projects?: string[];
  /** The entry already imports `@espresso-notify/web` by hand (SWW-01.8). */
  sdkImported: boolean;
  devPort: number;
  /** A literal base prefix other than `/` (`/docs/`), else `null`. */
  base: string | null;
  /** Next.js `distDir`, when a literal names one. Recorded only: the worker goes in the public folder, never in the build output. */
  buildDir: string | null;
  /** Why the wizard refuses this version (exit 1). */
  floorProblem?: string;
  /** Plain information for the report (a file the wizard ignored). */
  notes: string[];
}

export const detectedMessage = (web: Pick<WebDetection, 'framework' | 'label'>): string =>
  web.framework === 'plain' ? 'Detected a web page without a bundler.' : `Detected a web app (${web.label}).`;

const NAMES = (deps: Record<string, string>, ...names: string[]): boolean => names.some((name) => deps[name] !== undefined);
const PREFIX = (deps: Record<string, string>, prefix: string): boolean => Object.keys(deps).some((name) => name.startsWith(prefix));

const OTHER_FRAMEWORKS = ['gatsby', '@docusaurus/core', '@11ty/eleventy', '@builder.io/qwik', '@builder.io/qwik-city'];
/** The name the person reads for a framework the wizard installs for but does not edit. */
const OTHER_LABELS: [string, string][] = [['gatsby', 'Gatsby'], ['@docusaurus/core', 'Docusaurus'], ['@11ty/eleventy', 'Eleventy'], ['@builder.io/qwik-city', 'Qwik City'], ['@builder.io/qwik', 'Qwik']];
const OTHER_BUNDLERS = ['webpack', 'parcel', 'esbuild', 'rollup', '@rspack/core', '@rsbuild/core', 'snowpack'];

/** The framework a `package.json` declares, in the order that settles overlaps (SvelteKit and Astro list `vite` too). `null` for none. */
export function frameworkOf(deps: Record<string, string>): WebFramework | null {
  if (NAMES(deps, 'next')) return 'next';
  if (NAMES(deps, 'nuxt', 'nuxt3')) return 'nuxt';
  if (NAMES(deps, '@sveltejs/kit')) return 'sveltekit';
  if (NAMES(deps, '@angular/core')) return 'angular';
  if (PREFIX(deps, '@remix-run/')) return 'remix';
  if (PREFIX(deps, '@react-router/')) return 'react-router';
  if (NAMES(deps, 'astro')) return 'astro';
  if (NAMES(deps, 'react-scripts')) return 'cra';
  if (NAMES(deps, '@vue/cli-service')) return 'vue-cli';
  if (NAMES(deps, '@solidjs/start')) return 'solidstart';
  if (NAMES(deps, ...OTHER_FRAMEWORKS)) return 'other';
  if (NAMES(deps, 'vite')) return 'vite';
  return null;
}

const UI_PACKAGES: [WebUi, string][] = [['react', 'react'], ['preact', 'preact'], ['vue', 'vue'], ['svelte', 'svelte'], ['solid', 'solid-js']];
const UI_LABELS: Record<WebUi, string> = { react: 'React', preact: 'Preact', vue: 'Vue', svelte: 'Svelte', solid: 'Solid' };

/** The interface library of a Vite app: exactly one of the five in the dependencies, else `null`. */
export function uiOf(deps: Record<string, string>): WebUi | null {
  const found = UI_PACKAGES.filter(([, name]) => deps[name] !== undefined).map(([ui]) => ui);
  return found.length === 1 ? found[0] : null;
}

/** The name the person reads for a Vite app. React keeps the plain name the first release of the wizard printed. */
const viteLabel = (ui: WebUi | null): string => (ui === null || ui === 'react' ? FRAMEWORK_LABELS.vite : `${FRAMEWORK_LABELS.vite} + ${UI_LABELS[ui]}`);

/** True when the dependencies name a web framework the wizard knows (the list of SWW-01.1). */
export const hasWebFramework = (deps: Record<string, string>): boolean => {
  const framework = frameworkOf(deps);
  return framework !== null && framework !== 'other';
};

// --- reading a configuration as text ------------------------------------------------------------------------------

type Literal = { kind: 'value'; value: string | number | boolean } | { kind: 'dynamic' } | { kind: 'absent' };
const ABSENT: Literal = { kind: 'absent' };
const DYNAMIC: Literal = { kind: 'dynamic' };

const keyName = (key: t.Node): string | null => (key.type === 'Identifier' ? key.name : key.type === 'StringLiteral' ? key.value : null);

function topLevelValue(program: t.Program, name: string): t.Node | null {
  for (const node of program.body) {
    const declaration = node.type === 'ExportNamedDeclaration' && node.declaration ? node.declaration : node;
    if (declaration.type !== 'VariableDeclaration') continue;
    for (const declarator of declaration.declarations) if (declarator.id.type === 'Identifier' && declarator.id.name === name) return declarator.init ?? null;
  }
  return null;
}

/** The object literal a value stands for: itself, or the argument of `defineConfig(...)`, or what a function returns, or a constant. */
function objectOf(node: t.Node | null | undefined, program: t.Program, depth = 0): t.ObjectExpression | null {
  if (!node || depth > 6) return null;
  switch (node.type) {
    case 'ObjectExpression':
      return node;
    case 'TSAsExpression':
    case 'TSSatisfiesExpression':
    case 'ParenthesizedExpression':
    case 'TSNonNullExpression':
      return objectOf(node.expression, program, depth + 1);
    case 'Identifier':
      return objectOf(topLevelValue(program, node.name), program, depth + 1);
    case 'ArrowFunctionExpression':
    case 'FunctionExpression':
    case 'FunctionDeclaration': {
      if (node.body.type !== 'BlockStatement') return objectOf(node.body, program, depth + 1);
      const returns = node.body.body.filter((s): s is t.ReturnStatement => s.type === 'ReturnStatement');
      return objectOf(returns[returns.length - 1]?.argument, program, depth + 1);
    }
    case 'CallExpression': {
      for (const argument of node.arguments) {
        const found = objectOf(argument, program, depth + 1);
        if (found) return found;
      }
      return objectOf(node.callee, program, depth + 1);
    }
    default:
      return null;
  }
}

/** The object a configuration exports (`export default`, `module.exports =`). */
export function configObject(program: t.Program): t.ObjectExpression | null {
  for (const node of program.body) {
    if (node.type === 'ExportDefaultDeclaration') {
      const found = objectOf(node.declaration, program);
      if (found) return found;
    }
    if (node.type === 'ExpressionStatement' && node.expression.type === 'AssignmentExpression') {
      const left = node.expression.left;
      if (left.type === 'MemberExpression' && left.object.type === 'Identifier' && left.object.name === 'module' && left.property.type === 'Identifier' && left.property.name === 'exports') {
        const found = objectOf(node.expression.right, program);
        if (found) return found;
      }
    }
  }
  return null;
}

function literalOf(node: t.Node): Literal {
  switch (node.type) {
    case 'StringLiteral':
    case 'NumericLiteral':
    case 'BooleanLiteral':
      return { kind: 'value', value: node.value };
    case 'TemplateLiteral':
      return node.expressions.length === 0 ? { kind: 'value', value: node.quasis.map((q) => q.value.cooked ?? '').join('') } : DYNAMIC;
    case 'TSAsExpression':
    case 'TSSatisfiesExpression':
    case 'ParenthesizedExpression':
      return literalOf(node.expression);
    default:
      return DYNAMIC;
  }
}

/** The last key of `path` looked for in the text of a configuration that could not be parsed. */
function lookupInText(text: string, path: string[]): Literal {
  const key = path[path.length - 1];
  const found = new RegExp(`(?:^|[\\s,{])['"]?${key}['"]?\\s*:\\s*(?:(['"\`])([^'"\`\\n$]*)\\1|(true|false|\\d+))`, 'm').exec(text);
  if (found) return { kind: 'value', value: found[2] !== undefined ? found[2] : found[3] === 'true' ? true : found[3] === 'false' ? false : Number(found[3]) };
  return new RegExp(`(?:^|[\\s,{])['"]?${key}['"]?\\s*[:,}]`, 'm').test(text) ? DYNAMIC : ABSENT;
}

/** The setting `path` of the first configuration file called one of `names` in `folder`. */
export function setting(io: FsIo, folder: string, names: string[], path: string[]): Literal {
  const name = findFile(listDir(io, folder), names);
  if (!name) return ABSENT;
  const file = io.path.join(folder, name);
  const source = loadInside(io, folder, file);
  if (!isUnsafe(source)) {
    const object = configObject(source.ast.program);
    if (object) return lookupObject(object, path, source.ast.program);
  }
  const text = readInside(io, folder, name);
  return typeof text === 'string' ? lookupInText(text, path) : ABSENT;
}

/** The value at `path` in an object literal: a literal, `dynamic` (it is there and is not a literal) or `absent`. */
function lookupObject(object: t.ObjectExpression, path: string[], program: t.Program): Literal {
  let current = object;
  for (let i = 0; i < path.length; i += 1) {
    const prop = current.properties.find((p): p is t.ObjectProperty => p.type === 'ObjectProperty' && keyName(p.key) === path[i]);
    if (!prop) return ABSENT;
    if (i === path.length - 1) return literalOf(prop.value);
    const next = objectOf(prop.value, program);
    if (!next) return DYNAMIC;
    current = next;
  }
  return ABSENT;
}

const CONFIG_NAMES = (base: string): string[] => ['ts', 'js', 'mjs', 'mts', 'cjs', 'cts'].map((ext) => `${base}.config.${ext}`);

// --- the pieces of a detection ------------------------------------------------------------------------------------

const firstOf = (io: FsIo, dir: string, bases: string[]): string | null => {
  const entries = listDir(io, dir);
  for (const base of bases) {
    const hit = findFile(entries, ['tsx', 'ts', 'jsx', 'js', 'mjs'].map((ext) => `${base}.${ext}`));
    if (hit) return io.path.join(dir, hit);
  }
  return null;
};

const rel = (io: FsIo, root: string, file: string): string => io.path.relative(root, file).split(io.path.sep).join('/');

function folderIn(io: FsIo, root: string, ...parts: string[]): string | null {
  let dir = root;
  for (const part of parts) {
    const hit = findFolder(listDir(io, dir), part);
    if (!hit) return null;
    dir = io.path.join(dir, hit);
  }
  return dir;
}

function majorOf(io: FsIo, root: string, name: string, deps: Record<string, string>): number | null {
  return installedVersion(io, root, name)?.major ?? majorFromRange(deps[name]);
}

const DEV_PORTS: Record<WebFramework, number> = {
  next: 3000,
  nuxt: 3000,
  sveltekit: 5173,
  angular: 4200,
  remix: 5173,
  'react-router': 5173,
  astro: 4321,
  cra: 3000,
  'vue-cli': 8080,
  solidstart: 3000,
  vite: 5173,
  other: 3000,
  plain: 8080,
};

/** `--port 4000`, `--port=4000`, `-p 4000` in the scripts that start the development server. */
function portFromScripts(pkg: PackageJson | null): number | null {
  const scripts = (pkg?.scripts ?? {}) as Record<string, unknown>;
  for (const name of ['dev', 'start', 'serve']) {
    const script = scripts[name];
    if (typeof script !== 'string') continue;
    const found = /(?:--port(?:=|\s+)|\s-p(?:=|\s*))(\d{2,5})\b/.exec(script);
    if (found) {
      const port = Number(found[1]);
      if (port > 0 && port < 65536) return port;
    }
  }
  return null;
}

const portOf = (literal: Literal): number | null => (literal.kind === 'value' && typeof literal.value === 'number' && literal.value > 0 && literal.value < 65536 ? literal.value : null);

const baseOf = (literal: Literal): string | null => (literal.kind === 'value' && typeof literal.value === 'string' && literal.value !== '' && literal.value !== '/' ? literal.value : null);

/** The files a `<script type="module" src>` of `index.html` names, in the order of the page, as paths of the app written with `/`. */
function moduleScripts(io: FsIo, root: string): { rel: string; inBody: boolean }[] {
  const html = readInside(io, root, 'index.html');
  if (typeof html !== 'string') return [];
  const body = html.search(/<body\b/i);
  const found: { rel: string; inBody: boolean }[] = [];
  for (const match of html.matchAll(/<script\b[^>]*>/gi)) {
    const tag = match[0];
    if (!/\btype\s*=\s*["']module["']/i.test(tag)) continue;
    const src = /\bsrc\s*=\s*["']([^"'?#]+)["']/i.exec(tag)?.[1];
    if (!src || /^[a-z]+:/i.test(src) || src.startsWith('//')) continue;
    // A leading `/` is the root of the site, which Vite maps to the app folder.
    const file = resolveInside(io, root, root, src.replace(/^\.?\/+/, ''));
    if (typeof file !== 'string' || !isFile(io, file)) continue;
    const rel = io.path.relative(root, file).split(io.path.sep).join('/');
    if (!found.some((entry) => entry.rel === rel)) found.push({ rel, inBody: body >= 0 && (match.index ?? 0) > body });
  }
  return found;
}

/**
 * The entry of a Vite app: the module script of `index.html` (SWF-02.1). With more than one, the one inside `<body>` (SWF-02.2);
 * when that does not settle it either, there is no entry and `why` names the candidates, so the edit is a step by hand.
 */
function viteEntry(io: FsIo, root: string): { entry: string | null; why?: string } {
  const scripts = moduleScripts(io, root);
  if (scripts.length === 1) return { entry: scripts[0].rel };
  if (scripts.length > 1) {
    const inBody = scripts.filter((script) => script.inBody);
    if (inBody.length === 1) return { entry: inBody[0].rel };
    return { entry: null, why: `index.html loads more than one module script (${scripts.map((script) => script.rel).join(', ')})` };
  }
  const src = folderIn(io, root, 'src');
  const guess = src ? firstOf(io, src, ['main', 'index']) : null;
  return { entry: guess ? rel(io, root, guess) : null };
}

/** True when a literal `root` of a Vite configuration is the app folder itself (`.`, `./`, the folder's own absolute path). */
function viteRootIsApp(io: FsIo, root: string, value: string): boolean {
  if (value === '' || value.includes('\0')) return false;
  const target = io.path.resolve(root, value);
  return target === io.path.resolve(root);
}

/** `pages` of `vue.config.*`: the entries it names with literals, nothing, or a value the wizard cannot read. */
function vuePages(io: FsIo, root: string): { kind: 'none' } | { kind: 'dynamic' } | { kind: 'entries'; entries: string[] } {
  const name = findFile(listDir(io, root), CONFIG_NAMES('vue'));
  if (!name) return { kind: 'none' };
  const source = loadInside(io, root, io.path.join(root, name));
  if (isUnsafe(source)) return { kind: 'none' };
  const config = configObject(source.ast.program);
  const pages = config?.properties.find((p): p is t.ObjectProperty => p.type === 'ObjectProperty' && keyName(p.key) === 'pages');
  if (!pages) return { kind: 'none' };
  const object = objectOf(pages.value, source.ast.program);
  if (!object) return { kind: 'dynamic' };
  const entries: string[] = [];
  for (const property of object.properties) {
    if (property.type !== 'ObjectProperty') return { kind: 'dynamic' };
    const value = property.value;
    const direct = literalOf(value);
    if (direct.kind === 'value' && typeof direct.value === 'string') {
      entries.push(direct.value);
      continue;
    }
    const inner = value.type === 'ObjectExpression' ? lookupObject(value, ['entry'], source.ast.program) : DYNAMIC;
    if (inner.kind === 'value' && typeof inner.value === 'string') entries.push(inner.value);
    else return { kind: 'dynamic' };
  }
  return entries.length === 0 ? { kind: 'none' } : { kind: 'entries', entries };
}

function indexHtmlFolder(io: FsIo, root: string): string | null {
  for (const folder of ['', 'public', 'www', 'static', 'src']) {
    const dir = folder === '' ? root : folderIn(io, root, folder);
    if (dir && isFile(io, io.path.join(dir, 'index.html'))) return dir;
  }
  return null;
}

function angularBaseFromHtml(io: FsIo, root: string): string | null {
  const html = readInside(io, root, 'src/index.html');
  const href = typeof html === 'string' ? /<base\b[^>]*\bhref\s*=\s*["']([^"']*)["']/i.exec(html)?.[1] : undefined;
  return href === undefined ? null : baseOf({ kind: 'value', value: href });
}

const sdkImportedIn = (io: FsIo, root: string, rel: string | null): boolean => {
  if (!rel) return false;
  const text = readInside(io, root, rel);
  return typeof text === 'string' && /['"]@espresso-notify\/web(?:\/[^'"]*)?['"]/.test(text);
};

// --- the detection -------------------------------------------------------------------------------------------------

/**
 * The web app in `root`, or `null` when there is none. Without `explicit` (no `-i web`) only a framework of the list of
 * SWW-01.1 counts; with it a page with an `index.html`, and any package with a bundler, count too.
 */
export function detectWeb(io: FsIo, root: string, pkg: PackageJson | null, explicit = false): WebDetection | null {
  const deps = pkg ? allDependencies(pkg) : {};
  let framework = frameworkOf(deps);
  if (framework === 'other' && !explicit) framework = null;
  const hasPackageJson = pkg !== null;
  const htmlFolder = indexHtmlFolder(io, root);
  if (framework === null && explicit) {
    if (NAMES(deps, ...OTHER_BUNDLERS) && (htmlFolder !== null || hasPackageJson)) framework = 'other';
    else if (htmlFolder !== null) framework = 'plain';
  }
  if (framework === null) return null;

  const notes: string[] = [];
  const detection: WebDetection = {
    framework,
    label: FRAMEWORK_LABELS[framework],
    ui: null,
    version: null,
    hasPackageJson,
    hasBundler: framework !== 'plain',
    publicDir: null,
    entry: null,
    sdkImported: false,
    devPort: DEV_PORTS[framework],
    base: null,
    buildDir: null,
    notes,
  };
  const manual = (why: string, path: string): void => {
    detection.publicDir = null;
    detection.publicManual = { why, path: `${path}/push/espressonotify/espresso-notify-sw.js` };
  };
  /** The public folder a configuration names with a literal, else the default; a value that is not a literal is a manual step. */
  const publicFrom = (names: string[], path: string[], fallback: string): void => {
    const value = setting(io, root, names, path);
    if (value.kind === 'value' && typeof value.value === 'string' && value.value !== '') {
      detection.publicDir = value.value.replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '');
    } else if (value.kind === 'absent') detection.publicDir = fallback;
    else manual(`the configuration sets \`${path.join('.')}\` and the wizard cannot read where it points`, fallback);
  };
  const scriptPort = portFromScripts(pkg);

  switch (framework) {
    case 'next': {
      const version = majorOf(io, root, 'next', deps);
      detection.version = version;
      const hasApp = folderIn(io, root, 'app') ?? folderIn(io, root, 'src', 'app');
      const hasPages = folderIn(io, root, 'pages') ?? folderIn(io, root, 'src', 'pages');
      const appLayout = hasApp ? firstOf(io, hasApp, ['layout']) : null;
      const pagesApp = hasPages ? firstOf(io, hasPages, ['_app']) : null;
      if (appLayout) {
        detection.router = 'app';
        detection.entry = rel(io, root, appLayout);
        if (pagesApp) notes.push(`Next.js uses the App Router (${detection.entry}); the wizard ignored the Pages Router (${rel(io, root, pagesApp)}).`);
      } else if (pagesApp) {
        detection.router = 'pages';
        detection.entry = rel(io, root, pagesApp);
      }
      if (version !== null && version < NEXT_FLOOR && !pagesApp) {
        detection.floorProblem = `Next.js ${version} is too old. The wizard needs Next.js ${NEXT_FLOOR} or newer, or an app with pages/_app.`;
      }
      detection.publicDir = 'public';
      const names = CONFIG_NAMES('next');
      detection.base = baseOf(setting(io, root, names, ['basePath']));
      const dist = setting(io, root, names, ['distDir']);
      if (dist.kind === 'value' && typeof dist.value === 'string') detection.buildDir = dist.value;
      break;
    }
    case 'nuxt': {
      const version = majorOf(io, root, 'nuxt', deps);
      detection.version = version;
      detection.publicDir = version !== null && version < 3 ? 'static' : 'public';
      detection.base = baseOf(setting(io, root, CONFIG_NAMES('nuxt'), ['app', 'baseURL']));
      break;
    }
    case 'sveltekit': {
      detection.version = majorOf(io, root, '@sveltejs/kit', deps);
      publicFrom(CONFIG_NAMES('svelte'), ['kit', 'files', 'assets'], 'static');
      detection.base = baseOf(setting(io, root, CONFIG_NAMES('svelte'), ['kit', 'paths', 'base']));
      const src = folderIn(io, root, 'src');
      detection.entry = src ? ((entry) => (entry ? rel(io, root, entry) : null))(firstOf(io, src, ['hooks.client'])) : null;
      break;
    }
    case 'angular': {
      const version = majorOf(io, root, '@angular/core', deps);
      detection.version = version;
      if (version !== null && version < ANGULAR_FLOOR) detection.floorProblem = `Angular ${version} is too old. The wizard needs Angular ${ANGULAR_FLOOR} or newer.`;
      const angular = angularWorkspace(io, root);
      detection.projects = angular.projects;
      if (angular.publicDir) detection.publicDir = angular.publicDir;
      else manual('Angular serves at the root only the folders listed in `assets` of angular.json with no output folder, and none is', 'public');
      detection.base = angular.base ?? angularBaseFromHtml(io, root);
      if (angular.port) detection.devPort = angular.port;
      if (angular.entry) detection.entry = angular.entry;
      else if (angular.projects.length === 0 && isFile(io, io.path.join(root, 'src', 'main.ts'))) detection.entry = 'src/main.ts';
      if (detection.entry === null && angular.projects.length > 1) detection.entryWhy = `angular.json has more than one application (${angular.projects.join(', ')})`;
      break;
    }
    case 'cra': {
      detection.publicDir = 'public';
      const src = folderIn(io, root, 'src');
      const entry = src ? firstOf(io, src, ['index']) : null;
      detection.entry = entry ? rel(io, root, entry) : null;
      break;
    }
    case 'vue-cli': {
      detection.version = majorOf(io, root, '@vue/cli-service', deps);
      detection.publicDir = 'public';
      const names = CONFIG_NAMES('vue');
      const publicPath = setting(io, root, names, ['publicPath']);
      detection.base = baseOf(publicPath);
      if (publicPath.kind === 'dynamic') notes.push('vue.config sets publicPath to a value the wizard cannot read, so it assumes the app is served at the root of the domain.');
      const port = portOf(setting(io, root, names, ['devServer', 'port']));
      if (port) detection.devPort = port;
      const pages = vuePages(io, root);
      if (pages.kind === 'dynamic') {
        detection.entryWhy = 'vue.config sets `pages` to a value the wizard cannot read';
      } else if (pages.kind === 'entries' && pages.entries.length > 1) {
        detection.entryWhy = `vue.config lists more than one page (${pages.entries.join(', ')})`;
      } else if (pages.kind === 'entries') {
        const file = resolveInside(io, root, root, pages.entries[0].replace(/^\.?\/+/, ''));
        if (typeof file === 'string' && isFile(io, file)) detection.entry = rel(io, root, file);
        else detection.entryWhy = `the page entry ${pages.entries[0]} of vue.config is not a file inside the app`;
      } else {
        const src = folderIn(io, root, 'src');
        const entry = src ? firstOf(io, src, ['main']) : null;
        detection.entry = entry ? rel(io, root, entry) : null;
      }
      break;
    }
    case 'solidstart': {
      const version = majorOf(io, root, '@solidjs/start', deps);
      detection.version = version;
      if (version !== null && version < SOLIDSTART_FLOOR) detection.floorProblem = `SolidStart ${version} is too old. The wizard needs SolidStart ${SOLIDSTART_FLOOR} or newer.`;
      const viteNames = CONFIG_NAMES('vite');
      const appNames = CONFIG_NAMES('app');
      // SolidStart 1 keeps its settings in app.config.* and serves on 3000; SolidStart 2 is a Vite app (vite.config.*, port 5173).
      const isVite = version !== null ? version >= 2 : findFile(listDir(io, root), viteNames) !== undefined;
      detection.devPort = isVite ? 5173 : 3000;
      publicFrom(viteNames, ['publicDir'], 'public');
      const port = portOf(setting(io, root, appNames, ['server', 'port'])) ?? portOf(setting(io, root, appNames, ['vite', 'server', 'port'])) ?? portOf(setting(io, root, viteNames, ['server', 'port']));
      if (port) detection.devPort = port;
      detection.base = baseOf(setting(io, root, viteNames, ['base'])) ?? baseOf(setting(io, root, appNames, ['vite', 'base']));
      const src = folderIn(io, root, 'src');
      const entry = src ? firstOf(io, src, ['entry-client']) : null;
      detection.entry = entry ? rel(io, root, entry) : null;
      if (detection.entry === null) detection.entryWhy = 'the app has no src/entry-client file, and the wizard does not create one';
      break;
    }
    case 'vite': {
      detection.version = majorOf(io, root, 'vite', deps);
      detection.ui = uiOf(deps);
      detection.label = viteLabel(detection.ui);
      const names = CONFIG_NAMES('vite');
      const publicDir = setting(io, root, names, ['publicDir']);
      if (publicDir.kind === 'value' && publicDir.value === false) manual('the Vite configuration turns the public folder off (`publicDir: false`)', 'public');
      else publicFrom(names, ['publicDir'], 'public');
      detection.base = baseOf(setting(io, root, names, ['base']));
      const port = portOf(setting(io, root, names, ['server', 'port']));
      if (port) detection.devPort = port;
      const found = viteEntry(io, root);
      detection.entry = found.entry;
      if (found.why) detection.entryWhy = found.why;
      // `root` moves index.html and the public folder somewhere the wizard does not look; unless it names the app folder itself
      // (or is absent), the entry and the public folder are steps by hand (SWF-10.3).
      const viteRoot = setting(io, root, names, ['root']);
      if (viteRoot.kind !== 'absent' && !(viteRoot.kind === 'value' && typeof viteRoot.value === 'string' && viteRootIsApp(io, root, viteRoot.value))) {
        detection.entry = null;
        detection.entryWhy = 'the Vite configuration sets `root` to a folder other than the app folder, or to a value the wizard cannot read';
        manual('the Vite configuration sets `root` to a folder other than the app folder, or to a value the wizard cannot read', 'public');
      }
      break;
    }
    case 'remix':
    case 'react-router': {
      const version = framework === 'remix' ? (majorOf(io, root, '@remix-run/react', deps) ?? majorOf(io, root, '@remix-run/dev', deps)) : (majorOf(io, root, '@react-router/dev', deps) ?? majorOf(io, root, 'react-router', deps));
      detection.version = version;
      const floor = framework === 'remix' ? REMIX_FLOOR : REACT_ROUTER_FLOOR;
      if (version !== null && version < floor) detection.floorProblem = `${FRAMEWORK_LABELS[framework]} ${version} is too old. The wizard needs ${FRAMEWORK_LABELS[framework]} ${floor} or newer.`;
      detection.publicDir = 'public';
      const app = folderIn(io, root, 'app');
      const entry = app ? firstOf(io, app, ['entry.client']) : null;
      detection.entry = entry ? rel(io, root, entry) : null;
      if (!NAMES(deps, 'vite') && framework === 'remix') detection.devPort = 3000;
      break;
    }
    case 'astro': {
      const version = majorOf(io, root, 'astro', deps);
      detection.version = version;
      if (version !== null && version < ASTRO_FLOOR) detection.floorProblem = `Astro ${version} is too old. The wizard needs Astro ${ASTRO_FLOOR} or newer.`;
      publicFrom(CONFIG_NAMES('astro'), ['publicDir'], 'public');
      break;
    }
    case 'other': {
      const named = OTHER_LABELS.find(([name]) => deps[name] !== undefined);
      if (named) detection.label = named[1];
      // Gatsby serves `static/` at the root; its `public/` is the build output, never a place for a file of the app (SWF-08.1).
      if (deps.gatsby !== undefined) {
        detection.publicDir = 'static';
        break;
      }
      const folder = folderIn(io, root, 'public') ?? folderIn(io, root, 'static') ?? folderIn(io, root, 'www') ?? htmlFolder;
      if (folder) detection.publicDir = rel(io, root, folder) || '.';
      else manual('the wizard could not tell which folder the server serves at the root', 'public');
      break;
    }
    case 'plain': {
      detection.publicDir = htmlFolder ? rel(io, root, htmlFolder) || '.' : '.';
      break;
    }
    default:
      return exhaustive(framework);
  }

  if (scriptPort) detection.devPort = scriptPort;
  detection.sdkImported = sdkImportedIn(io, root, detection.entry);
  if (detection.publicDir === '') detection.publicDir = '.';
  return detection;
}

/**
 * Whether the folder is a web app and not a package that only depends on a framework (a UI library built with Vite, a
 * tooling folder): the file or the folder that makes the framework build something. Used to list the apps of a monorepo.
 */
export function isWebApp(io: FsIo, dir: string, pkg: PackageJson): boolean {
  const framework = frameworkOf(allDependencies(pkg));
  if (framework === null || framework === 'other') return false;
  const entries = listDir(io, dir);
  const has = (...names: string[]): boolean => findFile(entries, names) !== undefined;
  const folder = (...names: string[]): boolean => names.some((name) => findFolder(entries, name) !== undefined);
  const src = findFolder(entries, 'src');
  const inSrc = (name: string): boolean => (src ? findFolder(listDir(io, io.path.join(dir, src)), name) !== undefined : false);
  switch (framework) {
    case 'next':
      return folder('app', 'pages') || inSrc('app') || inSrc('pages') || has(...CONFIG_NAMES('next'));
    case 'nuxt':
      return has(...CONFIG_NAMES('nuxt'), 'app.vue') || folder('pages');
    case 'sveltekit':
      return has(...CONFIG_NAMES('svelte')) || inSrc('routes');
    case 'angular':
      return has('angular.json');
    case 'remix':
    case 'react-router':
      return has(...CONFIG_NAMES('remix'), ...CONFIG_NAMES('react-router')) || (folder('app') && firstOf(io, io.path.join(dir, findFolder(entries, 'app') ?? 'app'), ['root']) !== null);
    case 'astro':
      return has(...CONFIG_NAMES('astro'));
    case 'cra':
      return src !== undefined && firstOf(io, io.path.join(dir, src), ['index']) !== null;
    case 'vue-cli':
      return has(...CONFIG_NAMES('vue')) || (src !== undefined && firstOf(io, io.path.join(dir, src), ['main']) !== null);
    case 'solidstart':
      return has(...CONFIG_NAMES('app'), ...CONFIG_NAMES('vite')) || (src !== undefined && firstOf(io, io.path.join(dir, src), ['entry-client']) !== null);
    case 'vite':
    case 'plain':
      return has('index.html') || has(...CONFIG_NAMES('vite'));
    default:
      return exhaustive(framework);
  }
}

/** What the wizard looked for, for the refusal of `-i web` in a folder with no web app. */
export const WEB_LOOKED_FOR =
  'a package.json that depends on Next.js, Vite, Create React App, Nuxt, SvelteKit, Angular, Remix, React Router or Astro, and an index.html in this folder';

/** The language the files of the client are written in: TypeScript when the app has a `tsconfig.json` and its entry is not plain JavaScript. */
export function webLanguage(io: FsIo, root: string, web: Pick<WebDetection, 'framework' | 'entry'>): 'ts' | 'js' {
  if (web.framework === 'angular') return 'ts';
  if (!isFile(io, io.path.join(root, 'tsconfig.json'))) return 'js';
  return web.entry === null || /\.[cm]?tsx?$/i.test(web.entry) ? 'ts' : 'js';
}

