/**
 * The file that holds the public key of the project (`config/espresso-notify.ts`). The wizard puts the key in this one file
 * of the app, never in `.env` or `app.json`. The file holds only its template, with no header line: it is the wizard's when its
 * text is that template, whatever key is in it. When the key changes, only the literal of the key changes; a file the wizard
 * did not write (or that was edited) is never touched.
 */
import { findFile, findFolder } from '../engine/json-insert';
import { stripMarkLines } from '../engine/marks';
import { applySplices, byteOffset, type EditResult } from '../engine/splice';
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
  /** The folder of the file does not exist yet. */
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

const KEY_LITERAL = /^(export const ESPRESSO_PUBLIC_KEY = ')(pk_[A-Za-z0-9_.-]+)(';)$/m;
/** `text` with the public key of its literal replaced, so two copies of a template with different keys compare equal. */
export const withoutKey = (text: string): string => text.replace(KEY_LITERAL, '$1KEY$3');
/** The public key in the literal of a key file the wizard writes. */
export const keyOf = (text: string): string | null => KEY_LITERAL.exec(text)?.[2] ?? null;

/** The whole file: the key in one constant, and the reminder that it is public. */
export function configBody(key: string): string {
  return [
    '// The public key of your Espresso Notify project. It is public: it ships inside the app.',
    '// The secret key (sk_...) never goes into an app.',
    `export const ${KEY_NAME} = '${key}';`,
    '',
  ].join('\n');
}

/** The whole file the wizard writes: its template, and nothing that marks it. */
export function configContent(key: string): string {
  return configBody(key);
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
    const text = configContent(input.key);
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
 * holds this key (or, in the probe, any key); when it is the wizard's template with another key (a header of 0.2.0 aside, which
 * the run drops), only the literal of the key changes; anything else is a step by hand (`manualFor` words the reason). Shared
 * by the flows that keep the key in a file; `template` is the text the flow writes for a key.
 */
export function existingKeyFile(
  base: { file: string; rel: string; dirNew: boolean },
  text: string,
  input: Pick<ConfigInput, 'key' | 'probe' | 'givenKey'>,
  manualFor: (reason: string) => EditResult,
  template: (key: string) => string = configBody,
): ConfigPlan {
  const literal = new RegExp(`^(export const ${KEY_NAME} = )(['"])(pk_[A-Za-z0-9_.-]+)\\2(;?)[ \\t]*\\r?$`, 'm').exec(text);
  if (literal && (literal[3] === input.key || input.probe)) {
    const differs = Boolean(input.probe && input.givenKey && literal[3] !== input.givenKey);
    return { ...base, create: false, result: { kind: 'already', why: `${base.rel} already holds the key of this project.` }, ...(differs ? { differs } : {}) };
  }
  const withoutHeader = applySplices(Buffer.from(text, 'utf8'), stripMarkLines(text).splices).toString('utf8');
  if (!literal || withoutKey(withoutHeader) !== withoutKey(template('pk_x'))) {
    return { ...base, create: false, result: manualFor('is not a file the wizard wrote, or it was edited') };
  }
  // The key changes: the literal, nothing else.
  const keyAt = literal.index + literal[1].length + 1;
  return {
    ...base,
    create: false,
    result: { kind: 'edit', splices: [{ start: byteOffset(text, keyAt), end: byteOffset(text, keyAt + literal[3].length), text: input.key, why: 'use the key of this project' }] },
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
