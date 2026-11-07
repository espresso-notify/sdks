/**
 * Byte insertions: the one way the wizard changes a file of the person. A `Splice` replaces the bytes `[start, end)` of
 * the original with `text` (`end === start` is a pure insertion); `applySplices` checks that the ranges do not cross and
 * that every byte outside them is the byte it was, and `diffFromSplices` shows the change as a unified diff. No library.
 */

export interface Splice {
  /** First byte replaced (the point of insertion when `end === start`). */
  start: number;
  /** First byte kept after the replaced range. */
  end: number;
  /** The text written there, encoded as UTF-8. */
  text: string;
  /** Why the wizard makes this change, for the report. */
  why: string;
}

/** What an edit function answers: the insertions to make, "it is already there", or a step the person does by hand. */
export type EditResult =
  | { kind: 'edit'; splices: Splice[] }
  | { kind: 'already'; why: string }
  | { kind: 'manual'; why: string; snippet: string; file: string };

export type SpliceErrorCode = 'OutOfRange' | 'Overlap' | 'Mismatch' | 'MidLine' | 'LoneCr';

export class SpliceError extends Error {
  constructor(
    readonly code: SpliceErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'SpliceError';
  }
}

export type Eol = '\n' | '\r\n';

/** The line ending a text uses: CRLF when it has more of them than bare LFs, else LF. */
export function detectEol(text: string): Eol {
  const crlf = (text.match(/\r\n/g) || []).length;
  const lf = (text.match(/\n/g) || []).length - crlf;
  return crlf > lf ? '\r\n' : '\n';
}

/** The length of the byte order mark at the top of `bytes`: 3 for UTF-8, else 0. */
export function bomLength(bytes: Uint8Array): number {
  return bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0;
}

/**
 * The line ending of the line an insertion at char `at` sits next to: the one that ends the line before `at` when `at`
 * starts a line, else the one that ends the line `at` is in, else the last one of the text, else the dominant one.
 */
export function neighborEol(text: string, at: number): Eol {
  const eolEndingAt = (newline: number): Eol => (newline > 0 && text[newline - 1] === '\r' ? '\r\n' : '\n');
  if (at > 0 && text[at - 1] === '\n') return eolEndingAt(at - 1);
  const next = text.indexOf('\n', at);
  if (next >= 0) return eolEndingAt(next);
  const previous = text.lastIndexOf('\n', at - 1);
  if (previous >= 0) return eolEndingAt(previous);
  return detectEol(text);
}

/** `text` with every line ending written as `eol`. */
export function withEol(text: string, eol: Eol): string {
  return text.replace(/\r?\n/g, eol);
}

/** The byte offset that char index `charIndex` of `text` sits at. */
export function byteOffset(text: string, charIndex: number): number {
  return Buffer.byteLength(text.slice(0, charIndex), 'utf8');
}

/**
 * The insertion of `block` (lines separated by `\n`) as whole lines at char `at` of `text`, written with the line ending
 * of the neighbor. `at` must start a line or be the end of the text; a position inside a line is refused. In a text that
 * does not end with a line break the block goes in as a line break plus the block, with no final break, so the text
 * still does not end with one. An `at` before the byte order mark moves after it.
 */
export function insertionAt(text: string, at: number, block: string, why: string): Splice {
  const floor = text.startsWith('﻿') ? 1 : 0;
  const point = Math.max(at, floor);
  if (point > text.length) throw new SpliceError('OutOfRange', `The insertion point ${at} is past the end of the text.`);
  const eol = neighborEol(text, point);
  const lines = withEol(block, eol);
  const startsLine = point === floor || text[point - 1] === '\n';
  let inserted: string;
  if (startsLine) inserted = lines + eol;
  else if (point === text.length && text.endsWith('\r')) throw new SpliceError('LoneCr', 'The text ends with a bare carriage return: a line break added after it would join it into one.');
  else if (point === text.length) inserted = eol + lines;
  else throw new SpliceError('MidLine', 'A block goes in as whole lines, not inside a line.');
  const where = byteOffset(text, point);
  return { start: where, end: where, text: inserted, why };
}

const byteLength = (text: string): number => Buffer.byteLength(text, 'utf8');

/** The splices checked and in the order of the file; a pure insertion keeps its place among others at the same point. */
function ordered(original: Uint8Array, splices: readonly Splice[]): Splice[] {
  for (const s of splices) {
    if (!Number.isInteger(s.start) || !Number.isInteger(s.end) || s.start < 0 || s.end < s.start || s.end > original.length) {
      throw new SpliceError('OutOfRange', `The range ${s.start}-${s.end} is not inside the ${original.length} bytes of the file.`);
    }
  }
  const sorted = [...splices].sort((a, b) => a.start - b.start || a.end - b.end);
  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i].start < sorted[i - 1].end) {
      throw new SpliceError('Overlap', `The ranges ${sorted[i - 1].start}-${sorted[i - 1].end} and ${sorted[i].start}-${sorted[i].end} cross.`);
    }
  }
  return sorted;
}

/** Throws unless every byte of `result` outside the ranges is the byte `original` has there. */
export function verifySplices(original: Uint8Array, result: Uint8Array, splices: readonly Splice[]): void {
  const sorted = ordered(original, splices);
  let from = 0;
  let to = 0;
  const same = (a: number, b: number, length: number): boolean => {
    if (b + length > result.length) return false;
    for (let i = 0; i < length; i += 1) if (original[a + i] !== result[b + i]) return false;
    return true;
  };
  for (const s of sorted) {
    const gap = s.start - from;
    if (!same(from, to, gap)) throw new SpliceError('Mismatch', `The bytes before ${s.start} are not the ones the file had.`);
    to += gap + byteLength(s.text);
    from = s.end;
  }
  const tail = original.length - from;
  if (to + tail !== result.length || !same(from, to, tail)) {
    throw new SpliceError('Mismatch', 'The bytes after the last change are not the ones the file had.');
  }
}

/** `original` with the splices applied. Refuses ranges that cross and checks the bytes outside them afterwards. */
export function applySplices(original: Buffer, splices: readonly Splice[]): Buffer {
  const sorted = ordered(original, splices);
  const parts: Buffer[] = [];
  let from = 0;
  for (const s of sorted) {
    parts.push(original.subarray(from, s.start), Buffer.from(s.text, 'utf8'));
    from = s.end;
  }
  parts.push(original.subarray(from));
  const result = Buffer.concat(parts);
  verifySplices(original, result, sorted);
  return result;
}

const CONTEXT = 3;

/** The lines of a text, each with its line ending; the last one has none when the text does not end with a break. */
function linesOf(text: string): string[] {
  return text.match(/[^\n]*\n|[^\n]+/g) ?? [];
}

interface Change {
  /** Index of the first old line replaced. */
  from: number;
  removed: string[];
  added: string[];
}

/** The line-level changes the splices make, each one trimmed to the lines that really differ. */
function changesOf(oldText: string, original: Buffer, sorted: Splice[]): Change[] {
  const oldLines = linesOf(oldText);
  const starts: number[] = [];
  let offset = 0;
  for (const line of oldLines) {
    starts.push(offset);
    offset += line.length;
  }
  const charAt = (byte: number): number => original.subarray(0, byte).toString('utf8').length;
  const lineOf = (char: number): number => {
    let found = 0;
    for (let i = 0; i < starts.length; i += 1) if (starts[i] <= char) found = i;
    return char >= oldText.length && oldText.endsWith('\n') ? oldLines.length : found;
  };

  // each splice becomes a range of whole old lines; ranges that touch are merged
  const regions: { lo: number; hi: number; parts: { start: number; end: number; text: string }[] }[] = [];
  for (const s of sorted) {
    const start = charAt(s.start);
    const end = charAt(s.end);
    const lo = lineOf(start);
    const startsLine = start === 0 || oldText[start - 1] === '\n';
    let hi: number;
    if (start === end && startsLine && (s.text === '' || s.text.endsWith('\n'))) hi = lo;
    else hi = Math.min(oldLines.length, start === end ? lo + 1 : lineOf(end - 1) + 1);
    const last = regions[regions.length - 1];
    if (last && lo <= last.hi) {
      last.hi = Math.max(last.hi, hi);
      last.parts.push({ start, end, text: s.text });
    } else {
      regions.push({ lo, hi, parts: [{ start, end, text: s.text }] });
    }
  }

  const changes: Change[] = [];
  for (const region of regions) {
    const regionStart = region.lo < starts.length ? starts[region.lo] : oldText.length;
    const regionEnd = region.hi < starts.length ? starts[region.hi] : oldText.length;
    let newText = '';
    let at = regionStart;
    for (const part of region.parts) {
      newText += oldText.slice(at, part.start) + part.text;
      at = part.end;
    }
    newText += oldText.slice(at, regionEnd);
    const removed = oldLines.slice(region.lo, region.hi);
    const added = linesOf(newText);
    let head = 0;
    while (head < removed.length && head < added.length && removed[head] === added[head]) head += 1;
    let tail = 0;
    while (tail < removed.length - head && tail < added.length - head && removed[removed.length - 1 - tail] === added[added.length - 1 - tail]) tail += 1;
    if (head === removed.length && head === added.length) continue;
    changes.push({ from: region.lo + head, removed: removed.slice(head, removed.length - tail), added: added.slice(head, added.length - tail) });
  }
  return changes;
}

const NO_EOL = '\\ No newline at end of file';

/** One diff line: its marker, its text without the final break, and the note git adds when the line has no break. */
function shown(marker: ' ' | '-' | '+', line: string): string[] {
  const body = `${marker}${line.endsWith('\n') ? line.slice(0, -1) : line}`;
  return line.endsWith('\n') ? [body] : [body, NO_EOL];
}

/** The range of a hunk header the way git writes it: `3` for one line, `3,0` for none, `3,5` for more. */
const range = (start: number, count: number): string => (count === 1 ? `${start}` : `${start},${count}`);

/**
 * The unified diff (`a/` and `b/` headers, 3 lines of context) of `original` after the splices. Empty when nothing
 * changes. An insertion of whole lines gives only `+` lines.
 */
export function diffFromSplices(path: string, original: Buffer, splices: readonly Splice[]): string {
  const sorted = ordered(original, splices);
  const oldText = original.toString('utf8');
  const oldLines = linesOf(oldText);
  const changes = changesOf(oldText, original, sorted);
  if (changes.length === 0) return '';

  // changes whose contexts meet share a hunk
  const groups: Change[][] = [];
  for (const change of changes) {
    const group = groups[groups.length - 1];
    const previous = group?.[group.length - 1];
    if (group && previous && change.from - (previous.from + previous.removed.length) <= 2 * CONTEXT) group.push(change);
    else groups.push([change]);
  }

  const out = [`--- a/${path}`, `+++ b/${path}`];
  let shift = 0; // new lines minus old lines, before the group
  for (const group of groups) {
    const first = group[0];
    const last = group[group.length - 1];
    const begin = Math.max(0, first.from - CONTEXT);
    const finish = Math.min(oldLines.length, last.from + last.removed.length + CONTEXT);
    const body: string[] = [];
    let oldCount = 0;
    let newCount = 0;
    let cursor = begin;
    const context = (until: number): void => {
      for (; cursor < until; cursor += 1) {
        body.push(...shown(' ', oldLines[cursor]));
        oldCount += 1;
        newCount += 1;
      }
    };
    for (const change of group) {
      context(change.from);
      for (const line of change.removed) body.push(...shown('-', line));
      for (const line of change.added) body.push(...shown('+', line));
      oldCount += change.removed.length;
      newCount += change.added.length;
      cursor = change.from + change.removed.length;
    }
    context(finish);
    const oldStart = oldCount === 0 ? begin : begin + 1;
    const newStart = newCount === 0 ? begin + shift : begin + shift + 1;
    out.push(`@@ -${range(oldStart, oldCount)} +${range(newStart, newCount)} @@`, ...body);
    shift += group.reduce((sum, change) => sum + change.added.length - change.removed.length, 0);
  }
  return `${out.join('\n')}\n`;
}
