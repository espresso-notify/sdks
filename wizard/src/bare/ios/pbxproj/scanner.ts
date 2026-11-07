/**
 * A reader of `project.pbxproj`, the old-style property list that Xcode writes. It reads a subset of the format
 * (dictionaries, lists, quoted and unquoted strings, data, `/* *\/` and `//` comments) and answers where everything is: the
 * `[start, end)` range of each token, dictionary, entry and list item, in chars of the text. It never prints the file
 * again: an edit is a splice of text at one of those ranges, and every other byte stays the byte it was. Text that is not
 * a project (garbage, truncated, empty) raises a `PbxprojError`; nothing else is thrown.
 */

export type PbxprojErrorCode = 'Empty' | 'Truncated' | 'Garbage' | 'TooDeep' | 'NoObjects';

export class PbxprojError extends Error {
  constructor(
    readonly code: PbxprojErrorCode,
    message: string,
    /** Char index where the reader gave up. */
    readonly offset: number,
  ) {
    super(message);
    this.name = 'PbxprojError';
  }
}

export type TokenKind = 'space' | 'comment' | 'string' | 'quoted' | 'data' | 'punct';

export interface Token {
  kind: TokenKind;
  start: number;
  end: number;
}

/** How deep dictionaries and lists may nest; a real project stays below 12. */
export const MAX_DEPTH = 64;

const PUNCT = new Set(['{', '}', '(', ')', '=', ';', ',']);
const isSpace = (c: string): boolean => c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '﻿';

/** Splits the text into tokens that follow one another with no gap: joined, they are the text. */
export function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  let at = 0;
  while (at < text.length) {
    const c = text[at];
    const start = at;
    if (isSpace(c)) {
      while (at < text.length && isSpace(text[at])) at += 1;
      tokens.push({ kind: 'space', start, end: at });
    } else if (c === '/' && text[at + 1] === '*') {
      const close = text.indexOf('*/', at + 2);
      if (close < 0) throw new PbxprojError('Truncated', 'A comment is never closed.', start);
      at = close + 2;
      tokens.push({ kind: 'comment', start, end: at });
    } else if (c === '/' && text[at + 1] === '/') {
      while (at < text.length && text[at] !== '\n') at += 1;
      tokens.push({ kind: 'comment', start, end: at });
    } else if (c === '"') {
      at += 1;
      for (;;) {
        if (at >= text.length) throw new PbxprojError('Truncated', 'A quoted string is never closed.', start);
        if (text[at] === '\\') at += 2;
        else if (text[at] === '"') break;
        else at += 1;
      }
      at += 1;
      tokens.push({ kind: 'quoted', start, end: at });
    } else if (c === '<') {
      const close = text.indexOf('>', at + 1);
      if (close < 0) throw new PbxprojError('Truncated', 'A data value is never closed.', start);
      at = close + 1;
      tokens.push({ kind: 'data', start, end: at });
    } else if (PUNCT.has(c)) {
      at += 1;
      tokens.push({ kind: 'punct', start, end: at });
    } else {
      while (at < text.length) {
        const d = text[at];
        if (isSpace(d) || PUNCT.has(d) || d === '"' || d === '<' || (d === '/' && (text[at + 1] === '*' || text[at + 1] === '/'))) break;
        at += 1;
      }
      if (at === start) throw new PbxprojError('Garbage', `Unexpected character at ${start}.`, start);
      tokens.push({ kind: 'string', start, end: at });
    }
  }
  return tokens;
}

export interface StringNode {
  kind: 'string';
  start: number;
  end: number;
  /** The text with the quotes taken off and the escapes read. */
  value: string;
  quoted: boolean;
}
export interface ItemNode {
  /** From the value to the comma that follows it, when there is one (a comment after the comma is not included). */
  start: number;
  end: number;
  value: Node;
}
export interface ListNode {
  kind: 'list';
  /** The `(`. */
  start: number;
  /** After the `)`. */
  end: number;
  items: ItemNode[];
}
export interface EntryNode {
  key: string;
  /** The key, quotes included. */
  keyStart: number;
  keyEnd: number;
  /** From the key to the `;` that ends the entry (included). */
  start: number;
  end: number;
  value: Node;
}
export interface DictNode {
  kind: 'dict';
  /** The `{`. */
  start: number;
  /** After the `}`. */
  end: number;
  entries: EntryNode[];
}
export type Node = StringNode | ListNode | DictNode;

const unquote = (raw: string): string =>
  raw.slice(1, -1).replace(/\\(.)/gs, (_, c: string) => (c === 'n' ? '\n' : c === 't' ? '\t' : c === 'r' ? '\r' : c));

/** The tree of a text, with the ranges of everything in it. */
export function parseTree(text: string): DictNode {
  const tokens = tokenize(text).filter((token) => token.kind !== 'space' && token.kind !== 'comment');
  if (tokens.length === 0) throw new PbxprojError('Empty', 'The file has nothing in it.', 0);
  let next = 0;
  const peek = (): Token | undefined => tokens[next];
  const fail = (code: PbxprojErrorCode, why: string): never => {
    throw new PbxprojError(code, why, tokens[next]?.start ?? text.length);
  };
  const take = (): Token => {
    const token = tokens[next];
    if (!token) return fail('Truncated', 'The file ends inside a value.');
    next += 1;
    return token;
  };
  const isPunct = (token: Token | undefined, char: string): boolean => token?.kind === 'punct' && text[token.start] === char;
  const expect = (char: string): Token => {
    const token = take();
    if (!isPunct(token, char)) {
      next -= 1;
      return fail('Garbage', `Expected "${char}" at ${token.start}.`);
    }
    return token;
  };
  const key = (token: Token): StringNode => {
    if (token.kind !== 'string' && token.kind !== 'quoted') {
      next -= 1;
      return fail('Garbage', `Expected a name at ${token.start}.`);
    }
    return { kind: 'string', start: token.start, end: token.end, value: token.kind === 'quoted' ? unquote(text.slice(token.start, token.end)) : text.slice(token.start, token.end), quoted: token.kind === 'quoted' };
  };

  const value = (depth: number): Node => {
    if (depth > MAX_DEPTH) return fail('TooDeep', 'Dictionaries and lists nest too deep.');
    const token = take();
    if (isPunct(token, '{')) {
      const entries: EntryNode[] = [];
      for (;;) {
        const head = peek();
        if (!head) return fail('Truncated', 'The file ends inside a dictionary.');
        if (isPunct(head, '}')) break;
        const name = key(take());
        expect('=');
        const entryValue = value(depth + 1);
        const semicolon = expect(';');
        entries.push({ key: name.value, keyStart: name.start, keyEnd: name.end, start: name.start, end: semicolon.end, value: entryValue });
      }
      const close = take();
      return { kind: 'dict', start: token.start, end: close.end, entries };
    }
    if (isPunct(token, '(')) {
      const items: ItemNode[] = [];
      for (;;) {
        const head = peek();
        if (!head) return fail('Truncated', 'The file ends inside a list.');
        if (isPunct(head, ')')) break;
        const itemValue = value(depth + 1);
        let end = itemValue.end;
        if (isPunct(peek(), ',')) end = take().end;
        else if (!isPunct(peek(), ')')) return fail('Garbage', `Expected "," or ")" at ${peek()?.start ?? text.length}.`);
        items.push({ start: itemValue.start, end, value: itemValue });
      }
      const close = take();
      return { kind: 'list', start: token.start, end: close.end, items };
    }
    if (token.kind === 'string' || token.kind === 'quoted') return key(token);
    if (token.kind === 'data') return { kind: 'string', start: token.start, end: token.end, value: text.slice(token.start, token.end), quoted: false };
    next -= 1;
    return fail('Garbage', `Unexpected "${text.slice(token.start, token.end)}" at ${token.start}.`);
  };

  if (!isPunct(peek(), '{')) return fail('Garbage', 'A project starts with "{".');
  const root = value(0) as DictNode;
  if (next < tokens.length) return fail('Garbage', `There is text after the end of the project, at ${tokens[next].start}.`);
  return root;
}

export const entryOf = (dict: DictNode, name: string): EntryNode | undefined => dict.entries.find((entry) => entry.key === name);

export const stringOf = (node: Node | undefined): string | undefined => (node?.kind === 'string' ? node.value : undefined);

/** The strings of a list (ids, usually); anything that is not a string is skipped. */
export const stringsOf = (node: Node | undefined): string[] =>
  node?.kind === 'list' ? node.items.flatMap((item) => (item.value.kind === 'string' ? [item.value.value] : [])) : [];

export interface PbxObject {
  id: string;
  isa: string;
  /** The entry `<id> = { ... };` of the `objects` dictionary. */
  entry: EntryNode;
  dict: DictNode;
}

export interface Pbxproj {
  text: string;
  root: DictNode;
  /** The value of `objects`. */
  objects: DictNode;
  byId: Map<string, PbxObject>;
  /** The id in `rootObject`. */
  rootObject: string | undefined;
}

/** Reads a project: the tree and the objects by id. Throws `PbxprojError` and nothing else. */
export function scan(text: string): Pbxproj {
  const root = parseTree(text);
  const objects = entryOf(root, 'objects')?.value;
  if (objects?.kind !== 'dict') throw new PbxprojError('NoObjects', 'The project has no "objects" dictionary.', 0);
  const byId = new Map<string, PbxObject>();
  for (const entry of objects.entries) {
    if (entry.value.kind !== 'dict') continue;
    const isa = stringOf(entryOf(entry.value, 'isa')?.value);
    if (isa !== undefined) byId.set(entry.key, { id: entry.key, isa, entry, dict: entry.value });
  }
  return { text, root, objects, byId, rootObject: stringOf(entryOf(root, 'rootObject')?.value) };
}

/** The objects of a kind, in file order. */
export const objectsOf = (project: Pbxproj, isa: string): PbxObject[] => [...project.byId.values()].filter((object) => object.isa === isa);
