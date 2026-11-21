/**
 * The file of the service worker (SWW-02): the worker comes from the package the app installed (`@espresso-notify/web/sw.js`),
 * never from a copy inside the wizard, and goes to `<public folder>/push/espressonotify/espresso-notify-sw.js`, the place the
 * client registers it from. The copy holds exactly the bytes of the package, with no header. A file the person has is never
 * overwritten: the same bytes are "already done", a copy the wizard of 0.2.0 wrote (its header intact) is renewed, anything
 * else is a step by hand with the path of the worker of the package (nothing proves a copy with other bytes is the wizard's).
 */
import { isDir, isFile, listDir, readText, type FsIo } from '../detect/fsutil';
import { resolveWithin } from '../engine/contain';
import { markHash, MarkError, parseCreatedHeader } from '../engine/marks';
import type { EditResult } from '../engine/splice';
import type { WebDetection } from './detect';

/** The same strings as `sdk-web/src/swDefaults.ts` and the export `./sw.js` of its `package.json` (a test reads both files). */
export const SW_SCOPE = '/push/espressonotify/';
export const SW_FILENAME = 'espresso-notify-sw.js';
export const SW_PATH = `${SW_SCOPE}${SW_FILENAME}`;
export const PACKAGE_NAME = '@espresso-notify/web';
export const PACKAGE_EXPORT = './sw.js';
export const WORKER_STEP_ID = 'web-worker';
/** The most the wizard reads of the worker of the package (the real one is about 15 KB). */
export const MAX_WORKER_BYTES = 512 * 1024;
/** What the worker of the package holds and a file that is not it does not: its push listener and the message it sends to the page. */
export const WORKER_MARKERS = ['self.addEventListener("push"', '"espresso:push"'] as const;
/** The only shape of the target of `exports["./sw.js"]` the wizard follows: a path in the package, with no `..`. */
const EXPORT_TARGET = /^\.\/[A-Za-z0-9._/-]+$/;

export type PackageWorker = { ok: true; bytes: Buffer; file: string; version: string | null } | { ok: false; reason: 'not-installed' | 'no-export' | 'unreadable' };

/**
 * The worker of the installed package, found as Node finds the package (the `node_modules` of the app folder, then of each
 * folder above it) and named by the `exports` of its `package.json`. The file is read only when everything agrees that it is
 * the package's own worker: the package is called `@espresso-notify/web`, the target is a plain path in it, the file is a
 * regular file inside the package (no link on the way, wherever it points), it is no larger than 512 KiB and it holds the
 * markers of the worker. Anything else is `unreadable`, and nothing of the file is read into the report.
 */
export function readPackageWorker(io: FsIo, root: string): PackageWorker {
  let dir = io.path.resolve(root);
  for (;;) {
    const folder = io.path.join(dir, 'node_modules', ...PACKAGE_NAME.split('/'));
    const text = readText(io, io.path.join(folder, 'package.json'));
    if (text !== null) {
      let manifest: { name?: unknown; version?: unknown; exports?: Record<string, unknown> };
      try {
        manifest = JSON.parse(text) as typeof manifest;
      } catch {
        return { ok: false, reason: 'unreadable' };
      }
      if (manifest.name !== PACKAGE_NAME) return { ok: false, reason: 'unreadable' };
      const target = manifest.exports?.[PACKAGE_EXPORT];
      if (typeof target !== 'string') return { ok: false, reason: 'no-export' };
      if (!EXPORT_TARGET.test(target) || target.includes('..')) return { ok: false, reason: 'unreadable' };
      const file = io.path.join(folder, ...target.replace(/^\.\//, '').split('/'));
      const inside = resolveWithin(io, folder, file);
      if (!inside.ok) return { ok: false, reason: 'unreadable' };
      try {
        const stat = io.fs.lstatSync(inside.real);
        if (!stat.isFile() || stat.size > MAX_WORKER_BYTES) return { ok: false, reason: 'unreadable' };
        const bytes = io.fs.readFileSync(inside.real);
        const content = bytes.toString('utf8');
        if (bytes.length > MAX_WORKER_BYTES || !WORKER_MARKERS.every((marker) => content.includes(marker))) return { ok: false, reason: 'unreadable' };
        return { ok: true, bytes, file, version: typeof manifest.version === 'string' ? manifest.version : null };
      } catch {
        return { ok: false, reason: 'unreadable' };
      }
    }
    const parent = io.path.dirname(dir);
    if (parent === dir) return { ok: false, reason: 'not-installed' };
    dir = parent;
  }
}

/** Service workers of other tools that live in the public folder; they are left as they are and work beside this one. */
const OTHER_WORKERS = /^(?:sw|service-worker|firebase-messaging-sw|OneSignalSDKWorker|OneSignalSDK\.sw|ngsw-worker|workbox-[\w-]+|sw-[\w-]+)\.js$/i;

export interface WorkerPlan {
  /** Absolute path of the worker file; `null` when the public folder is not known. */
  file: string | null;
  /** The path from the app folder, written with `/`. */
  rel: string;
  action: 'create' | 'update' | 'already' | 'manual';
  result: EditResult;
  /** The file does not exist yet (the plan is against an empty file). */
  create: boolean;
  /** The folder of the worker does not exist yet. */
  dirNew: boolean;
  /** What the report shows in place of the diff: the path, the size in bytes and the first three lines. Never the whole worker. */
  summary?: string;
  /** Lines for the closing that ask the person to check something (they do not change the exit code). */
  checks: string[];
  /** Plain information for the report. */
  notes: string[];
}

const slashed = (io: FsIo, root: string, file: string): string => io.path.relative(root, file).split(io.path.sep).join('/');

/** `/docs` or `/docs/` as `/docs/`. */
const prefixOf = (base: string): string => `/${base.replace(/^\/+|\/+$/g, '')}/`;

/** The path, the size and the first three lines of the file as it will be written; never the whole file. */
export function workerSummary(rel: string, text: string, verb: 'Create' | 'Replace', oldBytes?: number): string {
  const bytes = Buffer.byteLength(text, 'utf8');
  const lines = text.split(/\r?\n/);
  const head = lines.slice(0, 3).map((line) => `  ${line.length > 120 ? `${line.slice(0, 117)}...` : line}`);
  const size = oldBytes === undefined ? `${bytes} bytes` : `${oldBytes} bytes -> ${bytes} bytes`;
  return [`${verb} ${rel} (${size}); the first lines:`, ...head, `  ... (${Math.max(0, lines.length - 3)} more lines, the worker of the package)`].join('\n');
}

const manualWorker = (rel: string, file: string, packageFile: string | null, why: string): EditResult => ({
  kind: 'manual',
  why: `${rel} ${why}, so the wizard did not change it; if it is an older copy of the Espresso Notify worker, replace it with this file: ${packageFile ?? `${PACKAGE_NAME}/sw.js`}`,
  snippet: `copy ${packageFile ?? `${PACKAGE_NAME}/sw.js`} to ${rel}`,
  file,
});

/**
 * What to do with the worker file. `packageWorker` is the content of `@espresso-notify/web/sw.js` read from the installed package.
 * The folder is `<public folder>/push/espressonotify/`; `web.publicManual` (a public folder the wizard could not read) gives a
 * step by hand with the exact path.
 */
export function planWorker(io: FsIo, root: string, web: Pick<WebDetection, 'publicDir' | 'publicManual' | 'base'>, packageWorker: Buffer, packageFile: string | null = null): WorkerPlan {
  const notes: string[] = [];
  const checks: string[] = [];
  const base = { checks, notes, dirNew: false };
  if (web.publicDir === null) {
    const path = web.publicManual?.path ?? `public${SW_PATH}`;
    return {
      ...base,
      file: null,
      rel: path,
      action: 'manual',
      create: false,
      result: {
        kind: 'manual',
        why: `The service worker was not placed: ${web.publicManual?.why ?? 'the wizard could not tell which folder the server serves at the root'}. Copy ${packageFile ?? `${PACKAGE_NAME}/sw.js`} to ${path}.`,
        snippet: `copy ${packageFile ?? `${PACKAGE_NAME}/sw.js`} to ${path}`,
        file: path,
      },
    };
  }

  const publicFolder = web.publicDir === '.' ? root : io.path.join(root, ...web.publicDir.split('/'));
  const scopeFolder = io.path.join(publicFolder, ...SW_SCOPE.split('/').filter(Boolean));
  const file = io.path.join(scopeFolder, SW_FILENAME);
  const rel = slashed(io, root, file);
  const packageText = packageWorker.toString('utf8');

  for (const entry of listDir(io, publicFolder)) {
    if (!entry.directory && OTHER_WORKERS.test(entry.name)) {
      checks.push(`${slashed(io, root, io.path.join(publicFolder, entry.name))} is another service worker; the wizard left it as it is. It works beside Espresso Notify because the scope of Espresso Notify is the folder ${SW_SCOPE}.`);
    }
  }
  if (web.base) {
    const prefix = prefixOf(web.base);
    checks.push(
      `The app is served under ${prefix}, so the worker answers at ${prefix}${SW_PATH.slice(1)}. The wizard did not move it; pass \`swPath: '${prefix}${SW_PATH.slice(1)}', swScope: '${prefix}${SW_SCOPE.slice(1)}'\` to \`new WebPushClient(...)\`.`,
    );
  }

  const dirNew = !isDir(io, scopeFolder);

  if (!isFile(io, file)) {
    const text = packageText;
    return {
      ...base,
      dirNew,
      file,
      rel,
      action: 'create',
      create: true,
      result: { kind: 'edit', splices: [{ start: 0, end: 0, text, why: 'copy the service worker of the package' }] },
      summary: workerSummary(rel, text, 'Create'),
    };
  }

  let current: Buffer;
  try {
    current = io.fs.readFileSync(file);
  } catch {
    return { ...base, dirNew: false, file, rel, action: 'manual', create: false, result: manualWorker(rel, file, packageFile, 'could not be read') };
  }
  const text = current.toString('utf8');
  let header = null;
  try {
    header = parseCreatedHeader(text);
  } catch (error) {
    if (!(error instanceof MarkError)) throw error;
    return { ...base, dirNew: false, file, rel, action: 'manual', create: false, result: manualWorker(rel, file, packageFile, 'has a header the wizard cannot read') };
  }
  if (header === null) {
    if (text === packageText) return { ...base, dirNew: false, file, rel, action: 'already', create: false, result: { kind: 'already', why: `${rel} is the worker of the package.` } };
    return { ...base, dirNew: false, file, rel, action: 'manual', create: false, result: manualWorker(rel, file, packageFile, 'exists and is not the worker of the package') };
  }
  const body = text.slice(header.end);
  // A copy of the wizard of 0.2.0: the run drops the header line when the bytes are the package's.
  if (body === packageText) return { ...base, dirNew: header.dir === 'new', file, rel, action: 'already', create: false, result: { kind: 'already', why: `${rel} is the worker of the package.` } };
  if (!header.intact || markHash(body) !== header.sha) {
    return { ...base, dirNew: header.dir === 'new', file, rel, action: 'manual', create: false, result: manualWorker(rel, file, packageFile, 'was edited after the wizard wrote it') };
  }
  // A copy the wizard of 0.2.0 wrote and nobody edited, and the package has a newer worker: renew it, with no header.
  return {
    ...base,
    dirNew: header.dir === 'new',
    file,
    rel,
    action: 'update',
    create: false,
    result: { kind: 'edit', splices: [{ start: 0, end: current.length, text: packageText, why: 'renew the service worker from the package' }] },
    summary: workerSummary(rel, packageText, 'Replace', current.length),
  };
}
