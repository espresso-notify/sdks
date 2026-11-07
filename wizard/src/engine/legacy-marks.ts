/**
 * The blocks the wizard of 0.1.0 left in projects: `espresso-notify:begin <name>` ... `espresso-notify:end`, in the comment
 * of the file (`#` in the Podfile, `//` in Gradle and the app delegate), with no hash and with the end mark unnamed. They are
 * read, never written. An install treats a block as the item already done and says it comes from the previous version; a
 * block of the previous version and a block of this version for the same item are marks that cannot be trusted. `--undo`
 * shows the removal and asks (default no), because without a hash nothing proves the block is as the wizard wrote it. The
 * folder of copies that wizard made (`.espresso-notify-backup/`) is never read or changed.
 */
import { MAX_SCAN_FILE_BYTES, MAX_SCAN_FILES, SCAN_EXTENSIONS, SCAN_SKIP_FOLDERS, findBlocks, type Block, type Comment } from './marks';
import { removeBlocks } from './markers';
import type { EditResult, Splice } from './splice';
import type { UndoFile, UndoHandler, UndoIo } from './undo';

/** The one folder of copies the wizard of 0.1.0 made, under the folder of the app. */
export const LEGACY_COPIES_FOLDER = '.espresso-notify-backup';

export interface LegacyBlock {
  name: string;
  /** Char range from the start of the `begin` line to the end of the `end` line, line ending included. */
  start: number;
  end: number;
  line: number;
}

export interface LegacyScan {
  blocks: LegacyBlock[];
  /** Marks that do not pair up. */
  problems: string[];
}

const LINE = /^[ \t]*(?:\/\/|#|<!--)[ \t]*espresso-notify:(begin|end)(?:[ \t]+([a-z0-9][a-z0-9-]*))?[ \t]*(?:-->)?[ \t]*$/;

/** The blocks of the previous wizard in a text. */
export function findLegacyBlocks(text: string): LegacyScan {
  const blocks: LegacyBlock[] = [];
  const problems: string[] = [];
  let open: { name: string; start: number; line: number } | null = null;
  let offset = 0;
  let number = 0;
  for (const raw of text.match(/[^\n]*\n|[^\n]+/g) ?? []) {
    number += 1;
    const skip = offset === 0 && raw.startsWith('﻿') ? 1 : 0;
    const mark = LINE.exec(raw.slice(skip).replace(/\r?\n$/, ''));
    const start = offset + skip;
    if (mark && mark[1] === 'begin') {
      if (open) problems.push(`the block "${open.name}" at line ${open.line} never ends`);
      open = { name: mark[2] ?? '', start, line: number };
    } else if (mark && mark[1] === 'end') {
      if (!open) problems.push(`an end mark at line ${number} has no start`);
      else {
        blocks.push({ name: open.name, start: open.start, end: offset + raw.length, line: open.line });
        open = null;
      }
    }
    offset += raw.length;
  }
  if (open) problems.push(`the block "${open.name}" at line ${open.line} never ends`);
  return { blocks, problems };
}

export interface LegacyItem {
  label: string;
  comment: Comment;
  /** The names the previous wizard gave the blocks of this item (`use-frameworks`, or `firebase-import` and `firebase-configure`). */
  names: string[];
  /** The tags this version gives the same item. */
  tags: string[];
  /** The lines for the person when the answer is a step. */
  snippet: string;
}

export const LEGACY_NOTICE = 'a block from the previous version of the wizard';

/**
 * What the blocks of the previous wizard say about an item: `null` when there is none (the caller plans as usual), `already`
 * when every block of the item is there and this version has none, a step for the person otherwise.
 */
export function legacyDecision(text: string, item: LegacyItem): EditResult | null {
  const legacy = findLegacyBlocks(text).blocks.filter((block) => item.names.includes(block.name));
  if (legacy.length === 0) return null;
  const marks = findBlocks(text, item.comment);
  const mine = marks.blocks.some((block) => item.tags.includes(block.tag)) || marks.malformed.some((problem) => problem.tag !== undefined && item.tags.includes(problem.tag));
  const manual = (why: string): EditResult => ({ kind: 'manual', why: `${item.label}: ${why}`, snippet: item.snippet, file: item.label });
  if (mine) {
    return manual(`it has ${LEGACY_NOTICE} and a block of this version for the same item, so the marks cannot be trusted and the wizard inserted nothing. Remove one of them (\`git diff\` shows what each wrote).`);
  }
  const found = new Set(legacy.map((block) => block.name));
  const missing = item.names.filter((name) => !found.has(name));
  if (missing.length > 0) {
    return manual(`it has ${LEGACY_NOTICE} for ${[...found].join(', ')} but not for ${missing.join(', ')}, so the wizard did not add to it.`);
  }
  return { kind: 'already', why: `${item.label} has ${LEGACY_NOTICE} (${[...found].join(', ')}), without a hash. It counts as done and the wizard leaves it as it is.` };
}

/** The lines for the closing about the items of a plan that were left as the previous wizard wrote them. */
export const legacyChecks = (items: readonly { result: EditResult }[]): string[] =>
  items.flatMap((item) => (item.result.kind === 'already' && item.result.why.includes(LEGACY_NOTICE) ? [`Check ${item.result.why}`] : []));

const extensions = new Set(SCAN_EXTENSIONS);
const skipped = new Set(SCAN_SKIP_FOLDERS.map((name) => name.toLowerCase()));

function* candidates(io: UndoIo, root: string): Generator<string> {
  let visited = 0;
  const walk = function* (folder: string): Generator<string> {
    let entries: ReturnType<typeof io.fs.readdirSync>;
    try {
      entries = io.fs.readdirSync(folder, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of [...entries].sort((a, b) => (a.name < b.name ? -1 : 1))) {
      visited += 1;
      if (visited > MAX_SCAN_FILES) return;
      const full = io.path.join(folder, entry.name);
      if (entry.isDirectory()) {
        if (!skipped.has(entry.name.toLowerCase())) yield* walk(full);
      } else if (entry.isFile() && (entry.name === 'Podfile' || extensions.has(io.path.extname(entry.name).toLowerCase()))) {
        yield full;
      }
    }
  };
  yield* walk(root);
}

const kindOf = (file: string): UndoFile['check'] => (/\.(?:plist|entitlements|xml)$/i.test(file) ? 'xml' : 'none');

/** `--undo` for the blocks of the previous wizard: each file shows the removal and asks, default no. */
export const legacyUndoHandler: UndoHandler = {
  name: 'legacy-marks',
  async collect(io, root) {
    const files: UndoFile[] = [];
    for (const file of candidates(io, root)) {
      let text: string;
      try {
        if (io.fs.statSync(file).size > MAX_SCAN_FILE_BYTES) continue;
        const bytes = io.fs.readFileSync(file);
        text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
      } catch {
        continue;
      }
      if (!text.includes('espresso-notify:')) continue;
      const { blocks, problems } = findLegacyBlocks(text);
      const rel = io.path.relative(root, file);
      const item: UndoFile = { file, rel, auto: [], asks: [], manual: [], check: kindOf(file), tags: [] };
      for (const problem of problems) item.manual.push({ why: `${rel}: ${problem}; the file is left as it is` });
      if (blocks.length > 0) {
        const asBlocks: Block[] = blocks.map((block) => ({ tag: block.name || 'block', sha: '', start: block.start, end: block.end, body: '', bodyHash: '', intact: true, line: block.line }));
        const splices: Splice[] = removeBlocks(text, asBlocks).splices;
        item.asks.push({
          splices,
          why: `${rel}: ${blocks.length > 1 ? 'the blocks' : 'the block'} ${blocks.map((block) => `"${block.name || 'unnamed'}"`).join(', ')} come${blocks.length > 1 ? '' : 's'} from the previous version of the wizard and ${blocks.length > 1 ? 'have' : 'has'} no hash, so nothing proves ${blocks.length > 1 ? 'they are' : 'it is'} as the wizard wrote ${blocks.length > 1 ? 'them' : 'it'}`,
        });
      }
      if (item.asks.length > 0 || item.manual.length > 0) files.push(item);
    }
    return files;
  },
};
