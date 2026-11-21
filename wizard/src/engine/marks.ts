/**
 * The marks the wizard of 0.2.0 left in the files it changed, and the scan that finds them again. This version writes none
 * (it finds its edits from the code, see `owned.ts`); it reads them so that an app set up by 0.2.0 still works: a re-run drops
 * the mark lines and keeps the code (`stripMarkLines`), and `--undo` removes the blocks as 0.2.0 did. A block of inserted lines
 * was wrapped in `@espresso-notify begin <tag> sha:<hash>` ... `@espresso-notify end <tag>`, and a created file started with
 * `@espresso-notify created sha:<hash> dir:<new|existing>`. The hash is the first 12 hexadecimals of the SHA-256 of the body,
 * so a block the person edited no longer matches.
 */
import { createHash } from 'node:crypto';
import type { EngineIo } from './io';

/** How a mark is written as a comment: `//`, `#` (Podfile), `<!-- -->` (plist, entitlements, manifests) or a JSX comment, a brace, slash, star (between the children of a JSX element). */
export type Comment = '//' | '#' | '<!--' | '{/*';

export const TAG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export type MarkErrorCode = 'MalformedHeader' | 'TooManyFiles' | 'Unreadable';

export class MarkError extends Error {
  constructor(
    readonly code: MarkErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'MarkError';
  }
}

/**
 * The 12 hexadecimals that stand for a body. Line endings become LF, every line is trimmed and empty lines are dropped,
 * so a body re-indented, saved as CRLF or given blank lines keeps its hash; a quote that changes or a line that goes does not.
 */
export function markHash(body: string): string {
  const normalized = body
    .split(/\r\n|\r|\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .join('\n');
  return createHash('sha256').update(normalized, 'utf8').digest('hex').slice(0, 12);
}

export interface CreatedHeader {
  sha: string;
  dir: 'new' | 'existing';
  /** `true` when the content after the header still hashes to `sha`. */
  intact: boolean;
  /** Char range of the header line, line ending included. */
  start: number;
  end: number;
}

export interface Block {
  tag: string;
  sha: string;
  /** Char range from the start of the `begin` line to the end of the `end` line, line ending included. */
  start: number;
  end: number;
  /** The lines between the two marks. */
  body: string;
  bodyHash: string;
  /** `true` when `bodyHash` is `sha`. */
  intact: boolean;
  /** Line (from 1) of the `begin` mark. */
  line: number;
  /** The text the block replaced, kept in the `begin` mark so that removing the block gives it back; absent for a block that only adds lines. */
  was?: string;
}

export type ProblemKind = 'unclosed' | 'orphan-end' | 'mismatched-end' | 'nested' | 'duplicate-tag' | 'bad-mark' | 'bad-header';

export interface Problem {
  kind: ProblemKind;
  tag?: string;
  /** Line (from 1). */
  line: number;
}

export interface MarkedFile {
  /** Absolute path, built from the root the scan was given. */
  path: string;
  /** Path from that root. */
  rel: string;
  blocks: Block[];
  created?: CreatedHeader;
  malformed: Problem[];
}

interface MarkLine {
  kind: 'begin' | 'end' | 'created';
  comment: Comment;
  tag?: string;
  sha?: string;
  dir?: 'new' | 'existing';
  /** The text the block took the place of (hexadecimal in the mark), when the wizard replaced lines instead of adding them. */
  was?: string;
  /** The line started a mark but is not written the way the wizard writes it. */
  bad: boolean;
}

const MARK_START = /^[ \t]*(\/\/|#|<!--|\{\/\*)[ \t]*@espresso-notify (begin|end|created)(?![\w-])(.*)$/;

/** Reads one line (no line ending) as a mark; `null` when it is not one. */
function readMark(line: string): MarkLine | null {
  const start = MARK_START.exec(line);
  if (!start) return null;
  const comment = start[1] as Comment;
  const kind = start[2] as MarkLine['kind'];
  let rest = start[3].replace(/[ \t]+$/, '');
  let closed = true;
  if (comment === '<!--') {
    closed = rest.endsWith('-->');
    if (closed) rest = rest.slice(0, -3).replace(/[ \t]+$/, '');
  } else if (comment === '{/*') {
    closed = rest.endsWith('*/}');
    if (closed) rest = rest.slice(0, -3).replace(/[ \t]+$/, '');
  } else if (rest.includes('-->')) {
    closed = false;
  }
  const bad: MarkLine = { kind, comment, bad: true };
  if (!closed) return bad;
  if (kind === 'begin') {
    const m = /^ ([a-z0-9]+(?:-[a-z0-9]+)*) sha:([0-9a-f]{12})(?: was:((?:[0-9a-f]{2})+))?$/.exec(rest);
    return m ? { kind, comment, tag: m[1], sha: m[2], ...(m[3] !== undefined ? { was: Buffer.from(m[3], 'hex').toString('utf8') } : {}), bad: false } : bad;
  }
  if (kind === 'end') {
    const m = /^ ([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(rest);
    return m ? { kind, comment, tag: m[1], bad: false } : bad;
  }
  const m = /^ sha:([0-9a-f]{12}) dir:(new|existing)$/.exec(rest);
  return m ? { kind, comment, sha: m[1], dir: m[2] as 'new' | 'existing', bad: false } : bad;
}

interface TextLine {
  text: string;
  start: number;
  end: number;
  number: number;
}

function linesWithOffsets(text: string): TextLine[] {
  const lines: TextLine[] = [];
  let offset = 0;
  for (const raw of text.match(/[^\n]*\n|[^\n]+/g) ?? []) {
    // a byte order mark belongs to the file, not to the first line
    const skip = offset === 0 && raw.startsWith('\uFEFF') ? 1 : 0;
    lines.push({ text: raw.slice(skip).replace(/\r?\n$/, ''), start: offset + skip, end: offset + raw.length, number: lines.length + 1 });
    offset += raw.length;
  }
  return lines;
}

export interface StripResult {
  /** Byte splices that take out each well-formed mark line, line ending included; the lines between the marks stay. */
  splices: { start: number; end: number; text: string; why: string }[];
  /** Lines (from 1) that start a mark but are not written the way the wizard of 0.2.0 wrote them: left as they are. */
  bad: number[];
}

/**
 * The splices that drop the marks the wizard of 0.2.0 left (`begin`, `end`, `created`, in any comment style) and keep every byte
 * between them, so the code reads as if the wizard of this version had written it. A mark line that is the last line of a text
 * without a final line break takes the break before it too (the wizard of 0.2.0 added both). A line that starts a mark but is
 * not well formed stays, and its number is returned.
 */
export function stripMarkLines(text: string): StripResult {
  const result: StripResult = { splices: [], bad: [] };
  if (!text.includes('@espresso-notify ')) return result;
  const bytes = (char: number): number => Buffer.byteLength(text.slice(0, char), 'utf8');
  for (const line of linesWithOffsets(text)) {
    const mark = readMark(line.text);
    if (!mark) continue;
    if (mark.bad) {
      result.bad.push(line.number);
      continue;
    }
    let start = line.start;
    const lastWithoutBreak = line.end === text.length && !text.endsWith('\n');
    if (lastWithoutBreak && start > 0 && text[start - 1] === '\n') start -= start > 1 && text[start - 2] === '\r' ? 2 : 1;
    const previous = result.splices[result.splices.length - 1];
    const from = Math.max(bytes(start), previous ? previous.end : 0);
    result.splices.push({ start: from, end: bytes(line.end), text: '', why: `drop the ${mark.kind} mark the wizard of 0.2.0 left` });
  }
  return result;
}

/**
 * The header of a file the wizard created: `null` when the text has none. A line that starts the header but is not written
 * the way the wizard writes it is an error, not a missing header.
 */
export function parseCreatedHeader(text: string): CreatedHeader | null {
  for (const line of linesWithOffsets(text)) {
    const mark = readMark(line.text);
    if (!mark || mark.kind !== 'created') continue;
    if (mark.bad) throw new MarkError('MalformedHeader', `Line ${line.number} starts an @espresso-notify header but is not written the way the wizard writes it.`);
    return { sha: mark.sha!, dir: mark.dir!, intact: markHash(text.slice(line.end)) === mark.sha, start: line.start, end: line.end };
  }
  return null;
}

/**
 * The blocks of marked lines of a text and the marks that cannot be trusted (a `begin` with no `end`, an `end` with no
 * `begin`, blocks inside each other, a tag written twice, a mark written wrongly). A tag with any problem has no block in
 * the result. `comment` limits the search to the marks of one style.
 */
export function findBlocks(text: string, comment?: Comment): { blocks: Block[]; malformed: Problem[] } {
  const malformed: Problem[] = [];
  const spoiled = new Set<string>();
  const finished: Block[] = [];
  const open: { tag: string; sha: string; was?: string; line: TextLine; bodyStart: number; nested: boolean }[] = [];
  const problem = (kind: ProblemKind, line: TextLine, tag?: string): void => {
    malformed.push(tag === undefined ? { kind, line: line.number } : { kind, tag, line: line.number });
    if (tag !== undefined) spoiled.add(tag);
  };

  for (const line of linesWithOffsets(text)) {
    const mark = readMark(line.text);
    if (!mark || mark.kind === 'created' || (comment && mark.comment !== comment)) continue;
    if (mark.bad) {
      problem('bad-mark', line);
    } else if (mark.kind === 'begin') {
      if (open.length > 0) {
        for (const outer of open) {
          outer.nested = true;
          problem('nested', outer.line, outer.tag);
        }
        problem('nested', line, mark.tag);
      }
      open.push({ tag: mark.tag!, sha: mark.sha!, ...(mark.was !== undefined ? { was: mark.was } : {}), line, bodyStart: line.end, nested: open.length > 0 });
    } else {
      const top = open.pop();
      if (!top) {
        problem('orphan-end', line, mark.tag);
      } else if (top.tag !== mark.tag) {
        problem('mismatched-end', line, mark.tag);
        problem('mismatched-end', top.line, top.tag);
      } else if (!top.nested) {
        const body = text.slice(top.bodyStart, line.start);
        const bodyHash = markHash(body);
        finished.push({ tag: top.tag, sha: top.sha, start: top.line.start, end: line.end, body, bodyHash, intact: bodyHash === top.sha, line: top.line.number, ...(top.was !== undefined ? { was: top.was } : {}) });
      }
    }
  }
  for (const left of open) problem('unclosed', left.line, left.tag);

  const count = new Map<string, number>();
  for (const block of finished) count.set(block.tag, (count.get(block.tag) ?? 0) + 1);
  for (const block of finished) {
    if ((count.get(block.tag) ?? 0) > 1 && !malformed.some((p) => p.kind === 'duplicate-tag' && p.tag === block.tag)) {
      malformed.push({ kind: 'duplicate-tag', tag: block.tag, line: block.line });
      spoiled.add(block.tag);
    }
  }
  malformed.sort((a, b) => a.line - b.line);
  return { blocks: finished.filter((block) => !spoiled.has(block.tag)).sort((a, b) => a.start - b.start), malformed };
}

/** Folders the scan never enters. The last is the folder of copies the wizard of 0.1.0 made: it is the person's, and never read. */
export const SCAN_SKIP_FOLDERS = ['node_modules', '.git', 'Pods', 'build', '.gradle', 'DerivedData', '.expo', 'dist', '.espresso-notify-backup'];
/** Extensions the scan reads, besides the file called `Podfile`. */
export const SCAN_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.astro', '.swift', '.m', '.mm', '.h', '.gradle', '.kts', '.plist', '.entitlements', '.xml', '.pbxproj'];
/** The largest file the scan reads. */
export const MAX_SCAN_FILE_BYTES = 1024 * 1024;
/** More files than this under the root and the scan stops: it never removes half of what it would find. */
export const MAX_SCAN_FILES = 50_000;

const skipFolders = new Set(SCAN_SKIP_FOLDERS.map((name) => name.toLowerCase()));
const extensions = new Set(SCAN_EXTENSIONS);

function readsAsText(bytes: Buffer): string | null {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

/**
 * Walks the folder of the app and returns the files that carry marks, sorted by path. It only reads. It does not follow
 * a link out of the root, skips what is not source, and is not fooled by a file moved to another folder.
 */
export async function scanMarks(io: EngineIo, root: string): Promise<MarkedFile[]> {
  const { fs, path } = io;
  let realRoot = root;
  try {
    realRoot = fs.realpathSync(root);
  } catch {
    // the walk below reports a root that cannot be read
  }
  const found: MarkedFile[] = [];
  const seen = new Set<string>();
  let visited = 0;

  const inspect = (file: string): void => {
    if (seen.has(file)) return;
    seen.add(file);
    const name = path.basename(file);
    const extension = path.extname(name).toLowerCase();
    if (!extensions.has(extension) && name !== 'Podfile') return;
    let bytes: Buffer;
    try {
      if (fs.statSync(file).size > MAX_SCAN_FILE_BYTES) return;
      bytes = fs.readFileSync(file);
    } catch (error) {
      throw new MarkError('Unreadable', `Could not read ${file} (${(error as { code?: string }).code ?? 'error'}).`);
    }
    if (bytes.length > MAX_SCAN_FILE_BYTES) return;
    const text = readsAsText(bytes);
    if (text === null || !text.includes('@espresso-notify ')) return;
    const { blocks, malformed } = findBlocks(text);
    let created: CreatedHeader | undefined;
    try {
      created = parseCreatedHeader(text) ?? undefined;
    } catch (error) {
      const line = /^Line (\d+)/.exec((error as Error).message);
      malformed.push({ kind: 'bad-header', line: line ? Number(line[1]) : 1 });
    }
    if (blocks.length === 0 && malformed.length === 0 && !created) return;
    found.push({ path: file, rel: path.relative(root, file), blocks, ...(created ? { created } : {}), malformed });
  };

  const walk = (folder: string): void => {
    let entries: ReturnType<typeof fs.readdirSync>;
    try {
      entries = fs.readdirSync(folder, { withFileTypes: true });
    } catch (error) {
      throw new MarkError('Unreadable', `Could not read the folder ${folder} (${(error as { code?: string }).code ?? 'error'}).`);
    }
    for (const entry of [...entries].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) {
        if (!skipFolders.has(entry.name.toLowerCase())) walk(full);
        continue;
      }
      visited += 1;
      if (visited > MAX_SCAN_FILES) {
        throw new MarkError('TooManyFiles', `More than ${MAX_SCAN_FILES} files under ${root}. Run the wizard in the folder of the app or give it with --app.`);
      }
      if (entry.isSymbolicLink()) {
        // a link to a file inside the root is the same file as its target; anything else is left alone
        try {
          const real = fs.realpathSync(full);
          const inside = path.relative(realRoot, real);
          if (inside.startsWith('..') || path.isAbsolute(inside) || !fs.statSync(real).isFile()) continue;
          inspect(path.join(root, inside));
        } catch {
          // a broken link
        }
      } else if (entry.isFile()) {
        inspect(full);
      }
    }
  };
  walk(root);
  return found.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}
