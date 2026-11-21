/**
 * The identity values of the app (`ios.bundleIdentifier`, `android.package`, `ios.googleServicesFile`,
 * `android.googleServicesFile`, `extra.eas.projectId`) in an Expo config written as code (WAC-18, WAC-19, D-270). The file is
 * read with `@babel/parser` only, through the locator of the plugins (`locate`): every object Expo may get is looked at.
 *
 * What a path holds in one object:
 * - `value`: a string written in the file (the wizard never writes over it, and compares it in the check lines);
 * - `present`: any other expression (`process.env.X`, a call): it exists, so nothing is asked or written;
 * - `json`: the key is not written and the object spreads the `config` Expo fills from `app.json`: `app.json` decides;
 * - `absent`: the key is not written and nothing else can bring it: the wizard may add it, with the value the person gave or
 *   the file it found, never an invented one;
 * - `unknown`: another spread could bring it, or the member is not an object written in the file: nothing is done.
 *
 * The edit adds members after the last member of the object (so a spread before it cannot replace them), copying the quote,
 * the indentation and the line endings of the file; a nested object the wizard creates spreads the matching part of `config`
 * (`ios: { ...config.ios, bundleIdentifier: '...' }`) when the object spreads `config`, so nothing app.json holds is lost.
 */
import type * as t from '@babel/types';
import {
  bindingsOf,
  eolOf,
  indentAt,
  keyName,
  lineEnd,
  literal,
  locate,
  parseCodeConfig,
  quoteOf,
  restIsBlank,
  startsLine,
  unitOf,
  unwrap,
  type Bindings,
  type CharEdit,
  type Scope,
} from './app-config-plugin';

export type CodeValue = { kind: 'value'; value: string } | { kind: 'present' } | { kind: 'json' } | { kind: 'absent' } | { kind: 'unknown' };

export interface CodeSet {
  path: string[];
  value: string;
}

/** Where a missing value goes: the deepest object of the path the file writes, and the rest of the path. */
interface Hole {
  object: t.ObjectExpression;
  rest: string[];
  /** The source of the part of `config` that fills `object` (`config`, `config.ios`), when `object` spreads it. */
  spread: string | null;
}

type Found = { value: CodeValue; hole?: Hole };

/** The text of a spread argument, for comparison (`config?.ios` and `config.ios` are the same part). */
const sourceOf = (text: string, node: t.Node): string => text.slice(node.start ?? 0, node.end ?? 0).replace(/\s+/g, '').replace(/\?\./g, '.');

function lastMember(object: t.ObjectExpression, key: string): t.ObjectProperty | t.ObjectMethod | null {
  for (let i = object.properties.length - 1; i >= 0; i -= 1) {
    const p = object.properties[i];
    if ((p.type === 'ObjectProperty' || p.type === 'ObjectMethod') && keyName(p) === key) return p;
  }
  return null;
}

function find(text: string, bindings: Bindings, object: t.ObjectExpression, path: string[], spread: string | null, hasJson: boolean): Found {
  const [key, ...rest] = path;
  const spreads = object.properties.filter((p): p is t.SpreadElement => p.type === 'SpreadElement');
  const member = lastMember(object, key);
  if (!member) {
    const fromConfig = spreads.filter((s) => spread !== null && sourceOf(text, s.argument) === spread);
    if (spreads.length > fromConfig.length) return { value: { kind: 'unknown' } };
    if (fromConfig.length > 0 && hasJson) return { value: { kind: 'json' } };
    return { value: { kind: 'absent' }, hole: { object, rest: path, spread: fromConfig.length > 0 ? spread : null } };
  }
  // a spread written after the member may replace it
  const index = object.properties.indexOf(member);
  if (spreads.some((s) => object.properties.indexOf(s) > index)) return { value: { kind: 'unknown' } };
  if (member.type === 'ObjectMethod') return { value: { kind: 'unknown' } };
  let value = unwrap(member.value as t.Node);
  if (rest.length === 0) {
    if (value && value.type === 'StringLiteral') return { value: value.value === '' ? { kind: 'absent' } : { kind: 'value', value: value.value } };
    if (value && value.type === 'TemplateLiteral' && value.expressions.length === 0) return { value: { kind: 'value', value: value.quasis[0]?.value.cooked ?? '' } };
    return { value: { kind: 'present' } };
  }
  if (value && value.type === 'Identifier' && bindings.values.has(value.name)) value = unwrap(bindings.values.get(value.name));
  if (!value || value.type !== 'ObjectExpression') return { value: { kind: 'unknown' } };
  return find(text, bindings, value, rest, spread === null ? null : `${spread}.${key}`, hasJson);
}

export interface CodeValues {
  /** What every object Expo may get holds at each path (joined: one `absent` makes the path absent, one `unknown` unknown). */
  read(path: string[]): CodeValue;
  /** The edits that write `sets` (the ones whose path is absent) on the text the values were read from. */
  edits(sets: CodeSet[]): CharEdit[];
}

/** The identity values of a code config; `null` when the file cannot be read or Expo's object cannot be reached in it. */
export function readCodeValues(text: string, name: string, hasJson: boolean): CodeValues | null {
  const program = parseCodeConfig(text, name);
  if (!program) return null;
  const located = locate(program, text, hasJson);
  if (!located.ok || located.objects.length === 0) return null;
  const bindings = bindingsOf(program);
  const configOf = (scope: Scope): string | null => {
    if (!scope.config) return null;
    const spread = scope.object.properties.find((p): p is t.SpreadElement => p.type === 'SpreadElement' && scope.config!.is(unwrap(p.argument) as t.Node));
    return spread ? sourceOf(text, spread.argument) : null;
  };
  const findAll = (path: string[]): Found[] => located.objects.map((scope) => find(text, bindings, scope.object, path, configOf(scope), hasJson));
  const read = (path: string[]): CodeValue => {
    const all = findAll(path).map((f) => f.value);
    if (all.some((v) => v.kind === 'unknown')) return { kind: 'unknown' };
    if (all.some((v) => v.kind === 'absent')) return { kind: 'absent' };
    if (all.every((v) => v.kind === 'json')) return { kind: 'json' };
    return all.find((v) => v.kind === 'value') ?? { kind: 'present' };
  };
  const quote = quoteOf(text, program, null);
  const unit = unitOf(text);
  const edits = (sets: CodeSet[]): CharEdit[] => {
    // the holes of every set, grouped by the object they go into
    const byObject = new Map<t.ObjectExpression, { spread: string | null; tree: Tree }>();
    for (const set of sets) {
      if (read(set.path).kind !== 'absent') continue;
      for (const found of findAll(set.path)) {
        if (!found.hole) continue;
        const { object, rest, spread } = found.hole;
        const entry = byObject.get(object) ?? { spread, tree: new Map() };
        byObject.set(object, entry);
        plant(entry.tree, rest, set.value);
      }
    }
    const out: CharEdit[] = [];
    for (const [object, { spread, tree }] of byObject) out.push(...addMembers(text, object, tree, spread, quote, unit));
    return out;
  };
  return { read, edits };
}

type Tree = Map<string, Tree | string>;

function plant(tree: Tree, path: string[], value: string): void {
  const [key, ...rest] = path;
  if (rest.length === 0) {
    tree.set(key, value);
    return;
  }
  let child = tree.get(key);
  if (!(child instanceof Map)) {
    child = new Map();
    tree.set(key, child);
  }
  plant(child, rest, value);
}

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/** The text of the members of `tree`, inline: `key: 'value'` and `key: { ...config.key, child: 'value' }`. */
function membersText(tree: Tree, spread: string | null, quote: string, quotedKeys: boolean): string[] {
  return [...tree].map(([key, value]) => {
    const keyText = quotedKeys || !IDENTIFIER.test(key) ? literal(key, quote) : key;
    if (typeof value === 'string') return `${keyText}: ${literal(value, quote)}`;
    const part = spread === null ? null : `${spread}${spread.split('.').length > 1 ? '?.' : '.'}${key}`;
    const inner = [...(part ? [`...${part}`] : []), ...membersText(value, part === null ? null : part.replace(/\?\./g, '.'), quote, quotedKeys)];
    return `${keyText}: { ${inner.join(', ')} }`;
  });
}

/** The members of `tree` added after the last member of `object` (one insertion). */
function addMembers(text: string, object: t.ObjectExpression, tree: Tree, spread: string | null, quote: string, unit: string): CharEdit[] {
  const props = object.properties;
  const quotedKeys = props.some((p) => (p.type === 'ObjectProperty' || p.type === 'ObjectMethod') && !p.computed && p.key.type === 'StringLiteral');
  const members = membersText(tree, spread, quote, quotedKeys);
  const open = object.start ?? 0;
  const close = (object.end ?? 0) - 1;
  const multiline = text.slice(open, close).includes('\n');
  if (props.length === 0) {
    if (multiline && restIsBlank(text, open + 1) && startsLine(text, close)) {
      const indent = `${indentAt(text, open)}${unit}`;
      const eol = eolOf(text, open);
      return [{ start: lineEnd(text, open + 1), end: lineEnd(text, open + 1), text: members.map((m) => `${eol}${indent}${m},`).join('') }];
    }
    return [{ start: open + 1, end: open + 1, text: ` ${members.join(', ')} ` }];
  }
  const last = props[props.length - 1];
  const lastEnd = last.end ?? 0;
  const comma = /^[ \t]*,/.exec(text.slice(lastEnd));
  const afterLast = comma ? lastEnd + comma[0].length : lastEnd;
  if (multiline && startsLine(text, last.start ?? 0) && restIsBlank(text, afterLast) && startsLine(text, close)) {
    const indent = indentAt(text, last.start ?? 0);
    const eol = eolOf(text, lastEnd);
    const edits: CharEdit[] = [];
    if (!comma) edits.push({ start: lastEnd, end: lastEnd, text: ',' });
    const at = lineEnd(text, afterLast);
    edits.push({ start: at, end: at, text: members.map((m, i) => `${eol}${indent}${m}${i < members.length - 1 || comma ? ',' : ''}`).join('') });
    return edits;
  }
  return [{ start: lastEnd, end: lastEnd, text: members.map((m) => `, ${m}`).join('') }];
}

/**
 * The insertions `second` (made on the text `first` produced) as insertions on the original text, joined with `first`. Both
 * lists only insert (`start === end`), as every edit of a code config does.
 */
export function composeInsertions(first: CharEdit[], second: CharEdit[]): CharEdit[] {
  const pieces = [...first].sort((a, b) => a.start - b.start).map((e) => ({ at: e.start, text: e.text }));
  for (const edit of [...second].sort((a, b) => b.start - a.start)) {
    const q = edit.start;
    let shift = 0;
    let placed = false;
    for (let i = 0; i < pieces.length; i += 1) {
      const start = pieces[i].at + shift;
      if (q <= start) {
        pieces.splice(i, 0, { at: q - shift, text: edit.text });
        placed = true;
        break;
      }
      if (q <= start + pieces[i].text.length) {
        pieces[i].text = pieces[i].text.slice(0, q - start) + edit.text + pieces[i].text.slice(q - start);
        placed = true;
        break;
      }
      shift += pieces[i].text.length;
    }
    if (!placed) pieces.push({ at: q - shift, text: edit.text });
  }
  return pieces.map((p) => ({ start: p.at, end: p.at, text: p.text }));
}
