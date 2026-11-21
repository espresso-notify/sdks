/**
 * The two property lists the push capability needs: `remote-notification` in `UIBackgroundModes` of `Info.plist`, and the
 * `aps-environment` key of the entitlements file. Nothing is rebuilt: the file is read with a scan that tells the tags
 * apart from the comments, and the lines are inserted as text, with the indentation of the file, and nothing that marks them:
 * the key and the string in the file are what a second run and `--undo` read. A file the wizard creates (the entitlements)
 * holds a fixed model and nothing else, so `--undo` knows it by that exact content.
 */
import { insertSnippet, replaceRange } from '../../engine/insert';
import type { EditResult } from '../../engine/splice';

export const BG_MODE = 'remote-notification';
export const BG_MODES_KEY = 'UIBackgroundModes';
export const APS_KEY = 'aps-environment';
/** `development` is what Xcode writes first; a build for the store with automatic signing switches it to `production`. */
export const APS_VALUE = 'development';
export const BG_MODES_TAG = 'plist-bg-modes';
export const APS_TAG = 'entitlements-aps';

export interface Element {
  name: string;
  /** Char index of the `<` that opens it. */
  start: number;
  /** Char index after the `>` of the opening tag. */
  openEnd: number;
  /** Char index of the `<` of the closing tag; `null` for a self-closing element. */
  closeStart: number | null;
  /** Char index after the closing tag. */
  end: number;
  children: Element[];
  /** The text between the tags, for an element with no child. */
  text: string;
}

const TAG = /<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/y;

/** The element tree of an XML text, or `null` when the tags do not open and close in order. Comments, CDATA, processing instructions and the DOCTYPE are skipped, so a key written inside a comment is nothing. */
export function parse(text: string): Element[] | null {
  const root: Element = { name: '#root', start: 0, openEnd: 0, closeStart: null, end: text.length, children: [], text: '' };
  const stack: Element[] = [root];
  let at = 0;
  for (;;) {
    const lt = text.indexOf('<', at);
    if (lt < 0) break;
    const top = stack[stack.length - 1];
    const skip = (opener: string, closer: string): boolean => {
      if (!text.startsWith(opener, lt)) return false;
      const end = text.indexOf(closer, lt + opener.length);
      at = end < 0 ? -1 : end + closer.length;
      return true;
    };
    if (skip('<!--', '-->') || skip('<![CDATA[', ']]>') || skip('<?', '?>') || skip('<!', '>')) {
      if (at < 0) return null;
      continue;
    }
    TAG.lastIndex = lt;
    const tag = TAG.exec(text);
    if (!tag) return null;
    at = TAG.lastIndex;
    if (tag[1]) {
      if (stack.length < 2 || top.name !== tag[2]) return null;
      top.closeStart = lt;
      top.end = at;
      top.text = text.slice(top.openEnd, lt);
      stack.pop();
    } else {
      const element: Element = { name: tag[2], start: lt, openEnd: at, closeStart: null, end: at, children: [], text: '' };
      top.children.push(element);
      if (!tag[4]) stack.push(element);
    }
  }
  return stack.length === 1 ? root.children : null;
}

export interface Entry {
  key: string;
  keyElement: Element;
  value: Element;
}

/** The dictionary at the top of a property list and its `key`/value pairs; `null` when the file is not shaped like one. */
export function readTopDict(text: string): { dict: Element; /** Char index of the `<` of the closing tag. */ close: number; entries: Entry[] } | null {
  const tree = parse(text);
  const plist = tree?.find((element) => element.name === 'plist');
  const dict = plist?.children.length === 1 && plist.children[0].name === 'dict' ? plist.children[0] : null;
  if (!dict || dict.closeStart === null || dict.children.length % 2 !== 0) return null;
  const entries: Entry[] = [];
  for (let i = 0; i < dict.children.length; i += 2) {
    const keyElement = dict.children[i];
    if (keyElement.name !== 'key' || keyElement.closeStart === null) return null;
    entries.push({ key: keyElement.text.trim(), keyElement, value: dict.children[i + 1] });
  }
  return { dict, close: dict.closeStart, entries };
}

const lineStart = (text: string, at: number): number => text.lastIndexOf('\n', at - 1) + 1;
/** Whether only blanks sit between the start of the line and `at`. */
const startsItsLine = (text: string, at: number): boolean => /^[ \t]*$/.test(text.slice(lineStart(text, at), at));
const indentOfLine = (text: string, at: number): string => /^[ \t]*/.exec(text.slice(lineStart(text, at)))![0];

/** One level of indentation: the one the file uses between the `<dict>` and its first key, tabs or spaces. */
function unitOf(text: string, dict: Element, firstChild: Element | undefined): string {
  if (firstChild && startsItsLine(text, firstChild.start)) {
    const inner = indentOfLine(text, firstChild.start);
    const outer = startsItsLine(text, dict.start) ? indentOfLine(text, dict.start) : '';
    if (inner.startsWith(outer) && inner.length > outer.length) return inner.slice(outer.length);
  }
  return '\t';
}

const manual = (file: string, why: string, snippet: string): EditResult => ({ kind: 'manual', why, snippet, file });

function unexpected(file: string, snippet: string): EditResult {
  return manual(file, `${file} does not have the shape the wizard edits (a property list with one dictionary at the top, its closing tag on a line of its own).`, snippet);
}

/**
 * The edit that adds `remote-notification` to `UIBackgroundModes` of an `Info.plist`: the string inside the array that
 * is there, or the key with its array when the key is missing. `already` when the mode is there.
 */
export function planInfoPlist(text: string, file: string): EditResult {
  const snippet = [`<key>${BG_MODES_KEY}</key>`, '<array>', `\t<string>${BG_MODE}</string>`, '</array>'].join('\n');
  const top = readTopDict(text);
  if (!top) return unexpected(file, snippet);
  const { dict, close, entries } = top;
  const found = entries.find((entry) => entry.key === BG_MODES_KEY);

  if (found) {
    const array = found.value;
    if (array.name !== 'array') return manual(file, `${BG_MODES_KEY} in ${file} is not an array.`, `<string>${BG_MODE}</string>`);
    if (array.children.some((child) => child.name === 'string' && child.text.trim() === BG_MODE)) {
      return { kind: 'already', why: `${BG_MODES_KEY} in ${file} already has ${BG_MODE}.` };
    }
    if (array.closeStart === null || !startsItsLine(text, array.closeStart) || array.children.some((child) => child.name !== 'string')) {
      return manual(file, `${BG_MODES_KEY} in ${file} is not an array of strings with its closing tag on a line of its own.`, `<string>${BG_MODE}</string>`);
    }
    const first = array.children[0];
    const unit = unitOf(text, array, first);
    const indent = first && startsItsLine(text, first.start) ? indentOfLine(text, first.start) : `${indentOfLine(text, array.closeStart)}${unit}`;
    return insertSnippet(text, { file, anchor: lineStart(text, array.closeStart), body: `${indent}<string>${BG_MODE}</string>`, why: `add ${BG_MODE} to ${BG_MODES_KEY}` });
  }

  if (!startsItsLine(text, close)) return unexpected(file, snippet);
  const firstKey = dict.children[0];
  const unit = unitOf(text, dict, firstKey);
  const indent = firstKey && startsItsLine(text, firstKey.start) ? indentOfLine(text, firstKey.start) : `${indentOfLine(text, close)}${unit}`;
  const body = [`${indent}<key>${BG_MODES_KEY}</key>`, `${indent}<array>`, `${indent}${unit}<string>${BG_MODE}</string>`, `${indent}</array>`].join('\n');
  return insertSnippet(text, { file, anchor: lineStart(text, close), body, why: `add ${BG_MODES_KEY} with ${BG_MODE}` });
}

const ENTITLEMENTS_HEAD = ['<?xml version="1.0" encoding="UTF-8"?>', '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">'];
const ENTITLEMENTS_BODY = ['<plist version="1.0">', '<dict>', `\t<key>${APS_KEY}</key>`, `\t<string>${APS_VALUE}</string>`, '</dict>', '</plist>', ''];

/** The whole entitlements file the wizard creates when the target has none, as a person would write it. */
export function entitlementsTemplate(): string {
  return [...ENTITLEMENTS_HEAD, ...ENTITLEMENTS_BODY].join('\n');
}

/** The entitlements file the wizard creates when the target has none: the model, nothing that marks it. */
export function entitlementsContent(): string {
  return entitlementsTemplate();
}

/**
 * The edit for an entitlements file whose only content is an empty `<dict/>` (what `expo prebuild` writes): the line is replaced
 * by the whole `<dict>` with the key. `--undo` writes `<dict/>` back when the key is all the dict holds.
 */
function planEmptyEntitlements(text: string, file: string, snippet: string): EditResult | null {
  const plist = parse(text)?.find((element) => element.name === 'plist');
  const dict = plist?.children.length === 1 && plist.children[0].name === 'dict' ? plist.children[0] : null;
  if (!dict || dict.closeStart !== null) return null;
  const start = lineStart(text, dict.start);
  const newline = text.indexOf('\n', dict.start);
  const end = newline < 0 ? text.length : newline + 1;
  if (!/^[ \t]*<dict\s*\/>[ \t]*\r?\n?$/.test(text.slice(start, end))) return unexpected(file, snippet);
  const indent = indentOfLine(text, dict.start);
  const unit = indent || '\t';
  const body = [`${indent}<dict>`, `${indent}${unit}<key>${APS_KEY}</key>`, `${indent}${unit}<string>${APS_VALUE}</string>`, `${indent}</dict>`].join('\n');
  return replaceRange(text, { file, anchor: start, body, why: `add ${APS_KEY} to the empty dict` }, { start, end });
}

export interface EntitlementsPlan {
  /** The file does not exist: the splices are against an empty file. */
  create: boolean;
  result: EditResult;
}

/**
 * What the entitlements file needs. With no file (`text === null`) a new one is created from the fixed model; `dirNew` is
 * whether the wizard also creates its folder. A file that is there receives `aps-environment` if it does not have the key.
 * `emptyDict` accepts the file `expo prebuild` writes (an empty `<dict/>`), which the lines then replace and `--undo` gives back.
 */
export function planEntitlements(text: string | null, file: string, dirNew = false, options: { emptyDict?: boolean } = {}): EntitlementsPlan {
  if (text === null) {
    void dirNew;
    return { create: true, result: { kind: 'edit', splices: [{ start: 0, end: 0, text: entitlementsContent(), why: 'create the entitlements file with the push capability' }] } };
  }
  const snippet = [`<key>${APS_KEY}</key>`, `<string>${APS_VALUE}</string>`].join('\n');
  const top = readTopDict(text);
  if (!top && options.emptyDict) {
    const empty = planEmptyEntitlements(text, file, snippet);
    if (empty) return { create: false, result: empty };
  }
  if (!top || !startsItsLine(text, top.close)) return { create: false, result: unexpected(file, snippet) };
  if (top.entries.some((entry) => entry.key === APS_KEY)) {
    return { create: false, result: { kind: 'already', why: `${file} already has ${APS_KEY}.` } };
  }
  const { dict, close } = top;
  const firstKey = dict.children[0];
  const unit = unitOf(text, dict, firstKey);
  const indent = firstKey && startsItsLine(text, firstKey.start) ? indentOfLine(text, firstKey.start) : `${indentOfLine(text, close)}${unit}`;
  const body = [`${indent}<key>${APS_KEY}</key>`, `${indent}<string>${APS_VALUE}</string>`].join('\n');
  return { create: false, result: insertSnippet(text, { file, anchor: lineStart(text, close), body, why: `add ${APS_KEY}` }) };
}
