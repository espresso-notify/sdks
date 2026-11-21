/**
 * Values the wizard writes into a JSON Expo config (`ios.bundleIdentifier`, `android.package`, `extra.eas.projectId`,
 * `ios.googleServicesFile`): each one is a piece of text inserted where the member belongs, copying the layout around it, so
 * every other byte stays as the person wrote it. `EditChain` joins several insertions, made one after the other on the
 * text as it is by then, into splices against the original bytes.
 */
import { detectEol, jsonStyle, scanJson, type JsonNode } from '../engine/json-insert';
import { byteOffset, type Splice } from '../engine/splice';

/** A value to set; `path` is read from the `expo` member (or from the root when the file has no `expo` object). */
export interface JsonSet {
  path: string[];
  value: string;
  /** What the person calls it in the report. */
  label: string;
  /** `code`: the value goes into the config written as code (WAC-18), not into the JSON config. */
  target?: 'code';
}

type Loose = Record<string, unknown>;

const parseBody = (body: string): unknown => JSON.parse(body);
const lastLine = (space: string): string => space.slice(space.lastIndexOf('\n') + 1);

/** The text of `value` (nested objects of strings) written with the layout of the file. */
function valueText(value: unknown, indent: string, unit: string, eol: string, multi: boolean): string {
  if (typeof value === 'string') return JSON.stringify(value);
  const entries = Object.entries(value as Loose);
  if (!multi) return `{ ${entries.map(([k, v]) => `${JSON.stringify(k)}: ${valueText(v, indent, unit, eol, false)}`).join(', ')} }`;
  const inner = `${indent}${unit}`;
  return `{${eol}${entries.map(([k, v]) => `${inner}${JSON.stringify(k)}: ${valueText(v, inner, unit, eol, true)}`).join(`,${eol}`)}${eol}${indent}}`;
}

/** The nested object `{ a: { b: value } }` for the rest of a path. */
function nest(path: string[], value: string): unknown {
  return path.length === 0 ? value : { [path[0]]: nest(path.slice(1), value) };
}

/** `text` with `set` written in, or why it cannot be. */
export function setJsonValue(text: string, set: JsonSet): { text: string } | { problem: string } | { already: true } {
  const bom = text.startsWith('﻿') ? '﻿' : '';
  const body = text.slice(bom.length);
  let expected: unknown;
  let root: JsonNode;
  try {
    expected = parseBody(body);
    root = scanJson(body);
  } catch {
    return { problem: 'is not valid JSON' };
  }
  if (expected === null || typeof expected !== 'object' || Array.isArray(expected)) return { problem: 'does not hold a JSON object' };

  const only = (node: JsonNode, key: string): JsonNode['members'] => node.members.filter((member) => member.key === key);
  const wrappers = only(root, 'expo');
  if (wrappers.length > 1) return { problem: 'writes the key "expo" twice' };
  const rootObject = expected as Loose;
  const wrapped = wrappers.length === 1 && rootObject.expo !== null && typeof rootObject.expo === 'object' && !Array.isArray(rootObject.expo);
  if (wrappers.length === 1 && rootObject.expo !== null && !wrapped) return { problem: 'has an "expo" that is not an object' };
  let value: Loose = wrapped ? (rootObject.expo as Loose) : rootObject;
  let node: JsonNode = wrapped ? wrappers[0].value : root;

  let depth = 0;
  for (; depth < set.path.length; depth += 1) {
    const key = set.path[depth];
    const found = only(node, key);
    if (found.length > 1) return { problem: `writes the key "${key}" twice` };
    if (found.length === 0) break;
    const last = depth === set.path.length - 1;
    if (last) return { already: true };
    const next = value[key];
    if (next === null || typeof next !== 'object' || Array.isArray(next)) return { problem: `has a "${key}" that is not an object` };
    value = next as Loose;
    node = found[0].value;
  }

  const eol = detectEol(body);
  const unit = jsonStyle(text).indent;
  const key = set.path[depth];
  const fresh = nest(set.path.slice(depth + 1), set.value);
  let at: number;
  let insertion: string;
  if (node.members.length > 0) {
    const last = node.members[node.members.length - 1];
    const lead = body.slice(last.from, last.keyStart);
    const indent = lastLine(lead);
    const multi = lead.includes('\n');
    at = last.value.end;
    insertion = `,${multi ? eol + indent : lead}${JSON.stringify(key)}${last.between}${valueText(fresh, indent, unit, eol, multi)}`;
  } else {
    const inside = body.slice(node.start + 1, node.end - 1);
    const multi = inside.includes('\n');
    const indent = lastLine(inside) + unit;
    at = node.start + 1;
    insertion = multi ? `${eol}${indent}${JSON.stringify(key)}: ${valueText(fresh, indent, unit, eol, true)}` : `${JSON.stringify(key)}: ${valueText(fresh, indent, unit, eol, false)}`;
  }
  value[key] = fresh;
  const result = body.slice(0, at) + insertion + body.slice(at);
  try {
    if (JSON.stringify(JSON.parse(result)) !== JSON.stringify(expected)) throw new Error('differs');
  } catch {
    return { problem: 'has a layout the wizard cannot extend without risking a change to your values' };
  }
  return { text: bom + result };
}

/** Whether `set.path` already has a value in `text` (read the way `setJsonValue` reads it). */
export function hasJsonValue(text: string, path: string[]): boolean {
  try {
    const json = parseBody(text.replace(/^﻿/, '')) as Loose | null;
    if (json === null || typeof json !== 'object' || Array.isArray(json)) return false;
    let current: unknown = json.expo !== null && typeof json.expo === 'object' && !Array.isArray(json.expo) ? json.expo : json;
    for (const key of path) {
      if (current === null || typeof current !== 'object' || Array.isArray(current) || !(key in (current as Loose))) return false;
      current = (current as Loose)[key];
    }
    return current !== undefined && current !== null && current !== '';
  } catch {
    return false;
  }
}

/** The value at `path` when it is a string, else `undefined`. */
export function jsonString(text: string, path: string[]): string | undefined {
  try {
    const json = parseBody(text.replace(/^﻿/, '')) as Loose | null;
    if (json === null || typeof json !== 'object' || Array.isArray(json)) return undefined;
    let current: unknown = json.expo !== null && typeof json.expo === 'object' && !Array.isArray(json.expo) ? json.expo : json;
    for (const key of path) {
      if (current === null || typeof current !== 'object' || Array.isArray(current)) return undefined;
      current = (current as Loose)[key];
    }
    return typeof current === 'string' ? current : undefined;
  } catch {
    return undefined;
  }
}

/** Insertions made one after the other on the text as it is by then, as splices against the original text. */
export class EditChain {
  private pieces: { at: number; text: string }[] = [];
  private current: string;

  constructor(private readonly original: string) {
    this.current = original;
  }

  get text(): string {
    return this.current;
  }

  /** Replaces the current text by `next`, which is `current` with one piece of text inserted. */
  accept(next: string, why: string): void {
    void why;
    const before = this.current;
    let head = 0;
    const limit = Math.min(before.length, next.length);
    while (head < limit && before[head] === next[head]) head += 1;
    let tail = 0;
    while (tail < limit - head && before[before.length - 1 - tail] === next[next.length - 1 - tail]) tail += 1;
    const inserted = next.slice(head, next.length - tail);
    // `head` is an index in the current text; find where it sits in the original
    let shift = 0;
    let index = this.pieces.length;
    let merged = false;
    for (let i = 0; i < this.pieces.length; i += 1) {
      const piece = this.pieces[i];
      const start = piece.at + shift;
      if (head <= start) {
        index = i;
        break;
      }
      if (head <= start + piece.text.length) {
        piece.text = piece.text.slice(0, head - start) + inserted + piece.text.slice(head - start);
        merged = true;
        break;
      }
      shift += piece.text.length;
    }
    if (!merged) this.pieces.splice(index, 0, { at: head - shift, text: inserted });
    this.current = next;
  }

  /** The insertions as splices of the original bytes. */
  splices(why: string): Splice[] {
    return this.pieces.map((piece) => ({ start: byteOffset(this.original, piece.at), end: byteOffset(this.original, piece.at), text: piece.text, why }));
  }
}
