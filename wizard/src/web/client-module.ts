/**
 * The files the web flow creates (SWW-03): the client module (`espresso-notify.ts`, with the public key inline, the `push`
 * client, `enableNotifications()` and the resume of a visitor who already said yes), the client component of the Next.js App
 * Router and the plugin of Nuxt. Every file starts with the header of a file the wizard created, so `--undo` and a later run
 * know it is theirs; a file the person has is never rewritten: without the header it is a step by hand, and with the header
 * and a key other than the one given it is only reported. The key is public and goes into the module, never into `.env`.
 */
import { isDir, isFile, listDir, type FsIo } from '../detect/fsutil';
import { findFile, findFolder } from '../engine/json-insert';
import { createdHeader, markHash, MarkError, parseCreatedHeader } from '../engine/marks';
import type { EditResult } from '../engine/splice';
import { CONFIG_FILE_BASE, existingKeyFile, type ConfigPlan } from '../js/config-file';
import { KEY_NAME } from '../js/root-component';
import type { WebDetection, WebUi } from './detect';
import { readBounded, resolveInside } from './safe-path';

export const CLIENT_BASE = CONFIG_FILE_BASE;
export const COMPONENT_NAME = 'EspressoNotify';
export const PACKAGE = '@espresso-notify/web';
/** The folders the client module may live in, in the order the wizard prefers them (SWW-03 rule of the folder). */
export const CLIENT_FOLDERS = ['src/lib', 'lib', 'src/utils', 'utils', 'src'] as const;

export type Language = 'ts' | 'js';

/** The module after the header: the key, the client, the function a button calls and the resume of a visitor who said yes. */
export function clientBody(key: string, language: Language): string {
  const ts = language === 'ts';
  return [
    '// Espresso Notify for the browser. The key below is public: it ships inside the page.',
    '// The secret key (sk_...) never goes into a page.',
    `import { WebPushClient${ts ? ', type SubscribeResult' : ''} } from '${PACKAGE}';`,
    '',
    `export const ${KEY_NAME} = '${key}';`,
    '',
    `export const push = new WebPushClient({ projectId: ${KEY_NAME} });`,
    '',
    '// Call it from a click ("Enable notifications"): a browser asks for the permission only after a tap or a click.',
    `export async function enableNotifications()${ts ? ': Promise<SubscribeResult>' : ''} {`,
    '  try {',
    '    return await push.trySubscribe();',
    '  } catch (error) {',
    "    return { ok: false, reason: 'server_error', message: error instanceof Error ? error.message : String(error) };",
    '  }',
    '}',
    '',
    '// A visitor who already allowed notifications is subscribed again on the next visit, with no prompt.',
    "if (typeof window !== 'undefined' && push.getPermissionState() === 'granted') void push.trySubscribe();",
    '',
  ].join('\n');
}

/** The whole module the wizard writes. */
export function clientContent(key: string, language: Language, dirNew: boolean): string {
  const body = clientBody(key, language);
  return `${createdHeader('//', body, dirNew)}\n${body}`;
}

/** The client component of the Next.js App Router: it draws nothing and makes sure the module runs in the browser. */
export function componentBody(): string {
  return ["'use client';", '', `import './${CLIENT_BASE}';`, '', `export function ${COMPONENT_NAME}() {`, '  return null;', '}', ''].join('\n');
}

/** The plugin of Nuxt; the suffix `.client` makes Nuxt run it in the browser only. */
export function pluginBody(importPath: string): string {
  return [`import '${importPath}';`, '', 'export default defineNuxtPlugin(() => {});', ''].join('\n');
}

/**
 * The button the closing shows, in the form of the framework: JSX for React, Preact, Solid, Next.js, Remix and React Router
 * (`onClick`), Vue and Nuxt (`@click`), Svelte (`onclick`; SvelteKit keeps `on:click`), Angular (`(click)`) and, for Astro, a
 * button plus the `<script>` that listens to it. A Vite app is told by its interface library.
 */
export function buttonSnippet(web: Pick<WebDetection, 'framework'> & { ui?: WebUi | null }): string {
  const call = 'enableNotifications()';
  const jsx = `<button onClick={() => ${call}}>Enable notifications</button>`;
  const vue = `<button @click="${call}">Enable notifications</button>`;
  switch (web.framework) {
    case 'sveltekit':
      return `<button on:click={() => ${call}}>Enable notifications</button>`;
    case 'angular':
      return `<button (click)="enable()">Enable notifications</button>  // in the component: enable() { void enableNotifications(); }`;
    case 'nuxt':
    case 'vue-cli':
      return vue;
    case 'astro':
      return `<button id="enable-notifications">Enable notifications</button> and, in a <script> of the same page: document.getElementById('enable-notifications')?.addEventListener('click', () => ${call});`;
    case 'vite':
      if (web.ui === 'vue') return vue;
      if (web.ui === 'svelte') return `<button onclick={() => ${call}}>Enable notifications</button>`;
      return jsx;
    case 'next':
    case 'cra':
    case 'solidstart':
    case 'remix':
    case 'react-router':
      return jsx;
    default:
      return `button.addEventListener('click', () => ${call});`;
  }
}

/** The extension of a file that holds markup: `.tsx` for a TypeScript app. */
export const componentExt = (language: Language): string => (language === 'ts' ? 'tsx' : 'jsx');

const slashed = (io: FsIo, root: string, file: string): string => io.path.relative(root, file).split(io.path.sep).join('/');

/**
 * The folder of the client module: the first of `src/lib`, `lib`, `src/utils`, `utils` and `src` that exists; the app that
 * has none gets `lib` created (an app with `src` always has one of the five).
 */
export function clientFolder(io: FsIo, root: string): { folder: string; dirNew: boolean } {
  for (const candidate of CLIENT_FOLDERS) {
    let dir = root;
    let ok = true;
    for (const part of candidate.split('/')) {
      const name = findFolder(listDir(io, dir), part);
      if (!name) {
        ok = false;
        break;
      }
      dir = io.path.join(dir, name);
    }
    if (ok) return { folder: dir, dirNew: false };
  }
  return { folder: io.path.join(root, 'lib'), dirNew: true };
}

export interface ClientInput {
  language: Language;
  key: string;
  /** The wizard only asks "is anything missing?": a module that holds any public key counts as done. */
  probe?: boolean;
  /** The key given by `--key` or the variable, for the probe to tell when the module holds another one. */
  givenKey?: string;
}

export interface ClientPlan extends ConfigPlan {
  /** The module as it will be: the importers use its path without the extension. */
  moduleFile: string;
}

const manualClient = (rel: string, file: string, key: string, language: Language, reason: string): EditResult => ({
  kind: 'manual',
  why: `${rel} ${reason}, so the wizard did not change it. Make a module that holds the public key and the client, for example:`,
  snippet: clientBody(key, language).trimEnd(),
  file,
});

/** Where the client module goes and what the plan is for it. */
export function planClientFile(io: FsIo, root: string, input: ClientInput): ClientPlan {
  const { folder, dirNew } = clientFolder(io, root);
  const present = dirNew ? undefined : findFile(listDir(io, folder), [`${CLIENT_BASE}.ts`, `${CLIENT_BASE}.js`]);
  const name = present ?? `${CLIENT_BASE}.${input.language}`;
  const file = io.path.join(folder, name);
  const base = { file, rel: slashed(io, root, file), dirNew, moduleFile: file };
  const language: Language = present ? (present.endsWith('.ts') ? 'ts' : 'js') : input.language;
  if (!present) {
    const text = clientContent(input.key, input.language, dirNew);
    return { ...base, create: true, result: { kind: 'edit', splices: [{ start: 0, end: 0, text, why: 'create the module that holds the public key and the client' }] } };
  }
  // Read under the cap, as strict UTF-8 text (SWF-10.4): a module that is too big, binary or not UTF-8 is a step by hand.
  const text = readInsideRoot(io, root, file);
  if (typeof text !== 'string') return { ...base, create: false, result: manualClient(base.rel, file, input.key, language, 'could not be read') };
  const plan = existingKeyFile(base, text, input, (reason) => manualClient(base.rel, file, input.key, language, reason));
  return { ...plan, moduleFile: file };
}

/** `file` read under the cap only when it stays inside `root` (no link to the outside, SWF-10.3); why not otherwise. */
function readInsideRoot(io: FsIo, root: string, file: string) {
  const inside = resolveInside(io, root, root, io.path.relative(root, file));
  return typeof inside === 'string' ? readBounded(io, inside) : inside;
}

export interface CreatedPlan {
  file: string;
  rel: string;
  create: boolean;
  dirNew: boolean;
  result: EditResult;
}

/** A file whose whole text the wizard owns: created with the header, "already" when it is as written, a step by hand when it is not the wizard's. */
function planOwnedFile(io: FsIo, root: string, file: string, body: string, why: string): CreatedPlan {
  const rel = slashed(io, root, file);
  const folder = io.path.dirname(file);
  const dirNew = !isDir(io, folder);
  if (!isFile(io, file)) {
    const text = `${createdHeader('//', body, dirNew)}\n${body}`;
    return { file, rel, create: true, dirNew, result: { kind: 'edit', splices: [{ start: 0, end: 0, text, why }] } };
  }
  const manual = (reason: string): CreatedPlan => ({
    file,
    rel,
    create: false,
    dirNew: false,
    result: { kind: 'manual', why: `${rel} ${reason}, so the wizard did not change it. It should hold:`, snippet: body.trimEnd(), file },
  });
  const text = readInsideRoot(io, root, file);
  if (typeof text !== 'string') return manual('could not be read');
  let header = null;
  try {
    header = parseCreatedHeader(text);
  } catch (error) {
    if (!(error instanceof MarkError)) throw error;
    return manual('has a header the wizard cannot read');
  }
  const already: CreatedPlan = { file, rel, create: false, dirNew: header?.dir === 'new', result: { kind: 'already', why: `${rel} is already as the wizard writes it.` } };
  if (header === null) return text === body ? already : manual('exists and is not a file the wizard wrote');
  const content = text.slice(header.end);
  if (header.intact && markHash(content) === markHash(body)) return already;
  return manual('was edited after the wizard wrote it, or the wizard writes something else now');
}

/** `EspressoNotify.tsx|jsx` of the Next.js App Router, in the folder of the client module. */
export function planNextComponent(io: FsIo, root: string, folder: string, language: Language): CreatedPlan {
  const present = findFile(listDir(io, folder), [`${COMPONENT_NAME}.tsx`, `${COMPONENT_NAME}.jsx`]);
  return planOwnedFile(io, root, io.path.join(folder, present ?? `${COMPONENT_NAME}.${componentExt(language)}`), componentBody(), 'create the client component that loads the module');
}

/** `plugins/espresso-notify.client.ts` of Nuxt (under `app/` when the app keeps its sources there). */
export function planNuxtPlugin(io: FsIo, root: string, clientFile: string, language: Language): CreatedPlan {
  const appFolder = findFolder(listDir(io, root), 'app');
  const parent = appFolder ? io.path.join(root, appFolder) : root;
  const plugins = findFolder(listDir(io, parent), 'plugins') ?? 'plugins';
  const file = io.path.join(parent, plugins, `${CLIENT_BASE}.client.${language}`);
  const importPath = importPathFrom(io, file, clientFile);
  return planOwnedFile(io, root, file, pluginBody(importPath), 'create the plugin that loads the module in the browser');
}

/** `../lib/espresso-notify` for the module `target` seen from the file `from`: relative, no extension, always written with `/` (also on Windows). */
export function importPathFrom(io: FsIo, from: string, target: string): string {
  const relative = io.path.relative(io.path.dirname(from), target.replace(/\.(?:[cm]?[jt]sx?)$/, '')).split(io.path.sep).join('/');
  return relative.startsWith('.') ? relative : `./${relative}`;
}
