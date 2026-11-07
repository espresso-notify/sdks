import { isWebApp } from '../web/detect';
import { allDependencies, isDir, isFile, listDir, readPackage, readText, type FsIo } from './fsutil';

const ROOT_MARKERS = ['pnpm-workspace.yaml', 'lerna.json', 'nx.json', 'turbo.json'];
const DEFAULT_GLOBS = ['apps/*', 'packages/*'];
const SKIP = new Set(['node_modules', '.git']);

/** True when the folder is the root of a monorepo: `workspaces`, `pnpm-workspace.yaml`, `lerna.json`, `nx.json` or `turbo.json`. */
export function isMonorepoRoot(io: FsIo, dir: string): boolean {
  const pkg = readPackage(io, dir);
  if (pkg && pkg.workspaces !== undefined) return true;
  return ROOT_MARKERS.some((name) => isFile(io, io.path.join(dir, name)));
}

/** The package globs the root declares. */
export function workspaceGlobs(io: FsIo, dir: string): string[] {
  const globs: string[] = [];
  const pkg = readPackage(io, dir);
  const workspaces = pkg?.workspaces;
  if (Array.isArray(workspaces)) globs.push(...workspaces.filter((g): g is string => typeof g === 'string'));
  else if (workspaces && typeof workspaces === 'object' && Array.isArray((workspaces as { packages?: unknown }).packages)) {
    globs.push(...(workspaces as { packages: unknown[] }).packages.filter((g): g is string => typeof g === 'string'));
  }
  const pnpm = readText(io, io.path.join(dir, 'pnpm-workspace.yaml'));
  if (pnpm !== null) {
    let inPackages = false;
    for (const raw of pnpm.split(/\r?\n/)) {
      if (/^packages\s*:/.test(raw)) inPackages = true;
      else if (/^\S/.test(raw)) inPackages = false;
      else if (inPackages) {
        const item = /^\s*-\s*['"]?([^'"#]+?)['"]?\s*(?:#.*)?$/.exec(raw);
        if (item) globs.push(item[1]);
      }
    }
  }
  const lerna = readText(io, io.path.join(dir, 'lerna.json'));
  if (lerna !== null) {
    try {
      const parsed = JSON.parse(lerna) as { packages?: unknown };
      if (Array.isArray(parsed.packages)) globs.push(...parsed.packages.filter((g): g is string => typeof g === 'string'));
    } catch {
      // not JSON: the defaults below apply
    }
  }
  return globs.length > 0 ? globs : DEFAULT_GLOBS;
}

function expand(io: FsIo, root: string, glob: string): string[] {
  const clean = glob.replace(/^\.\//, '').replace(/\/+$/, '');
  const star = clean.search(/\/\*\*?$/);
  if (star < 0) return clean.includes('*') ? [] : [io.path.join(root, ...clean.split('/'))];
  const base = io.path.join(root, ...clean.slice(0, star).split('/'));
  const deep = clean.endsWith('/**');
  const found: string[] = [];
  const walk = (folder: string, depth: number): void => {
    for (const entry of listDir(io, folder)) {
      if (!entry.directory || SKIP.has(entry.name)) continue;
      const full = io.path.join(folder, entry.name);
      found.push(full);
      if (deep && depth < 3) walk(full, depth + 1);
    }
  };
  walk(base, 1);
  return found;
}

/** Which apps the list holds: the apps of one platform when `-i` names it, all of them otherwise. */
export type CandidateFilter = 'mobile' | 'web' | 'all';

export interface Candidate {
  dir: string;
  kind: 'mobile' | 'web';
  /** Path from the monorepo root, with `/`. */
  rel: string;
}

/**
 * The packages of the monorepo that are apps, sorted by path: the ones that depend on `expo` or `react-native`, and the web
 * apps (a framework of the wizard plus the file or folder that makes it build something). A package with both is a mobile app.
 */
export function appCandidates(io: FsIo, root: string, filter: CandidateFilter = 'all'): Candidate[] {
  const globs = workspaceGlobs(io, root);
  const excluded = globs.filter((g) => g.startsWith('!')).flatMap((g) => expand(io, root, g.slice(1)));
  const dirs = new Set<string>();
  for (const glob of globs) if (!glob.startsWith('!')) for (const dir of expand(io, root, glob)) dirs.add(dir);
  const result: Candidate[] = [];
  for (const dir of dirs) {
    if (excluded.includes(dir) || !isDir(io, dir)) continue;
    const pkg = readPackage(io, dir);
    if (!pkg) continue;
    const deps = allDependencies(pkg);
    const rel = io.path.relative(root, dir).split(io.path.sep).join('/');
    if (deps.expo || deps['react-native']) {
      if (filter !== 'web') result.push({ dir, rel, kind: 'mobile' });
    } else if (filter !== 'mobile' && isWebApp(io, dir, pkg)) result.push({ dir, rel, kind: 'web' });
  }
  return result.sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0));
}
