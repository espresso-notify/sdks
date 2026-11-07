/**
 * What the closing of the web flow reads of the app (never writes): the button in the form of the framework, the development
 * port and whether the host of a single-page app may rewrite unknown routes. The wizard reads files only; a fact it cannot
 * establish is left out and the item that depends on it is said in general words.
 */
import { listDir, readPackage, readText, type FsIo } from '../detect/fsutil';
import type { Facts, WebFacts } from '../credentials/closing';
import { findFile } from '../engine/json-insert';
import { buttonSnippet } from './client-module';
import { detectWeb, type WebDetection } from './detect';

/** Files of the hosts that rewrite unknown routes to the page of the app. */
const REWRITE_FILES = ['vercel.json', 'netlify.toml', '_redirects', 'firebase.json', 'static.json', 'staticwebapp.config.json', 'render.yaml', '.htaccess'];
/** Frameworks whose build is one page that the host serves for every route. */
const SINGLE_PAGE = new Set(['vite', 'cra', 'angular', 'vue-cli']);

/** Vue CLI is in maintenance mode (SWF-03.4). */
export const VUE_CLI_NOTE = 'Vue CLI is in maintenance mode; Vue recommends create-vue (Vite) for new projects.';

/** What a framework adds to the closing: a fact about the tool, never a step (the exit code does not change). */
function frameworkNotes(web: Pick<WebDetection, 'framework'>): string[] {
  if (web.framework === 'vue-cli') return [VUE_CLI_NOTE];
  if (web.framework === 'astro') {
    return ['Astro loads the client from one processed script in the shared layout (or in the only page with <html), once per page; a page that does not use that layout does not load it.'];
  }
  return [];
}

/** A bundler drops a module that is only imported when the app says `"sideEffects": false` (SWF-06.3). */
export const SIDE_EFFECTS_NOTE =
  'package.json says "sideEffects": false, so the bundler keeps the Espresso Notify module only in pages that use it. Import enableNotifications where the button is (as shown above), so the module is in the page and a returning visitor is subscribed again.';

export function inspectWeb(io: FsIo, root: string): Facts {
  const pkg = readPackage(io, root);
  const web = detectWeb(io, root, pkg, true);
  const folders = [root, ...(web?.publicDir && web.publicDir !== '.' ? [io.path.join(root, ...web.publicDir.split('/'))] : [])];
  const rewrites = (web ? SINGLE_PAGE.has(web.framework) : false) || folders.some((folder) => findFile(listDir(io, folder), REWRITE_FILES) !== undefined);
  const notes = web ? frameworkNotes(web) : [];
  if (web?.hasBundler && (pkg as { sideEffects?: unknown } | null)?.sideEffects === false) notes.push(SIDE_EFFECTS_NOTE);
  const facts: WebFacts = { button: buttonSnippet(web ?? { framework: 'plain' }), devPort: web?.devPort ?? 5173, rewrites, ...(notes.length > 0 ? { notes } : {}) };
  return { android: null, ios: null, eas: null, web: facts };
}
