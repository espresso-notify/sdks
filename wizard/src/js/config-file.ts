/**
 * The file that holds the public key of the project (`config/espresso-notify.ts`). The wizard puts the key in this one file
 * of the app, never in `.env` or `app.json`. The file is created with the header that says the wizard made it; when the key
 * changes, only the literal of the key and the `sha` of the header change; a file the wizard did not write is never touched.
 */
import { findFile, findFolder } from '../engine/json-insert';
import { createdHeader, markHash, parseCreatedHeader, MarkError } from '../engine/marks';
import { byteOffset, type EditResult } from '../engine/splice';
import { listDir, type FsIo } from '../detect/fsutil';
import { KEY_NAME } from './root-component';

export const CONFIG_FILE_BASE = 'espresso-notify';
const FOLDER_NAMES = ['config', 'configs'];

export interface ConfigPlan {
  /** Absolute path of the file. */
  file: string;
  /** Path of the file from the app folder, written with `/`. */
  rel: string;
  /** The file does not exist yet: the plan is against an empty file and the folder is created. */
  create: boolean;
  /** The folder of the file does not exist yet (the header says `dir:new`). */
  dirNew: boolean;
  result: EditResult;
  /** Only in the probe, and only when a key was given by `--key` or the variable: the file holds another public key. */
  differs?: boolean;
}

/** The line after the closing when the file holds a public key other than the one the person gave (the file is not changed: nothing else is missing). */
export const differentKeyNote = (rel: string): string => `Check ${rel}: it holds a public key other than the one you gave with --key or ESPRESSO_PUBLIC_KEY. The wizard did not change it.`;

export interface ConfigInput {
  /** The root component, when one was found; the folder under its root is preferred. */
  rootComponent: string | null;
  key: string;
  /** The wizard only asks "is anything missing?": a file that holds any public key counts as done. */
  probe?: boolean;
  /** The key the person gave by `--key` or the variable, for the probe to tell when the file holds another one. */
  givenKey?: string;
}

/** The text after the header: the key in one constant, and the reminder that it is public. */
export function configBody(key: string): string {
  return [
    '// The public key of your Espresso Notify project. It is public: it ships inside the app.',
    '// The secret key (sk_...) never goes into an app.',
    `export const ${KEY_NAME} = '${key}';`,
    '',
  ].join('\n');
}

/** The whole file the wizard writes. */
export function configContent(key: string, dirNew: boolean): string {
  const body = configBody(key);
  return `${createdHeader('//', body, dirNew)}\n${body}`;
}

const rel = (io: FsIo, root: string, file: string): string => io.path.relative(root, file).split(io.path.sep).join('/');

/** The existing folder to reuse, preferring the one under the root of the root component. */
function existingFolder(io: FsIo, root: string, underSrc: boolean): string | null {
  const src = findFolder(listDir(io, root), 'src');
  const zones = underSrc && src ? [io.path.join(root, src), root] : src ? [root, io.path.join(root, src)] : [root];
  for (const zone of zones) {
    const entries = listDir(io, zone);
    for (const name of FOLDER_NAMES) {
      const hit = findFolder(entries, name);
      if (hit) return io.path.join(zone, hit);
    }
  }
  return null;
}

/** Where the file goes and what the plan is for the key. */
export function planConfigFile(io: FsIo, root: string, input: ConfigInput): ConfigPlan {
  const src = findFolder(listDir(io, root), 'src');
  const underSrc = Boolean(src && input.rootComponent && input.rootComponent.toLowerCase().startsWith(`${src.toLowerCase()}/`));
  const existing = existingFolder(io, root, underSrc);
  const folder = existing ?? io.path.join(underSrc && src ? io.path.join(root, src) : root, 'config');
  const dirNew = existing === null;
  const typed = Boolean(findFile(listDir(io, root), ['tsconfig.json']));
  const present = dirNew ? undefined : findFile(listDir(io, folder), [`${CONFIG_FILE_BASE}.ts`, `${CONFIG_FILE_BASE}.js`]);
  const name = present ?? `${CONFIG_FILE_BASE}.${typed ? 'ts' : 'js'}`;
  const file = io.path.join(folder, name);
  const base = { file, rel: rel(io, root, file), dirNew };

  if (!present) {
    const text = configContent(input.key, dirNew);
    return { ...base, create: true, result: { kind: 'edit', splices: [{ start: 0, end: 0, text, why: 'create the file that holds the public key' }] } };
  }

  let text: string;
  try {
    text = io.fs.readFileSync(file).toString('utf8');
  } catch {
    return { ...base, create: false, result: manual(base.rel, file, input.key, 'could not be read') };
  }
  return existingKeyFile(base, text, input, (reason) => manual(base.rel, file, input.key, reason));
}

/**
 * What to do with a file that already exists and holds `export const ESPRESSO_PUBLIC_KEY = '...'`: it is "already done" when it
 * holds this key (or, in the probe, any key); when the wizard wrote it and nobody edited it, only the literal and the `sha` of the
 * header change; anything else is a step by hand (`manualFor` words the reason). Shared by the flows that keep the key in a file.
 */
export function existingKeyFile(
  base: { file: string; rel: string; dirNew: boolean },
  text: string,
  input: Pick<ConfigInput, 'key' | 'probe' | 'givenKey'>,
  manualFor: (reason: string) => EditResult,
): ConfigPlan {
  const literal = new RegExp(`^(export const ${KEY_NAME} = )(['"])(pk_[A-Za-z0-9_.-]+)\\2(;?)[ \\t]*\\r?$`, 'm').exec(text);
  if (literal && (literal[3] === input.key || input.probe)) {
    const differs = Boolean(input.probe && input.givenKey && literal[3] !== input.givenKey);
    return { ...base, create: false, result: { kind: 'already', why: `${base.rel} already holds the key of this project.` }, ...(differs ? { differs } : {}) };
  }
  let header = null;
  try {
    header = parseCreatedHeader(text);
  } catch (error) {
    if (!(error instanceof MarkError)) throw error;
  }
  if (!literal || !header || !header.intact || literal.index < header.end) {
    return { ...base, create: false, result: manualFor('is not a file the wizard wrote, or it was edited') };
  }
  // The key changes: the literal and the sha of the header, nothing else.
  const keyAt = literal.index + literal[1].length + 1;
  const afterBody = text.slice(header.end);
  const oldKeyAt = keyAt - header.end;
  const newBody = afterBody.slice(0, oldKeyAt) + input.key + afterBody.slice(oldKeyAt + literal[3].length);
  const shaAt = text.indexOf(`sha:${header.sha}`, header.start) + 4;
  return {
    ...base,
    create: false,
    result: {
      kind: 'edit',
      splices: [
        { start: byteOffset(text, shaAt), end: byteOffset(text, shaAt + 12), text: markHash(newBody), why: 'update the hash of the header' },
        { start: byteOffset(text, keyAt), end: byteOffset(text, keyAt + literal[3].length), text: input.key, why: 'use the key of this project' },
      ],
    },
  };
}

function manual(relative: string, file: string, key: string, reason: string): EditResult {
  return {
    kind: 'manual',
    why: `${relative} ${reason}, so the wizard did not change it. Make it hold the public key of the project, for example:`,
    snippet: configBody(key).trimEnd(),
    file,
  };
}
