/**
 * The blocks of marks the wizard of 0.2.0 wrote (`// @espresso-notify begin <tag> sha:<hash>` ... `end <tag>`), read so that
 * `--undo` still takes them out of an app set up by 0.2.0: removing a well-formed block whose hash still matches gives back
 * the bytes the file had before. This version writes no mark (see `insert.ts`).
 */
import { type Block } from './marks';
import { byteOffset, type Splice } from './splice';

export { findBlocks } from './marks';
export type { Block, Problem } from './marks';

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
