/**
 * Edits of the JSON of an Expo config (`app.json`, `app.config.json`) that touch one piece of text and nothing else, and
 * the exact inverse of the insertion. A port of the functions of `sdk/bin/setup.js` (same names, same behavior), plus
 * `removePluginFromJsonText`. JSON has no comment to carry a mark, so the text of the element is the mark.
 */
import * as nodePath from 'node:path';
import { byteOffset, detectEol, type EditResult, type Splice } from './splice';

export { detectEol } from './splice';

export const PLUGIN = '@espresso-notify/react-native';

type PathModule = { normalize(path: string): string };

/**
 * The major in a range that names one. `^53.0.0`, `57.x` and `53` do; `>=52 <58`, `>=53`, `latest`, `*`, `||` lists and
 * tags do not (the installed version decides, and until it is installed the wizard does not guess).
 */
export function majorFromRange(range: unknown): number | null {
  const match = /^[\^~=]?\s*v?(\d+)(?:\.(?:\d+|[xX*])){0,2}(?:-[\w.]+)?$/.exec(String(range || '').trim());
  return match ? parseInt(match[1], 10) : null;
}

/** JSON.parse that accepts a byte order mark, which Windows editors like to write at the top of a file. */
function parseJson(text: string): unknown {
  return JSON.parse(String(text).replace(/^﻿/, ''));
}

export interface JsonStyle {
  indent: string;
  newline: boolean;
  eol: '\n' | '\r\n';
  bom: string;
}

/** The indentation, the final newline, the line ending and the byte order mark of a JSON text, so the rewrite looks like the original. */
export function jsonStyle(text: string): JsonStyle {
  const body = text.replace(/^﻿/, '');
  const indent = /^([ \t]+)"/m.exec(body);
  return {
    indent: indent ? indent[1] : '  ',
    newline: /\n$/.test(body),
    eol: detectEol(body),
    bom: text.startsWith('﻿') ? '﻿' : '',
  };
}

/** The text of `json` written the way `style` says. */
export function formatJson(json: unknown, style: JsonStyle): string {
  const body = JSON.stringify(json, null, style.indent).replace(/\n/g, style.eol);
  return style.bom + body + (style.newline ? style.eol : '');
}

/**
 * Whether a `plugins` entry (a name or a `[name, options]` pair) is this plugin, however it is written: by its name, by
 * `.../app.plugin.js`, by `./node_modules/@espresso-notify/react-native/app.plugin.js`, with `/` or `\`. The comparison
 * is made on the normalized path, with the `path` module of the system the project is on.
 */
export function isEspressoPlugin(entry: unknown, pathModule: PathModule = nodePath): boolean {
  const specifier = Array.isArray(entry) ? entry[0] : entry;
  if (typeof specifier !== 'string' || !specifier.trim()) return false;
  let name = nodePath.posix.normalize(pathModule.normalize(specifier.trim()).replace(/\\/g, '/'));
  const modules = name.lastIndexOf('node_modules/');
  if (modules >= 0) name = name.slice(modules + 'node_modules/'.length);
  name = name.replace(/^\.\//, '').replace(/\/+$/, '').replace(/\/app\.plugin(?:\.js)?$/, '');
  return name === PLUGIN;
}

const specifierOf = (entry: unknown): unknown => (Array.isArray(entry) ? entry[0] : entry);

/**
 * Whether an entry of `plugins` counts as this plugin on `platform`. A spelling with a backslash is the plugin only on
 * Windows: Expo resolves it there and fails on macOS and Linux, where EAS Build runs.
 */
export function pluginCounts(entry: unknown, platform: string, pathModule: PathModule = nodePath): boolean {
  if (!isEspressoPlugin(entry, pathModule)) return false;
  return platform === 'win32' || !String(specifierOf(entry)).includes('\\');
}

/**
 * The name, as it is on disk, of the first of `wanted` that is a file of `entries`. The match ignores case, because macOS
 * and Windows do (`App.json` is `app.json` there) and the wizard must find the same file on every system.
 */
export function findFile(entries: { name: string; directory: boolean }[], wanted: string[]): string | undefined {
  for (const name of wanted) {
    const hit = entries.find((entry) => !entry.directory && entry.name === name) || entries.find((entry) => !entry.directory && entry.name.toLowerCase() === name);
    if (hit) return hit.name;
  }
  return undefined;
}

/** The name, as it is on disk, of the folder called `wanted` (ignoring case), if there is one. */
export function findFolder(entries: { name: string; directory: boolean }[], wanted: string): string | undefined {
  const hit = entries.find((entry) => entry.directory && entry.name.toLowerCase() === wanted);
  return hit ? hit.name : undefined;
}

/** `text` without comments and without commas before a closing bracket (what Expo reads as JSON5), strings left alone. */
export function relaxedJson(text: string): string {
  let stripped = '';
  for (let i = 0; i < text.length; ) {
    const c = text[i];
    if (c === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== '"') j += text[j] === '\\' ? 2 : 1;
      stripped += text.slice(i, j + 1);
      i = j + 1;
    } else if (c === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') i += 1;
    } else if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      stripped += ' ';
      i = end < 0 ? text.length : end + 2;
    } else {
      stripped += c;
      i += 1;
    }
  }
  let result = '';
  for (let i = 0; i < stripped.length; ) {
    const c = stripped[i];
    if (c === '"') {
      let j = i + 1;
      while (j < stripped.length && stripped[j] !== '"') j += stripped[j] === '\\' ? 2 : 1;
      result += stripped.slice(i, j + 1);
      i = j + 1;
    } else if (c === ',' && /^\s*[}\]]/.test(stripped.slice(i + 1))) {
      i += 1;
    } else {
      result += c;
      i += 1;
    }
  }
  return result;
}

/** True when `text` is not JSON but becomes JSON once its comments and trailing commas are taken out. */
export function isJson5Like(text: string): boolean {
  try {
    parseJson(relaxedJson(text));
    return true;
  } catch {
    return false;
  }
}

export interface JsonNode {
  type: 'object' | 'array' | 'value';
  start: number;
  end: number;
  members: { key: string; from: number; keyStart: number; keyEnd: number; value: JsonNode; between: string }[];
  elements: { from: number; value: JsonNode }[];
}

/**
 * Where the members of the objects and the elements of the arrays of a JSON text sit in it. The text has already been
 * accepted by `JSON.parse`, so this reads positions only and never checks syntax.
 */
export function scanJson(text: string): JsonNode {
  let i = 0;
  const skipSpace = (): void => {
    while (i < text.length && ' \t\r\n'.includes(text[i])) i += 1;
  };
  const skipString = (): void => {
    i += 1;
    while (i < text.length && text[i] !== '"') i += text[i] === '\\' ? 2 : 1;
    i += 1;
  };
  const readValue = (): JsonNode => {
    skipSpace();
    const start = i;
    const c = text[i];
    if (c === '{' || c === '[') {
      const type = c === '{' ? 'object' : 'array';
      const members: JsonNode['members'] = [];
      const elements: JsonNode['elements'] = [];
      i += 1;
      skipSpace();
      if (text[i] === (c === '{' ? '}' : ']')) {
        i += 1;
        return { type, start, end: i, members, elements };
      }
      i = start + 1;
      for (;;) {
        const from = i;
        skipSpace();
        if (c === '{') {
          const keyStart = i;
          skipString();
          const keyEnd = i;
          skipSpace();
          i += 1; // the colon
          const value = readValue();
          members.push({ key: JSON.parse(text.slice(keyStart, keyEnd)), from, keyStart, keyEnd, value, between: text.slice(keyEnd, value.start) });
        } else {
          const value = readValue();
          elements.push({ from, value });
        }
        skipSpace();
        const delimiter = text[i];
        i += 1;
        if (delimiter !== ',') return { type, start, end: i, members, elements };
      }
    }
    if (c === '"') skipString();
    else while (i < text.length && !' \t\r\n,]}'.includes(text[i])) i += 1;
    return { type: 'value', start, end: i, members: [], elements: [] };
  };
  return readValue();
}

type Scan = (body: string) => JsonNode;
type Loose = Record<string, unknown>;

/** The text after the last line break of `space`. */
const lastLine = (space: string): string => space.slice(space.lastIndexOf('\n') + 1);

/**
 * `text` (the JSON of an Expo config) with `name` added to the list of plugins, by inserting text at one place: every
 * other byte stays as the person wrote it (a `1.0`, a number above 2^53, a `é`, a repeated key, the line endings, the
 * indentation, the byte order mark). The new text copies the layout around it.
 *
 * It never re-serializes the file. When the place cannot be told without a doubt (the root is not an object, "expo" or
 * "plugins" has another shape or is written twice), or when the result parsed is not the original plus the plugin, it
 * returns `{ problem }` and the caller leaves the file alone.
 */
function insertPlugin(text: string, name: string, scan: Scan): { text: string } | { problem: string } {
  const bom = text.startsWith('﻿') ? '﻿' : '';
  const body = text.slice(bom.length);
  let expected: Loose;
  let root: JsonNode;
  try {
    expected = JSON.parse(body) as Loose;
    root = scan(body);
  } catch {
    return { problem: 'is not valid JSON' };
  }
  if (expected === null || typeof expected !== 'object') return { problem: 'does not hold a JSON object (it is a plain value)' };
  if (Array.isArray(expected)) return { problem: 'holds a JSON array, not an object' };

  const only = (node: JsonNode, key: string): JsonNode['members'] => node.members.filter((member) => member.key === key);
  const wrappers = only(root, 'expo');
  if (wrappers.length > 1) return { problem: 'writes the key "expo" twice' };
  // Expo reads `config.expo ?? config`: an "expo" that is present and is not null is the config, so it must be an object.
  const hasExpo = wrappers.length === 1 && expected.expo !== null;
  if (hasExpo && (typeof expected.expo !== 'object' || Array.isArray(expected.expo))) return { problem: 'has an "expo" that is not an object' };
  const wrapped = hasExpo;
  const target = (wrapped ? expected.expo : expected) as Loose;
  const node = wrapped ? wrappers[0].value : root;

  const lists = only(node, 'plugins');
  if (lists.length > 1) return { problem: 'writes the key "plugins" twice' };
  if (lists.length === 1 && !Array.isArray(target.plugins)) return { problem: 'has a "plugins" that is not a list' };

  const eol = detectEol(body);
  const unit = jsonStyle(text).indent;
  const quoted = JSON.stringify(name);
  let at: number;
  let insertion: string;
  if (lists.length === 1) {
    const list = lists[0].value;
    if (list.elements.length > 0) {
      const last = list.elements[list.elements.length - 1];
      const lead = body.slice(last.from, last.value.start);
      at = last.value.end;
      insertion = `,${list.elements.length === 1 && lead === '' ? ' ' : lead}${quoted}`;
    } else {
      const inside = body.slice(list.start + 1, list.end - 1);
      at = list.start + 1;
      insertion = inside.includes('\n') ? `${eol}${lastLine(inside)}${unit}${quoted}` : quoted;
    }
  } else if (node.members.length > 0) {
    const last = node.members[node.members.length - 1];
    const lead = body.slice(last.from, last.keyStart);
    const indent = lastLine(lead);
    const list = lead.includes('\n') ? `[${eol}${indent}${unit}${quoted}${eol}${indent}]` : `[${quoted}]`;
    at = last.value.end;
    insertion = `,${lead.includes('\n') ? eol + indent : lead}"plugins"${last.between}${list}`;
  } else {
    const inside = body.slice(node.start + 1, node.end - 1);
    const indent = lastLine(inside) + unit;
    at = node.start + 1;
    insertion = inside.includes('\n') ? `${eol}${indent}"plugins": [${eol}${indent}${unit}${quoted}${eol}${indent}]` : `"plugins": [${quoted}]`;
  }

  target.plugins = [...(Array.isArray(target.plugins) ? target.plugins : []), name];
  const result = body.slice(0, at) + insertion + body.slice(at);
  try {
    if (JSON.stringify(JSON.parse(result)) !== JSON.stringify(expected)) throw new Error('differs');
  } catch {
    return { problem: 'has a layout the wizard cannot extend without risking a change to your values' };
  }
  return { text: bom + result };
}

/**
 * `text` with every one of `names` added to the list of plugins, one insertion after the other (each one goes in right
 * after the previous one, so together they are still one piece of text); stops at the first one that cannot go in.
 */
export function addPluginsToJsonText(text: string, names: string[] = [PLUGIN], scan: Scan = scanJson): { text: string } | { problem: string } {
  let current = text;
  for (const name of names) {
    const step = insertPlugin(current, name, scan);
    if ('problem' in step) return step;
    current = step.text;
  }
  return { text: current };
}

/**
 * The edit that takes back what `addPluginsToJsonText` inserted: the element `"@espresso-notify/react-native"`, written
 * exactly so and without options, together with the separator that went in with it. The whole `plugins` member goes only
 * when it has the shape the insertion gives a key that was missing (the element alone in its list, the list closed at the
 * column of its key); that shape is also what a `plugins: []` the person had becomes, and the two cannot be told apart
 * (a known limit: git gives the `[]` back). Anything else in the file stays: another spelling, an entry with options, an
 * identical element in another place.
 */
export function removePluginFromJsonText(text: string, file = ''): EditResult {
  const manual = (why: string): EditResult => ({ kind: 'manual', why: `${file || 'The file'} ${why}`, snippet: JSON.stringify(PLUGIN), file });
  const bom = text.startsWith('﻿') ? '﻿' : '';
  const body = text.slice(bom.length);
  let parsed: Loose;
  let root: JsonNode;
  try {
    parsed = JSON.parse(body) as Loose;
    root = scanJson(body);
  } catch {
    return manual('is not valid JSON');
  }
  if (parsed === null || typeof parsed !== 'object') return manual('does not hold a JSON object (it is a plain value)');
  if (Array.isArray(parsed)) return manual('holds a JSON array, not an object');

  const wrappers = root.members.filter((member) => member.key === 'expo');
  if (wrappers.length > 1) return manual('writes the key "expo" twice');
  const wrapped = wrappers.length === 1 && parsed.expo !== null;
  if (wrapped && (typeof parsed.expo !== 'object' || Array.isArray(parsed.expo))) return manual('has an "expo" that is not an object');
  const node = wrapped ? wrappers[0].value : root;
  const target = (wrapped ? parsed.expo : parsed) as Loose;

  const members = node.members.filter((member) => member.key === 'plugins');
  if (members.length === 0) return { kind: 'already', why: 'The plugin is not listed.' };
  if (members.length > 1) return manual('writes the key "plugins" twice');
  if (!Array.isArray(target.plugins)) return manual('has a "plugins" that is not a list');
  const member = members[0];
  const list = member.value;

  const quoted = JSON.stringify(PLUGIN);
  let index = -1;
  list.elements.forEach((element, i) => {
    if (body.slice(element.value.start, element.value.end) === quoted) index = i;
  });
  if (index < 0) return { kind: 'already', why: 'The plugin is not listed in the way the wizard writes it.' };

  const count = list.elements.length;
  const lead = body.slice(member.from, member.keyStart);
  const listText = body.slice(list.start, list.end);
  const closing = /^\[\r?\n[ \t]*"[^"]*"\r?\n([ \t]*)\]$/.exec(listText);
  const createdShape =
    count === 1 &&
    (lead.includes('\n')
      ? closing !== null && listText.includes(quoted) && closing[1] === lastLine(lead)
      : listText === `[${quoted}]`);

  let from: number;
  let to: number;
  let wholeMember = false;
  if (createdShape) {
    wholeMember = true;
    const at = node.members.indexOf(member);
    if (at > 0) {
      from = node.members[at - 1].value.end;
      to = member.value.end;
    } else if (node.members.length === 1) {
      from = node.start + 1;
      to = member.value.end;
    } else {
      from = member.from;
      to = node.members[1].from;
    }
  } else if (count === 1) {
    from = list.start + 1;
    to = list.elements[0].value.end;
  } else if (index > 0) {
    from = list.elements[index - 1].value.end;
    to = list.elements[index].value.end;
  } else {
    from = list.elements[0].value.start;
    to = list.elements[1].value.start;
  }

  const expected = JSON.parse(body) as Loose;
  const expectedTarget = (wrapped ? expected.expo : expected) as Loose;
  if (wholeMember) delete expectedTarget.plugins;
  else (expectedTarget.plugins as unknown[]).splice(index, 1);
  const result = body.slice(0, from) + body.slice(to);
  try {
    if (JSON.stringify(JSON.parse(result)) !== JSON.stringify(expected)) throw new Error('differs');
  } catch {
    return manual('has a layout the wizard cannot shorten without risking a change to your values');
  }
  const splice: Splice = {
    start: byteOffset(text, bom.length + from),
    end: byteOffset(text, bom.length + to),
    text: '',
    why: wholeMember ? 'remove the "plugins" key the wizard added' : 'remove the plugin the wizard added',
  };
  return { kind: 'edit', splices: [splice] };
}

/** The one insertion that turns `before` into `after`, found from what the two texts share at the start and at the end. */
export function insertionBetween(before: string, after: string, why: string): Splice {
  let head = 0;
  const limit = Math.min(before.length, after.length);
  while (head < limit && before[head] === after[head]) head += 1;
  let tail = 0;
  while (tail < limit - head && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail += 1;
  const at = byteOffset(before, head);
  return { start: at, end: at, text: after.slice(head, after.length - tail), why };
}

/**
 * The edit that lists the plugins `names` in the JSON config `original` (the bytes of the file): one insertion and every
 * other byte as it was. A file that is not UTF-8, not JSON, has comments or a trailing comma (Expo reads them, the wizard
 * does not) or has a shape the insertion would have to guess gets `manual` and no bytes.
 */
export function insertPluginsIntoJsonBytes(original: Buffer, names: string[] = [PLUGIN], file = ''): EditResult {
  const snippet = names.map((name) => JSON.stringify(name)).join('\n');
  const manual = (why: string): EditResult => ({ kind: 'manual', why: `${file || 'The file'} ${why}`, snippet, file });
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(original);
  } catch {
    return manual('is not valid UTF-8 (an old Windows code page or UTF-16), so the wizard leaves it as it is');
  }
  const result = addPluginsToJsonText(text, names);
  if ('problem' in result) {
    if (result.problem === 'is not valid JSON' && isJson5Like(text)) {
      return manual('has comments or a trailing comma, which Expo accepts and the wizard does not read');
    }
    return manual(result.problem);
  }
  return { kind: 'edit', splices: [insertionBetween(text, result.text, `list ${names.join(', ')} in the plugins`)] };
}
