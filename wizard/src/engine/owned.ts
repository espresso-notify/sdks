/**
 * The edits of the wizard, recognised from the code itself, with no comment to read: what `--undo` takes back and what a second
 * run reads as done. This is how the wizard of Sentry finds its own edits (the package name in an import, the call it wrapped, a
 * line of a Gradle file): one recogniser per item the wizard writes, each one reading the structure of its file (the AST for
 * JavaScript and TypeScript, the tags of a property list or a manifest, the lines of a Podfile or a Gradle file with their
 * comments set apart), so the same text inside a comment or a string is nothing. The engine keeps the registry; each platform
 * folder registers the recognisers of what it writes (`js/owned.ts`, `web/owned.ts`, `bare/owned.ts`).
 *
 * Each edit has a class. `distinctive` lines name Espresso Notify or are the exact guarded form only the wizard writes: `--undo`
 * removes them after the usual yes (or with `--yes`). `generic` lines are lines a person also writes by hand (the permission of
 * Android, the background mode of iOS, the push key, the dynamic frameworks of the Podfile, the classpath of google-services,
 * the import of FirebaseCore): nothing proves the wizard wrote them, so `--undo` asks with default no and, without an answer,
 * leaves them and lists them.
 */
import { byteOffset, type Splice } from './splice';

export type OwnedClass = 'distinctive' | 'generic';

export interface Owned {
  /** The item, named as the mark of 0.2.0 named it (`root-hook`, `android-permission`). */
  id: string;
  class: OwnedClass;
  /** Char range of what the wizard added (whole lines, or the exact text of an inline insertion). */
  start: number;
  end: number;
  /** What takes its place on removal (`<dict/>` for a dict left empty); nothing by default. */
  text?: string;
  /** The lines, for the report. */
  snippet: string;
}

export interface Recogniser {
  name: string;
  /** Whether the file at `rel` (from the app folder, with `/`) can hold what this recogniser finds. */
  applies(rel: string): boolean;
  find(text: string, rel: string): Owned[];
  /**
   * What is left of the wizard's items once `owned` is set apart: the same calls or imports written in another form (edited by
   * the person, or written by hand). `--undo` never removes them; it lists them as lines to remove by hand.
   */
  traces?(text: string, rel: string, owned: readonly Owned[]): Trace[];
}

/** A line that holds what the wizard writes, in a form the recognisers do not take as the wizard's. */
export interface Trace {
  /** 1-based line number. */
  line: number;
  /** The line, trimmed. */
  text: string;
}

const recognisers: Recogniser[] = [];

/** Adds a recogniser; the returned function takes it out again. */
export function registerRecogniser(recogniser: Recogniser): () => void {
  if (!recognisers.some((r) => r.name === recogniser.name)) recognisers.push(recogniser);
  return () => {
    const at = recognisers.indexOf(recogniser);
    if (at >= 0) recognisers.splice(at, 1);
  };
}

/** The edits of the wizard in the file at `rel`, by every recogniser that applies to it. */
export function recognise(rel: string, text: string): Owned[] {
  return recognisers.filter((r) => r.applies(rel)).flatMap((r) => r.find(text, rel));
}

/** The traces of the wizard's items in the file at `rel` that `owned` (what `recognise` found) does not cover. */
export function tracesIn(rel: string, text: string, owned: readonly Owned[]): Trace[] {
  return recognisers.filter((r) => r.applies(rel) && r.traces).flatMap((r) => r.traces!(text, rel, owned));
}

export const lineStartOf = (text: string, at: number): number => text.lastIndexOf('\n', at - 1) + 1;
export const lineEndOf = (text: string, at: number): number => {
  const newline = text.indexOf('\n', at);
  return newline < 0 ? text.length : newline + 1;
};

/** The whole lines that hold `[start, end)` and nothing else (blanks and a `;` aside); `null` when the lines hold more. */
export function wholeLines(text: string, start: number, end: number): { start: number; end: number } | null {
  const from = lineStartOf(text, start);
  if (text.slice(from, start).trim() !== '') return null;
  const to = lineEndOf(text, end);
  if (text.slice(end, to).replace(/[;\s]/g, '') !== '') return null;
  return { start: from, end: to };
}

export interface TextLine {
  /** The line without its line ending. */
  text: string;
  start: number;
  /** After the line ending. */
  end: number;
}

export function linesOf(text: string): TextLine[] {
  const lines: TextLine[] = [];
  let offset = 0;
  for (const raw of text.match(/[^\n]*\n|[^\n]+/g) ?? []) {
    lines.push({ text: raw.replace(/\r?\n$/, ''), start: offset, end: offset + raw.length });
    offset += raw.length;
  }
  return lines;
}

/** One whole line as an edit of class `generic`. */
export const genericLine = (id: string, line: TextLine): Owned => ({ id, class: 'generic', start: line.start, end: line.end, snippet: line.text.trim() });

/**
 * The byte splices that take the recognised edits out of `text`. A range that ends a text without a final line break takes the
 * break before it too (the wizard added both); a range inside another one is dropped.
 */
export function removal(text: string, owned: readonly Owned[], why = 'remove what the wizard added'): Splice[] {
  const sorted = [...owned].sort((a, b) => a.start - b.start || b.end - a.end);
  const splices: Splice[] = [];
  let reached = 0;
  for (const item of sorted) {
    if (item.start < reached) continue;
    let start = item.start;
    if (item.end === text.length && !text.endsWith('\n') && item.text === undefined && start > 0 && text[start - 1] === '\n') {
      start -= start > 1 && text[start - 2] === '\r' ? 2 : 1;
      if (start < reached) start = reached;
    }
    splices.push({ start: byteOffset(text, start), end: byteOffset(text, item.end), text: item.text ?? '', why: `${why} (${item.id})` });
    reached = item.end;
  }
  return splices;
}
