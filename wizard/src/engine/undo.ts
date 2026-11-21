/**
 * `--undo`: puts back what the wizard inserted, found from the code itself (this version writes no marker comment). It scans
 * the app folder with the recognisers each flow registers: the snippets only the wizard writes (they name `@espresso-notify/*`,
 * `usePushNotifications`, `ESPRESSO_PUBLIC_KEY`, or are its guarded forms) are shown as a diff and removed after the yes, or
 * with `--yes`; the lines a person also writes by hand are shown and asked apart with default no (with `--yes` they stay and
 * are listed); the files it created are deleted when they hold exactly its template; its plugin element comes out of the JSON
 * config. What looks like the wizard's code in another form is listed as a line to remove by hand. The blocks and headers of
 * 0.2.0 (and 0.1.0) are still read and removed as those versions did. Every result is checked before it is written.
 */
import { parse } from '@babel/parser';
import type { EngineIo } from './io';
import { findFile, PLUGIN, removePluginFromJsonText } from './json-insert';
import { createdFile } from './created';
import { findBlocks, MarkError, MAX_SCAN_FILE_BYTES, MAX_SCAN_FILES, SCAN_EXTENSIONS, SCAN_SKIP_FOLDERS, scanMarks, type Block, type MarkedFile, type Problem } from './marks';
import { recognise, removal, tracesIn } from './owned';
import { LEGACY_COPIES_FOLDER } from './legacy-marks';
import { removeBlocks } from './markers';
import { safeTerminal, shellPath } from './shell-path';
import { applySplices, byteOffset, diffFromSplices, SpliceError, type Splice } from './splice';
import { writeFileAtomic, WriteError } from './writer';

export type PackageManager = 'npm' | 'yarn' | 'pnpm' | 'bun';

export interface UndoIo extends EngineIo {
  cwd: string;
  /** A person can answer a question. */
  isTTY: boolean;
  out(text: string): void;
  err(text: string): void;
  /** Asks a yes or no question; only called when a person can answer. `all` means yes to every question of this kind. */
  confirm(question: string, options: { defaultYes: boolean; allowAll?: boolean }): Promise<'yes' | 'no' | 'all'>;
}

export interface UndoArgs {
  yes: boolean;
  dryRun: boolean;
  /** The folder of the app, when it is not the current one. */
  app?: string;
  /** Which package manager prints the uninstall command, when the lock files do not say. */
  pm?: PackageManager;
}

/** What `--undo` finds to do in one file. A flow that marks files in its own way (the Xcode project) registers a handler that returns these. */
export interface UndoFile {
  file: string;
  /** Path from the app folder, for the report. */
  rel: string;
  /** Removals proven to be the wizard's own. */
  auto: Splice[];
  /** Removals that are done only after a yes: the person edited the lines, or nothing proves they are the wizard's. */
  asks: { splices: Splice[]; why: string; snippet?: string; tags?: string[] }[];
  /** What cannot be done: marks that are not well formed, a file that could not be read. */
  manual: { why: string; snippet?: string }[];
  /** A file the wizard created; `proven` is true when its hash still matches. */
  remove?: { proven: boolean; folder: boolean };
  /** How the result is checked to still be a file of its kind. */
  check: 'js' | 'xml' | 'json' | 'none';
  /** Tags of the blocks removed, to scan again afterwards. */
  tags?: string[];
}

export interface UndoHandler {
  name: string;
  collect(io: UndoIo, root: string): Promise<UndoFile[]>;
  /**
   * Runs once after the files were handled and before the report, never in a dry run: the folders a flow made around a file
   * (`rels` are the files that were deleted and `folders` the folders that were removed, from the app folder) and that are now
   * empty. Returns the folders it removed, from the app folder.
   */
  cleanup?(io: UndoIo, root: string, done: { deleted: readonly string[]; folders: readonly string[] }): Promise<string[]>;
}

const handlers: UndoHandler[] = [];

/** Adds a handler for the marks a flow writes in its own way; the returned function takes it out again. */
export function registerUndoHandler(handler: UndoHandler): () => void {
  handlers.push(handler);
  return () => {
    const at = handlers.indexOf(handler);
    if (at >= 0) handlers.splice(at, 1);
  };
}

/** The packages the wizard installs; `--undo` prints the command that removes the ones `package.json` lists. */
export const WIZARD_PACKAGES = [
  '@espresso-notify/react-native',
  '@espresso-notify/web',
  'expo-notifications',
  'expo-constants',
  'expo-device',
  'expo-application',
  'expo-localization',
  'expo-secure-store',
  '@react-native-firebase/app',
  '@react-native-firebase/messaging',
  'react-native-notify-kit',
];

const REMOVE_COMMANDS: Record<PackageManager, string> = { npm: 'npm uninstall', yarn: 'yarn remove', pnpm: 'pnpm remove', bun: 'bun remove' };

const decoder = () => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

function readText(io: UndoIo, file: string): { bytes: Buffer; text: string } | null {
  try {
    const bytes = io.fs.readFileSync(file);
    return { bytes, text: decoder().decode(bytes) };
  } catch {
    return null;
  }
}

function kindOf(file: string): UndoFile['check'] {
  const extension = /\.([a-z]+)$/i.exec(file)?.[1]?.toLowerCase();
  if (extension && ['ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs'].includes(extension)) return 'js';
  if (extension && ['plist', 'entitlements', 'xml'].includes(extension)) return 'xml';
  return 'none';
}

/** Whether `text` is JavaScript or TypeScript (JSX or not) that Babel reads. */
function parsesAsScript(text: string): boolean {
  for (const plugins of [['jsx', 'typescript'], ['typescript'], ['jsx']] as const) {
    try {
      parse(text, { sourceType: 'unambiguous', plugins: [...plugins] });
      return true;
    } catch {
      // the next dialect
    }
  }
  return false;
}

const TAG = /<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/y;

/** Whether the tags of an XML text open and close in order. Enough to tell that a removal did not break a plist or a manifest. */
function xmlWellFormed(text: string): boolean {
  const open: string[] = [];
  let at = 0;
  for (;;) {
    const lt = text.indexOf('<', at);
    if (lt < 0) return open.length === 0;
    const skip = (opener: string, closer: string): boolean => {
      if (!text.startsWith(opener, lt)) return false;
      const end = text.indexOf(closer, lt + opener.length);
      if (end < 0) at = -1;
      else at = end + closer.length;
      return true;
    };
    if (skip('<!--', '-->') || skip('<![CDATA[', ']]>') || skip('<?', '?>') || skip('<!', '>')) {
      if (at < 0) return false;
      continue;
    }
    TAG.lastIndex = lt;
    const tag = TAG.exec(text);
    if (!tag) return false;
    if (tag[1]) {
      if (open.pop() !== tag[2]) return false;
    } else if (!tag[4]) {
      open.push(tag[2]);
    }
    at = TAG.lastIndex;
  }
}

function describe(problem: Problem): string {
  const where = `line ${problem.line}`;
  switch (problem.kind) {
    case 'unclosed':
      return `the block "${problem.tag}" starts at ${where} and never ends`;
    case 'orphan-end':
      return `the end mark of "${problem.tag}" at ${where} has no start`;
    case 'mismatched-end':
      return `the marks of "${problem.tag}" at ${where} do not pair up`;
    case 'nested':
      return `the block "${problem.tag}" at ${where} sits inside another block`;
    case 'duplicate-tag':
      return `the tag "${problem.tag}" is written twice (from ${where})`;
    case 'bad-header':
      return `the header at ${where} is not written the way the wizard writes it`;
    default:
      return `a mark at ${where} is not written the way the wizard writes it`;
  }
}

/**
 * An Astro file gets a `<script>` of its own around the block (the layout may have another one, which is never edited): when
 * the block is all that script holds, the two tag lines go with it, and so does the line break the script was added after
 * when the file had no final one. `blocks` are the intact ones, in the order `splices` has them.
 */
function withoutAstroScripts(text: string, blocks: readonly Block[], splices: readonly Splice[]): Splice[] {
  return splices.map((splice, index) => {
    const block = blocks[index];
    if (!block) return splice;
    const before = /(^|\n)(<script>[ \t]*\r?\n)$/.exec(text.slice(0, block.start));
    const after = /^<\/script>[ \t]*(\r?\n|$)/.exec(text.slice(block.end));
    if (!before || !after) return splice;
    let start = block.start - before[2].length;
    const end = block.end + after[0].length;
    // The script was the last thing of a file that had no final line break: the break before it was ours too.
    if (after[1] === '' && start > 0 && text[start - 1] === '\n') start -= text[start - 2] === '\r' ? 2 : 1;
    return { start: byteOffset(text, start), end: byteOffset(text, end), text: '', why: `remove the script that loaded the client` };
  });
}

/** What `--undo` does in a file that carries marks. */
function fromMarks(io: UndoIo, root: string, marked: MarkedFile): UndoFile {
  const item: UndoFile = { file: marked.path, rel: marked.rel, auto: [], asks: [], manual: [], check: kindOf(marked.path), tags: [] };
  for (const problem of marked.malformed) item.manual.push({ why: `${marked.rel}: ${describe(problem)}; the file is left as it is` });

  const read = readText(io, marked.path);
  if (!read) {
    item.manual.push({ why: `${marked.rel} could not be read` });
    return item;
  }
  if (marked.created) {
    item.remove = { proven: marked.created.intact, folder: marked.created.dir === 'new' };
    return item;
  }
  const { blocks } = findBlocks(read.text);
  const { splices, edited } = removeBlocks(read.text, blocks);
  item.auto = /\.astro$/i.test(marked.path) ? withoutAstroScripts(read.text, blocks.filter((block) => block.intact), splices) : splices;
  item.tags = blocks.filter((block) => block.intact).map((block) => block.tag);
  if (edited.length > 0) {
    const asAsked = removeBlocks(read.text, edited.map((block) => ({ ...block, intact: true }))).splices;
    item.asks.push({
      splices: asAsked,
      why: `${marked.rel}: the block ${edited.map((block) => `"${block.tag}"`).join(', ')} was edited after the wizard wrote it`,
      tags: edited.map((block) => block.tag),
    });
  }
  return item;
}

/**
 * The edits of the wizard found from the code itself, in the files no other collector took: the files it created (their exact
 * template), and the lines it added (the recognisers each flow registers). A distinctive edit is removed on yes or with
 * `--yes`; a generic line is asked with default no, and left (and listed) without an answer. A link is never followed.
 */
function fromCode(io: UndoIo, root: string, taken: ReadonlySet<string>): UndoFile[] {
  const files: UndoFile[] = [];
  const skip = new Set(SCAN_SKIP_FOLDERS.map((name) => name.toLowerCase()));
  const extensions = new Set(SCAN_EXTENSIONS);
  let visited = 0;
  const inspect = (file: string): void => {
    if (taken.has(io.path.resolve(file))) return;
    const rel = io.path.relative(root, file).split(io.path.sep).join('/');
    let text: string;
    try {
      if (io.fs.statSync(file).size > MAX_SCAN_FILE_BYTES) return;
      text = decoder().decode(io.fs.readFileSync(file));
    } catch {
      return;
    }
    const created = createdFile(rel, text, { io, root });
    if (created) {
      files.push({ file, rel, auto: [], asks: [], manual: [], check: 'none', remove: { proven: created.proven, folder: created.folder !== null } });
      return;
    }
    const owned = recognise(rel, text);
    const traces = tracesIn(rel, text, owned);
    if (owned.length === 0 && traces.length === 0) return;
    const item: UndoFile = { file, rel, auto: removal(text, owned.filter((o) => o.class === 'distinctive')), asks: [], manual: [], check: kindOf(file) };
    for (const trace of traces) {
      item.manual.push({ why: `${rel}, line ${trace.line}: this is not written the way the wizard writes it, so it was left as it is; remove it by hand if you no longer want it`, snippet: trace.text });
    }
    for (const line of owned.filter((o) => o.class === 'generic')) {
      item.asks.push({ splices: removal(text, [line]), why: `${rel}: nothing proves the wizard added \`${line.snippet}\` (people write it by hand too)`, snippet: line.snippet });
    }
    files.push(item);
  };
  const walk = (folder: string): void => {
    let entries: ReturnType<typeof io.fs.readdirSync>;
    try {
      entries = io.fs.readdirSync(folder, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of [...entries].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
      visited += 1;
      if (visited > MAX_SCAN_FILES) return;
      const full = io.path.join(folder, entry.name);
      if (entry.isDirectory()) {
        if (!skip.has(entry.name.toLowerCase())) walk(full);
      } else if (entry.isFile() && (entry.name === 'Podfile' || extensions.has(io.path.extname(entry.name).toLowerCase()))) {
        inspect(full);
      }
    }
  };
  walk(root);
  return files;
}

/** The plugin element in `app.json` or `app.config.json`: only the wizard's setup names it, so it is removed after the yes or with `--yes`. */
function fromJson(io: UndoIo, root: string, entries: { name: string; directory: boolean }[]): UndoFile[] {
  const files: UndoFile[] = [];
  for (const wanted of ['app.config.json', 'app.json']) {
    const name = findFile(entries, [wanted]);
    if (!name) continue;
    const file = io.path.join(root, name);
    const read = readText(io, file);
    if (!read || !read.text.includes(JSON.stringify(PLUGIN))) continue;
    const result = removePluginFromJsonText(read.text, name);
    const item: UndoFile = { file, rel: name, auto: [], asks: [], manual: [], check: 'json' };
    if (result.kind === 'edit') {
      item.auto = result.splices;
    } else if (result.kind === 'manual') {
      item.manual.push({ why: result.why, snippet: result.snippet });
    } else {
      continue;
    }
    files.push(item);
  }
  return files;
}

function exists(io: UndoIo, path: string): boolean {
  try {
    io.fs.statSync(path);
    return true;
  } catch {
    return false;
  }
}

/** The package manager for the uninstall command: the one asked for, else the one whose lock file is there, else npm. */
function managerOf(io: UndoIo, root: string, asked?: PackageManager): PackageManager {
  if (asked) return asked;
  const found = (
    [
      ['npm', ['package-lock.json', 'npm-shrinkwrap.json']],
      ['yarn', ['yarn.lock']],
      ['pnpm', ['pnpm-lock.yaml']],
      ['bun', ['bun.lock', 'bun.lockb']],
    ] as const
  ).filter(([, locks]) => locks.some((lock) => exists(io, io.path.join(root, lock))));
  return found.length === 1 ? found[0][0] : 'npm';
}

function insideGit(io: UndoIo, root: string): boolean {
  for (let dir = io.path.resolve(root); ; ) {
    if (exists(io, io.path.join(dir, '.git'))) return true;
    const parent = io.path.dirname(dir);
    if (parent === dir) return false;
    dir = parent;
  }
}

function packagesIn(io: UndoIo, root: string): string[] {
  const read = readText(io, io.path.join(root, 'package.json'));
  if (!read) return [];
  try {
    const json = JSON.parse(read.text.replace(/^﻿/, '')) as Record<string, Record<string, string> | undefined>;
    const listed = { ...json.dependencies, ...json.devDependencies };
    return WIZARD_PACKAGES.filter((name) => name in listed);
  } catch {
    return [];
  }
}

/** Why the result is not safe to write, or `null` when it is. */
function problemWith(item: UndoFile, original: string, result: string, tags: string[]): string | null {
  if (item.check === 'js' && parsesAsScript(original) && !parsesAsScript(result)) return 'the file would no longer parse';
  if (item.check === 'xml' && xmlWellFormed(original) && !xmlWellFormed(result)) return 'the file would no longer be well formed';
  if (item.check === 'json') {
    try {
      JSON.parse(original.replace(/^﻿/, ''));
      JSON.parse(result.replace(/^﻿/, ''));
    } catch {
      return 'the file would no longer be valid JSON';
    }
  }
  if (tags.length > 0) {
    const again = findBlocks(result);
    const left = tags.filter((tag) => again.blocks.some((block) => block.tag === tag) || again.malformed.some((problem) => problem.tag === tag));
    if (left.length > 0) return `the marks of ${left.map((tag) => `"${tag}"`).join(', ')} would still be there`;
  }
  return null;
}

function deletionDiff(rel: string, original: Buffer): string {
  const diff = diffFromSplices(rel, original, [{ start: 0, end: original.length, text: '', why: 'delete the file' }]);
  return diff === '' ? `--- a/${rel}\n+++ /dev/null\n` : diff.replace(`+++ b/${rel}`, '+++ /dev/null');
}

interface Left {
  rel: string;
  why: string;
  snippet?: string;
}

/** Removes what the wizard added from the app in `args.app` (or the current folder) and returns the exit code: 0 done, 1 nothing to undo, 2 something is left. */
export async function undo(io: UndoIo, args: UndoArgs): Promise<number> {
  const root = args.app ? io.path.resolve(io.cwd, args.app) : io.cwd;
  const interactive = io.isTTY && !args.yes && !args.dryRun;
  // A file name is the person's: it never moves the terminal, whoever calls the undo.
  const out = (text: string): void => io.out(safeTerminal(text));

  let marked: MarkedFile[];
  try {
    marked = await scanMarks(io, root);
  } catch (error) {
    if (error instanceof MarkError) {
      io.err(`${error.message}\n`);
      return 2;
    }
    throw error;
  }

  const files: UndoFile[] = marked.map((entry) => fromMarks(io, root, entry));
  for (const handler of handlers) files.push(...(await handler.collect(io, root)));
  files.push(...fromCode(io, root, new Set(files.map((item) => io.path.resolve(item.file)))));
  let entries: { name: string; directory: boolean }[] = [];
  try {
    entries = io.fs.readdirSync(root, { withFileTypes: true }).map((entry) => ({ name: entry.name, directory: entry.isDirectory() }));
  } catch {
    // the scan already reported a folder that cannot be read
  }
  files.push(...fromJson(io, root, entries));
  files.sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0));

  if (files.length === 0) {
    out(`There is nothing to undo: nothing the wizard adds was found under ${root}.\n`);
    out('If you changed files since, `git status` lists them and `git checkout -- <files>` puts a file back as of the last commit.\n');
    return 1;
  }

  const changed: string[] = [];
  const deleted: string[] = [];
  const folders: string[] = [];
  const left: Left[] = [];
  let acceptAll = false;

  const approve = async (question: string, defaultYes: boolean, allowAll: boolean): Promise<boolean> => {
    if (!interactive) return false;
    if (allowAll && acceptAll) return true;
    const answer = await io.confirm(question, { defaultYes, allowAll });
    if (answer === 'all') acceptAll = true;
    return answer !== 'no';
  };

  out(args.dryRun ? 'Dry run: nothing is written, created or deleted.\n' : 'Undoing what the setup wizard added.\n');

  for (const item of files) {
    for (const note of item.manual) left.push({ rel: item.rel, ...note });
    const read = readText(io, item.file);

    if (item.remove) {
      if (!read) {
        left.push({ rel: item.rel, why: `${item.rel} could not be read` });
        continue;
      }
      out(`${deletionDiff(item.rel, read.bytes)}`);
      const proven = item.remove.proven;
      const may = proven
        ? !interactive || (await approve(`Delete ${item.rel}, which the wizard created?`, true, true))
        : await approve(`${item.rel} was edited after the wizard created it. Delete it anyway?`, false, false);
      if (!may) {
        left.push({ rel: item.rel, why: proven ? `${item.rel} was kept` : `${item.rel} was edited after the wizard created it, so it was kept` });
        continue;
      }
      if (args.dryRun) {
        deleted.push(item.rel);
        continue;
      }
      try {
        io.fs.unlinkSync(item.file);
        deleted.push(item.rel);
        if (item.remove.folder) {
          const folder = io.path.dirname(item.file);
          const inside = io.path.relative(root, folder);
          if (inside !== '' && !inside.startsWith('..') && !io.path.isAbsolute(inside)) {
            // only a folder left empty: one that still lists anything of the person is not even tried
            let holds = 0;
            try {
              holds = io.fs.readdirSync(folder, { withFileTypes: true }).length;
            } catch {
              // cannot be listed: rmdir says whether it is empty
            }
            if (holds === 0) {
              try {
                io.fs.rmdirSync(folder);
                folders.push(inside);
              } catch {
                // not empty: the folder holds something else
              }
            }
          }
        }
      } catch (error) {
        left.push({ rel: item.rel, why: `${item.rel} could not be deleted (${(error as { code?: string }).code ?? 'error'})` });
      }
      continue;
    }

    if (item.auto.length === 0 && item.asks.length === 0) continue;
    if (!read) {
      left.push({ rel: item.rel, why: `${item.rel} could not be read` });
      continue;
    }
    try {
      for (const group of [item.auto, ...item.asks.map((ask) => ask.splices)]) applySplices(read.bytes, group);
    } catch (error) {
      if (!(error instanceof SpliceError)) throw error;
      left.push({ rel: item.rel, why: `${item.rel} was not changed: ${error.message}` });
      continue;
    }

    let splices: Splice[] = [];
    const removedTags: string[] = [];
    if (item.auto.length > 0) {
      out(diffFromSplices(item.rel, read.bytes, item.auto));
      if (!interactive || (await approve(`Remove the lines the wizard added to ${item.rel}?`, true, true))) {
        splices = [...item.auto];
        removedTags.push(...(item.tags ?? []));
      } else {
        left.push({ rel: item.rel, why: `${item.rel} was left as it is` });
      }
    }
    for (const ask of item.asks) {
      out(diffFromSplices(item.rel, read.bytes, ask.splices));
      if (await approve(`${ask.why}. Remove it anyway?`, false, false)) {
        splices.push(...ask.splices);
        removedTags.push(...(ask.tags ?? []));
      } else {
        left.push({ rel: item.rel, why: `${ask.why}; it was left as it is`, snippet: ask.snippet });
      }
    }
    if (splices.length === 0) continue;
    if (args.dryRun) {
      changed.push(item.rel);
      continue;
    }

    let result: Buffer;
    try {
      result = applySplices(read.bytes, splices);
    } catch (error) {
      if (!(error instanceof SpliceError)) throw error;
      left.push({ rel: item.rel, why: `${item.rel}: ${error.message}` });
      continue;
    }
    const resultText = decoder().decode(result);
    const problem = problemWith(item, read.text, resultText, removedTags);
    if (problem) {
      left.push({ rel: item.rel, why: `${item.rel} was not changed: ${problem}` });
      continue;
    }
    try {
      await writeFileAtomic(io, item.file, result, { root });
    } catch (error) {
      if (!(error instanceof WriteError)) throw error;
      left.push({ rel: item.rel, why: error.message });
      continue;
    }
    const written = readText(io, item.file);
    if (!written || !written.bytes.equals(result)) {
      let restored = false;
      try {
        await writeFileAtomic(io, item.file, read.bytes, { root });
        restored = readText(io, item.file)?.bytes.equals(read.bytes) ?? false;
      } catch {
        // reported below
      }
      left.push({
        rel: item.rel,
        why: restored
          ? `${item.rel} did not read back as expected, so it was put back as it was`
          : `${item.rel} did not read back as expected and could not be put back: ${restoreHint(item.rel, io.platform)}`,
      });
      continue;
    }
    changed.push(item.rel);
  }

  if (!args.dryRun) {
    for (const handler of handlers) if (handler.cleanup) folders.push(...(await handler.cleanup(io, root, { deleted, folders })));
  }
  report(io, root, args, { changed, deleted, folders, left });
  return left.length > 0 ? 2 : 0;
}

/** How to put `rel` back as of the last commit: the Git command when the name is safe to paste, else the Git client. */
function restoreHint(rel: string, platform: string): string {
  const named = shellPath(rel, platform);
  return named === null ? 'restore it with your Git client' : `run \`git checkout -- ${named}\``;
}

function report(io: UndoIo, root: string, args: UndoArgs, result: { changed: string[]; deleted: string[]; folders: string[]; left: Left[] }): void {
  // A file name is the person's: it never moves the terminal, whoever calls the undo.
  const out = (text: string): void => io.out(safeTerminal(text));
  const verb = args.dryRun ? 'Would change' : 'Changed';
  if (result.changed.length > 0) out(`${verb}:\n${result.changed.map((rel) => `  ${rel}\n`).join('')}`);
  if (result.deleted.length > 0) out(`${args.dryRun ? 'Would delete' : 'Deleted'}:\n${result.deleted.map((rel) => `  ${rel}\n`).join('')}`);
  if (result.folders.length > 0) out(`Removed the empty folder${result.folders.length > 1 ? 's' : ''} the wizard created:\n${result.folders.map((rel) => `  ${rel}\n`).join('')}`);
  if (result.left.length > 0) {
    out(`${result.left.length} thing${result.left.length > 1 ? 's' : ''} left for you:\n`);
    for (const item of result.left) {
      out(`  - ${item.why}\n`);
      if (item.snippet) out(`    remove this line by hand: ${item.snippet}\n`);
    }
  }
  if (exists(io, io.path.join(root, LEGACY_COPIES_FOLDER))) {
    out(`The folder ${LEGACY_COPIES_FOLDER}/ holds the copies the previous version of the wizard made. This version did not read or change it; it is yours, and so is the line about it in the ignore file of Git.\n`);
  }
  if (args.dryRun) {
    out('Dry run: nothing was written.\n');
    return;
  }

  out('Not touched: package.json, the lock file, Podfile.lock, node_modules and Pods.\n');
  const present = packagesIn(io, root);
  if (present.length > 0) {
    out(`To remove the packages the wizard installs, run: ${REMOVE_COMMANDS[managerOf(io, root, args.pm)]} ${present.join(' ')}\n`);
    if (exists(io, io.path.join(root, 'ios', 'Podfile'))) out('then run `pod install` in the ios folder.\n');
    out('`git diff package.json` shows which of them you already had.\n');
  }
  out('These values of your app stay, because they are yours: ios.bundleIdentifier, android.package, googleServicesFile and extra.eas.projectId.\n');
  if (insideGit(io, root)) {
    const touched = [...result.changed, ...result.deleted];
    const named = touched.map((rel) => shellPath(rel, io.platform));
    if (named.some((name) => name === null)) {
      out('`git diff` shows what changed. A file name with a character that a shell or Git reads as more than a name has no safe `git checkout` line, so none is printed: put those files back with your Git client.\n');
    } else {
      out(`\`git diff\` shows what changed, and \`git checkout -- ${touched.length > 0 ? named.join(' ') : '<files>'}\` puts a file back as of the last commit.\n`);
    }
  }
}
