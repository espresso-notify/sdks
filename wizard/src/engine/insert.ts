/**
 * The lines the wizard puts in a file of the person, and nothing else: no comment says the wizard wrote them. Whether an item
 * is already done is read from the code itself (`present`), the way the wizard of Sentry finds its own edits; `--undo` finds the
 * same lines with the recognisers of `owned.ts`. A snippet goes in as whole lines at the start of a line, or inline at an exact
 * point (an element of a list written on one line).
 */
import { byteOffset, insertionAt, neighborEol, SpliceError, withEol, type EditResult, type Splice } from './splice';

export interface SnippetSpec {
  /** The file, for the report of a step left to the person. */
  file: string;
  /** Where the lines go: a char offset at the start of a line, or the end of the text. `null` when the place was not found. */
  anchor: number | null;
  /** The lines to insert, separated by `\n`, already indented. With `inline`, the exact text to insert. */
  body: string;
  /** Whether the text already holds the item (written by the wizard before, or by the person). */
  present?: (text: string) => boolean;
  /** The body goes in at `anchor` as it is, inside a line, with no line break added. */
  inline?: boolean;
  /** What the person adds by hand when the wizard cannot; the body when not given. */
  snippet?: string;
  /** What the report says about the change. */
  why?: string;
}

/** What a mark of the wizard of 0.2.0 or 0.1.0 looks like: never written by this version. */
export const MARK_TEXT = /@espresso-notify (?:begin|end|created)(?![\w-])|espresso-notify:(?:begin|end)\b/;

const manual = (spec: SnippetSpec, why: string): EditResult => ({ kind: 'manual', why, snippet: spec.snippet ?? spec.body.replace(/\r?\n$/, ''), file: spec.file });

/**
 * The edit that puts the snippet in `text`: `already` when `present` says the item is there, the splice of the lines at the
 * anchor otherwise, and `manual` (no bytes) when the anchor is missing or is not the start of a line.
 */
export function insertSnippet(text: string, spec: SnippetSpec): EditResult {
  const body = spec.body.replace(/\r?\n$/, '');
  if (body.trim() === '' || MARK_TEXT.test(body)) return manual(spec, 'The lines to insert are empty or contain a mark.');
  if (spec.present?.(text)) return { kind: 'already', why: `It is already in ${spec.file}.` };
  if (spec.anchor === null) return manual(spec, `The place for the lines was not found in ${spec.file}.`);
  const why = spec.why ?? `add the lines to ${spec.file}`;
  if (spec.inline) {
    if (spec.anchor < 0 || spec.anchor > text.length) return manual(spec, `The place for the lines was not found in ${spec.file}.`);
    const at = byteOffset(text, spec.anchor);
    return { kind: 'edit', splices: [{ start: at, end: at, text: body, why }] };
  }
  try {
    return { kind: 'edit', splices: [insertionAt(text, spec.anchor, body, why)] };
  } catch (error) {
    if (error instanceof SpliceError) return manual(spec, `The place for the lines in ${spec.file} is not a line of its own.`);
    throw error;
  }
}

/**
 * The edit that puts the lines of `spec.body` in the place of the whole lines `[range.start, range.end)` of `text` (an empty
 * `<dict/>` that becomes a `<dict>` with a key), with the line ending of the file. `already` when `present` says so.
 */
export function replaceRange(text: string, spec: SnippetSpec, range: { start: number; end: number }): EditResult {
  const body = spec.body.replace(/\r?\n$/, '');
  if (body.trim() === '' || MARK_TEXT.test(body)) return manual(spec, 'The lines to insert are empty or contain a mark.');
  if (spec.present?.(text)) return { kind: 'already', why: `It is already in ${spec.file}.` };
  if (range.start < 0 || range.end > text.length || range.end < range.start) return manual(spec, `The place for the lines was not found in ${spec.file}.`);
  const was = text.slice(range.start, range.end);
  const eol = neighborEol(text, range.start);
  const splice: Splice = {
    start: byteOffset(text, range.start),
    end: byteOffset(text, range.end),
    text: withEol(body, eol) + (was.endsWith('\n') ? eol : ''),
    why: spec.why ?? `replace the lines of ${spec.file}`,
  };
  return { kind: 'edit', splices: [splice] };
}
