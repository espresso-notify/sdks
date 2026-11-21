/**
 * The files the wizard creates, recognised by their content with no header line: a file at a path the wizard creates is the
 * wizard's when it holds exactly the template the wizard writes for that path, whatever public key is in it (the key file and
 * the client module), or exactly the bytes of the service worker of the installed package. A file at such a path with other
 * content was edited (`--undo` asks before it deletes it), or is the person's own entry of the framework (not reported). The
 * engine keeps the registry; each platform folder registers the files it creates.
 *
 * Only the wizard's own folders go when they are left empty: `config/` or `configs/` around the key file, the `lib/` the web
 * flow makes at the root when the app has none of its five folders, and the `push/espressonotify/` folder of the worker. Any
 * other folder stays, even empty.
 */
import type { EngineIo } from './io';

export interface CreatedMatch {
  /** The kind of file (`key-file`, `client-module`, `worker`, ...). */
  id: string;
  /** `true` when the content is exactly the template: removed on yes or with `--yes`. */
  proven: boolean;
  /** The folder (from the app folder) that goes too when it is empty afterwards; `null` when the folder is never the wizard's. */
  folder: string | null;
}

/** What a rule may read besides the file: the app (the worker of the installed package lives in its `node_modules`). */
export interface CreatedContext {
  io: Pick<EngineIo, 'fs' | 'path'>;
  root: string;
}

export interface CreatedRule {
  id: string;
  /** The path from the app folder, written with `/`. */
  path: RegExp;
  /** Whether the content is of this kind at all (a worker of another tool at the same path is not); every file at the path when absent. */
  claims?(text: string): boolean;
  /** Whether the content is exactly what the wizard writes. */
  matches(text: string, rel: string, context: CreatedContext | null): boolean;
  /** The folder of the file is one of the wizard's own (for every file of the rule, or for the paths the function accepts). */
  ownFolder?: boolean | ((rel: string) => boolean);
  /** A file at this path is a file a person also keeps (an entry of the framework): only an exact copy is the wizard's. */
  shared?: boolean;
}

const rules: CreatedRule[] = [];

/** Adds the rule of a file a flow creates; the returned function takes it out again. */
export function registerCreated(rule: CreatedRule): () => void {
  if (!rules.some((r) => r.id === rule.id)) rules.push(rule);
  return () => {
    const at = rules.indexOf(rule);
    if (at >= 0) rules.splice(at, 1);
  };
}

const folderOf = (rel: string): string => rel.split('/').slice(0, -1).join('/');

/** What `--undo` knows about the file at `rel` (from the app folder, with `/`): `null` when it is not a file the wizard creates. */
export function createdFile(rel: string, text: string, context: CreatedContext | null = null): CreatedMatch | null {
  for (const rule of rules) {
    if (!rule.path.test(rel)) continue;
    if (rule.claims && !rule.claims(text)) return null;
    const proven = rule.matches(text, rel, context);
    if (!proven && rule.shared) return null;
    const own = typeof rule.ownFolder === 'function' ? rule.ownFolder(rel) : rule.ownFolder === true;
    return { id: rule.id, proven, folder: own ? folderOf(rel) : null };
  }
  return null;
}
