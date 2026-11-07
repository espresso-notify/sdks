/**
 * The entry file of a bare React Native app (`index.js`): react-native-notify-kit keeps one handler for the events that reach
 * the app in the background, and it has to be registered before `AppRegistry.registerComponent`. The wizard writes whole
 * lines, each in a block of marks, found with Babel (`@babel/parser`, errors are not recovered from):
 *
 *   `bg-handler-import`  `import notifyKit from 'react-native-notify-kit'` after the last import
 *   `bg-handler`         `notifyKit.onBackgroundEvent(async () => {})` right before the line of `AppRegistry.registerComponent`
 *
 * A file that already registers a handler (in any shape) counts as done. A file where `AppRegistry.registerComponent` is
 * not one statement at the top level of the file gets a step for the person with the lines to add.
 */
import type * as t from '@babel/types';
import { listDir, type FsIo } from '../detect/fsutil';
import { findBlocks } from '../engine/marks';
import { mergeBlock, type BlockSpec } from '../engine/markers';
import type { EditResult, Splice } from '../engine/splice';
import { calleeName, calls, entryFile, importAnchor, isUnsafe, lineIndent, load, scopeOf, styleOf, type Style } from './root-component';

export const NOTIFY_KIT = 'react-native-notify-kit';
export const IMPORT_TAG = 'bg-handler-import';
export const CALL_TAG = 'bg-handler';
const LOCAL = 'notifyKit';
const COMMENT = '// Must run before AppRegistry.registerComponent: it handles the notifications that reach the app in the background.';

export interface BackgroundPlan {
  /** Absolute path of the entry file, when one was found. */
  file: string | null;
  rel: string;
  result: EditResult;
}

const importLine = (style: Style, local: string): string => `import ${local} from ${style.quote}${NOTIFY_KIT}${style.quote}${style.semi}`;
const callLine = (style: Style, local: string, indent = ''): string => `${indent}${local}.onBackgroundEvent(async () => {})${style.semi}`;

/** The lines the person adds when the wizard cannot. */
function snippetFor(style: Style, local = LOCAL): string {
  return [importLine(style, local), '', COMMENT, callLine(style, local), 'AppRegistry.registerComponent(...)'].join('\n');
}

const manualAt = (rel: string, file: string, why: string, style: Style, local = LOCAL): EditResult => ({
  kind: 'manual',
  why: `${rel}: ${why}. Add the import after your last import and the call right before \`AppRegistry.registerComponent\`.`,
  snippet: snippetFor(style, local),
  file,
});

/** The edit that registers the background handler in the text of one entry file; pure over the parsed source. */
export function planBackgroundInText(source: { file: string; rel: string; text: string; ast: t.File }): EditResult {
  const { file, rel, text, ast } = source;
  const program = ast.program;
  const style = styleOf(text, program);
  const marks = findBlocks(text, '//');
  const hasMark = (tag: string): boolean => marks.blocks.some((b) => b.tag === tag) || marks.malformed.some((p) => p.tag === tag);
  const inBlock = (node: t.Node): boolean => marks.blocks.some((b) => (node.start ?? 0) >= b.start && (node.end ?? 0) <= b.end);

  if (!hasMark(CALL_TAG)) {
    const handlers = calls(program, (callee) => callee.type === 'MemberExpression' && calleeName(callee) === 'onBackgroundEvent').filter((c) => !inBlock(c));
    if (handlers.length > 0) return { kind: 'already', why: `${rel} already registers a background handler.` };
  }

  const registrations = calls(program, (callee) => callee.type === 'MemberExpression' && calleeName(callee) === 'registerComponent');
  if (registrations.length !== 1) {
    return manualAt(rel, file, registrations.length === 0 ? 'there is no AppRegistry.registerComponent call' : 'AppRegistry.registerComponent is called more than once', style);
  }
  const statement = program.body.find((node): node is t.ExpressionStatement => node.type === 'ExpressionStatement' && (node.start ?? 0) <= (registrations[0].start ?? 0) && (node.end ?? 0) >= (registrations[0].end ?? 0));
  if (!statement) return manualAt(rel, file, 'AppRegistry.registerComponent is not a statement at the top level of the file', style);
  const statementStart = statement.start ?? 0;
  const lineBegin = text.lastIndexOf('\n', statementStart - 1) + 1;
  if (!/^[ \t]*$/.test(text.slice(lineBegin, statementStart))) return manualAt(rel, file, 'AppRegistry.registerComponent shares its line with other code', style);

  // The local name of the module: the default import the app has, else `notifyKit` (refused when something else owns the name).
  const scope = scopeOf(program);
  const existing = [...scope.imports.entries()].find(([, binding]) => binding.source === NOTIFY_KIT && binding.imported === 'default');
  let local = existing ? existing[0] : LOCAL;
  if (!existing && (scope.imports.has(LOCAL) || scope.declared.has(LOCAL))) {
    local = 'espressoNotifyKit';
    if (scope.imports.has(local) || scope.declared.has(local)) return manualAt(rel, file, `the names ${LOCAL} and ${local} are taken in this file`, style);
  }

  const needImport = !existing && !hasMark(IMPORT_TAG);
  const needCall = !hasMark(CALL_TAG);
  const indent = lineIndent(text, statementStart);
  const results: EditResult[] = [];
  if (needImport) {
    const anchor = importAnchor(text, program);
    if (isUnsafe(anchor)) return manualAt(rel, file, anchor.why, style, local);
    const spec: BlockSpec = { file: rel, tag: IMPORT_TAG, comment: '//', anchor, body: importLine(style, local) };
    results.push(mergeBlock(text, spec));
  }
  if (needCall) {
    const spec: BlockSpec = { file: rel, tag: CALL_TAG, comment: '//', anchor: lineBegin, body: `${indent}${COMMENT}\n${callLine(style, local, indent)}`, indent };
    results.push(mergeBlock(text, spec));
  }
  const manual = results.find((r) => r.kind === 'manual');
  if (manual) return manual;
  const splices: Splice[] = [];
  for (const r of results) if (r.kind === 'edit') splices.push(...r.splices);
  return splices.length > 0 ? { kind: 'edit', splices } : { kind: 'already', why: `The background handler is already registered in ${rel}.` };
}

/** Finds the entry file of the app in `root` and plans the registration of the background handler. */
export function planIndexBackground(io: FsIo, root: string): BackgroundPlan {
  const style: Style = { quote: "'", semi: ';' };
  const entry = entryFile(io, root);
  const fallback = (why: string, rel = 'index.js'): BackgroundPlan => ({ file: null, rel, result: manualAt(rel, rel, why, style) });
  if (!entry) return fallback('the entry file was not found');
  const rel = io.path.relative(root, entry).split(io.path.sep).join('/');
  const source = load(io, root, entry);
  if (isUnsafe(source)) return { file: entry, rel, result: manualAt(rel, entry, source.why, style) };
  void listDir;
  return { file: entry, rel, result: planBackgroundInText(source) };
}
