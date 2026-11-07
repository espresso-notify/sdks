/**
 * What `angular.json` says about the applications of a workspace: which one the wizard edits, the file the browser starts
 * from, whether the project renders on the server, the folder served at the root, the base href and the port. Reads only,
 * as text; the file is never run. `main.server.ts` and `server.ts` are never an entry: they run on the server.
 */
import { isFile, type FsIo } from '../detect/fsutil';
import { readInside } from './safe-path';

export interface AngularWorkspace {
  /** The file the browser starts from, from the app folder written with `/`; `null` for no single application or no file. */
  entry: string | null;
  /** The names of the projects of `projectType: "application"` (a library is not one). */
  projects: string[];
  /** The application renders on the server (`ssr` or `server` in its build options, or a `server` target). */
  ssr: boolean;
  /** The folder of `assets` that is copied to the root of the site, or `null`. */
  publicDir: string | null;
  /** The folder of `assets` that is served under another path (`src/assets` of Angular 17), when no folder reaches the root. */
  assetsFolder: string | null;
  base: string | null;
  port: number | null;
}

type Options = Record<string, unknown>;
interface Project {
  projectType?: unknown;
  root?: unknown;
  sourceRoot?: unknown;
  architect?: Record<string, { options?: Options }>;
  targets?: Record<string, { options?: Options }>;
}

const EMPTY: AngularWorkspace = { entry: null, projects: [], ssr: false, publicDir: null, assetsFolder: null, base: null, port: null };

const clean = (path: string): string => path.replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '');

/** True for a path the wizard accepts from a configuration: relative, with no `..` and no drive. */
const isInside = (path: string): boolean => path !== '' && !path.startsWith('/') && !/^[A-Za-z]:/.test(path) && !clean(path).split('/').includes('..');

const isServerFile = (path: string): boolean => /(^|\/)(main\.server|server)\.[cm]?[jt]s$/.test(path);

function rootedAt(project: Project): { assets: unknown[]; options: Options; serve: Options; hasServerTarget: boolean } {
  const targets = project.architect ?? project.targets ?? {};
  const options = targets.build?.options ?? {};
  return {
    assets: Array.isArray(options.assets) ? options.assets : [],
    options,
    serve: targets.serve?.options ?? {},
    hasServerTarget: targets.server !== undefined || targets['serve-ssr'] !== undefined,
  };
}

/** The workspace of `angular.json` in `root`; every field empty when the file is missing or is not JSON. */
export function angularWorkspace(io: FsIo, root: string): AngularWorkspace {
  const text = readInside(io, root, 'angular.json');
  if (typeof text !== 'string') return { ...EMPTY, projects: [] };
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ...EMPTY, projects: [] };
  }
  const all = (json as { projects?: Record<string, Project> } | null)?.projects;
  if (all === null || typeof all !== 'object') return { ...EMPTY, projects: [] };
  const apps = Object.entries(all).filter(([, project]) => project !== null && typeof project === 'object' && (project.projectType === undefined || project.projectType === 'application'));
  const result: AngularWorkspace = { ...EMPTY, projects: apps.map(([name]) => name) };
  const first = apps[0]?.[1];
  if (!first) return result;

  const { assets, options, serve, hasServerTarget } = rootedAt(first);
  result.ssr = options.ssr === true || (options.ssr !== null && typeof options.ssr === 'object') || typeof options.server === 'string' || hasServerTarget;
  for (const asset of assets) {
    if (asset && typeof asset === 'object') {
      const { input, output } = asset as { input?: unknown; output?: unknown };
      if (typeof input === 'string' && (output === undefined || output === '' || output === '/')) {
        result.publicDir = clean(input);
        break;
      }
    } else if (typeof asset === 'string' && !/\.[A-Za-z0-9]+$/.test(asset)) {
      result.assetsFolder = result.assetsFolder ?? clean(asset);
    }
  }
  if (result.publicDir !== null) result.assetsFolder = null;
  if (typeof options.baseHref === 'string' && options.baseHref !== '' && options.baseHref !== '/') result.base = options.baseHref;
  if (typeof serve.port === 'number') result.port = serve.port;

  // The entry is the one of the single application; with several, the person chooses (a manual step with the list).
  if (apps.length === 1) {
    const named = typeof options.browser === 'string' ? options.browser : typeof options.main === 'string' ? options.main : null;
    let candidate: string | null = null;
    if (named !== null) candidate = isInside(named) && !isServerFile(named) ? clean(named) : null;
    else {
      const base = typeof first.sourceRoot === 'string' && isInside(first.sourceRoot) ? clean(first.sourceRoot) : typeof first.root === 'string' && isInside(first.root) ? `${clean(first.root)}/src` : 'src';
      candidate = `${base}/main.ts`;
    }
    if (candidate !== null && isFile(io, io.path.join(root, ...candidate.split('/')))) result.entry = candidate;
  }
  return result;
}

/** The entry, the list of applications and the SSR sign of the workspace in `root` (SWF-04). */
export function angularEntry(io: FsIo, root: string): { entry: string | null; projects: string[]; ssr: boolean } {
  const { entry, projects, ssr } = angularWorkspace(io, root);
  return { entry, projects, ssr };
}
