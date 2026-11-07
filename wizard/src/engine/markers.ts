/**
 * Blocks of inserted lines wrapped in marks, in the way Expo's `mergeContents` and `removeContents` do it: the same block
 * can be written again (nothing happens, or an intact old text is replaced), a block the person edited is never touched,
 * and removing a well-formed block whose hash still matches gives back the bytes the file had before.
 */
import { commentLine, findBlocks, markHash, TAG_PATTERN, type Block, type Comment } from './marks';
import { byteOffset, insertionAt, neighborEol, SpliceError, withEol, type EditResult, type Splice } from './splice';

export { findBlocks } from './marks';
export type { Block, Problem } from './marks';

export interface BlockSpec {
  /** The file, for the report of a step left to the person. */
  file: string;
  tag: string;
  comment: Comment;
  /** Where the block goes: a char offset at the start of a line, or the end of the text. `null` when the anchor was not found. */
  anchor: number | null;
  /** The lines to insert, separated by `\n`, already indented. */
  body: string;
  /** The indentation of the two mark lines (the body carries its own). */
  indent?: string;
}

/** The lines of the block, separated by `\n` and without a final break. `was` is the text the block takes the place of, kept in the `begin` mark. */
function renderBlock(spec: BlockSpec, was?: string): string {
  const indent = spec.indent ?? '';
  const body = spec.body.replace(/\r?\n$/, '');
  const sha = markHash(body);
  const kept = was === undefined ? '' : ` was:${Buffer.from(was, 'utf8').toString('hex')}`;
  return [commentLine(spec.comment, `@espresso-notify begin ${spec.tag} sha:${sha}${kept}`, indent), body, commentLine(spec.comment, `@espresso-notify end ${spec.tag}`, indent)].join('\n');
}

const manual = (spec: BlockSpec, why: string): EditResult => ({ kind: 'manual', why, snippet: renderBlock(spec), file: spec.file });

/**
 * The edit that puts the block in `text`. `already` when it is there with this body; a block that is there intact with
 * another body is replaced; a block with a body the person changed, marks that cannot be trusted or an anchor that was not
 * found give `manual` and no bytes.
 */
export function mergeBlock(text: string, spec: BlockSpec): EditResult {
  if (!TAG_PATTERN.test(spec.tag)) return manual({ ...spec, tag: 'invalid' }, `"${spec.tag}" is not a tag the wizard can mark a block with.`);
  if (spec.body.trim() === '' || /@espresso-notify (?:begin|end|created)(?![\w-])/.test(spec.body)) return manual(spec, 'The lines to insert are empty or contain a mark.');
  const { blocks, malformed } = findBlocks(text, spec.comment);
  if (malformed.some((problem) => problem.tag === spec.tag)) {
    return manual(spec, `The marks of "${spec.tag}" in ${spec.file} are not well formed (a begin without an end, a tag written twice or blocks inside each other).`);
  }
  const rendered = renderBlock(spec);
  const existing = blocks.find((block) => block.tag === spec.tag);
  if (existing) {
    if (!existing.intact) return manual(spec, `The block "${spec.tag}" in ${spec.file} was edited after the wizard wrote it.`);
    if (existing.sha === markHash(spec.body.replace(/\r?\n$/, ''))) return { kind: 'already', why: `The block "${spec.tag}" is already in ${spec.file}.` };
    const eol = neighborEol(text, existing.start);
    const hadBreak = text.slice(existing.start, existing.end).endsWith('\n');
    const replacement: Splice = {
      start: byteOffset(text, existing.start),
      end: byteOffset(text, existing.end),
      text: withEol(rendered, eol) + (hadBreak ? eol : ''),
      why: `update the block "${spec.tag}"`,
    };
    return { kind: 'edit', splices: [replacement] };
  }
  if (spec.anchor === null) return manual(spec, `The place for "${spec.tag}" was not found in ${spec.file}.`);
  try {
    return { kind: 'edit', splices: [insertionAt(text, spec.anchor, rendered, `add the block "${spec.tag}"`)] };
  } catch (error) {
    if (error instanceof SpliceError) return manual(spec, `The place for "${spec.tag}" in ${spec.file} is not a line of its own.`);
    throw error;
  }
}

/**
 * The edit that puts the block in the place of the whole lines `[range.start, range.end)` of `text` (an empty `<dict/>` that
 * becomes a `<dict>` with a key). The replaced text is kept in the `begin` mark, so that `--undo` gives it back byte for byte.
 * `already` when the block is there with this body; any other block of the tag, edited or not, is a step for the person.
 */
export function replaceWithBlock(text: string, spec: BlockSpec, range: { start: number; end: number }): EditResult {
  if (!TAG_PATTERN.test(spec.tag)) return manual({ ...spec, tag: 'invalid' }, `"${spec.tag}" is not a tag the wizard can mark a block with.`);
  if (spec.body.trim() === '' || /@espresso-notify (?:begin|end|created)(?![\w-])/.test(spec.body)) return manual(spec, 'The lines to insert are empty or contain a mark.');
  const { blocks, malformed } = findBlocks(text, spec.comment);
  if (malformed.some((problem) => problem.tag === spec.tag)) {
    return manual(spec, `The marks of "${spec.tag}" in ${spec.file} are not well formed (a begin without an end, a tag written twice or blocks inside each other).`);
  }
  const existing = blocks.find((block) => block.tag === spec.tag);
  if (existing) {
    if (existing.intact && existing.sha === markHash(spec.body.replace(/\r?\n$/, ''))) return { kind: 'already', why: `The block "${spec.tag}" is already in ${spec.file}.` };
    return manual(spec, `The block "${spec.tag}" in ${spec.file} was edited after the wizard wrote it, or it was written for another version.`);
  }
  const was = text.slice(range.start, range.end);
  const eol = neighborEol(text, range.start);
  const hadBreak = was.endsWith('\n');
  const splice: Splice = {
    start: byteOffset(text, range.start),
    end: byteOffset(text, range.end),
    text: withEol(renderBlock(spec, was), eol) + (hadBreak ? eol : ''),
    why: `replace the lines with the block "${spec.tag}"`,
  };
  return { kind: 'edit', splices: [splice] };
}

/**
 * The splices that take the blocks out. Only a block whose hash still matches is removed; the ones the person edited come
 * back in `edited`. A block that ends the text without a line break takes the break before it too, because that is how
 * it was inserted. The marks that cannot be trusted are not here: `findBlocks` leaves those blocks out.
 */
export function removeBlocks(text: string, blocks: readonly Block[]): { splices: Splice[]; edited: Block[] } {
  const splices: Splice[] = [];
  const edited: Block[] = [];
  for (const block of blocks) {
    if (!block.intact) {
      edited.push(block);
      continue;
    }
    if (block.was !== undefined) {
      // The block took the place of lines (an empty `<dict/>`): they come back as the mark kept them.
      splices.push({ start: byteOffset(text, block.start), end: byteOffset(text, block.end), text: block.was, why: `put back what the block "${block.tag}" replaced` });
      continue;
    }
    let start = block.start;
    if (block.end === text.length && !text.slice(block.start, block.end).endsWith('\n') && start > 0 && text[start - 1] === '\n') {
      start -= text[start - 2] === '\r' ? 2 : 1;
    }
    splices.push({ start: byteOffset(text, start), end: byteOffset(text, block.end), text: '', why: `remove the block "${block.tag}"` });
  }
  return { splices, edited };
}
