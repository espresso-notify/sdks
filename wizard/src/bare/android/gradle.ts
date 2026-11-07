/**
 * Gradle: React Native Firebase needs the `google-services` plugin. Two blocks of marks, written as a group (both or none):
 *
 *   `gradle-root`  `classpath("com.google.gms:google-services:<version>")` inside `buildscript { dependencies {` of the
 *                  `build.gradle` (or `build.gradle.kts`) of the `android` folder
 *   `gradle-app`   at the end of the app module, the plugin applied only when `google-services.json` is there, so the
 *                  app builds before the person has the file:
 *                  `if (file("google-services.json").exists()) { apply plugin: 'com.google.gms.google-services' }`
 *
 * Groovy and Kotlin DSL are both written. Comments and strings are masked before the structure is read, so a brace in a
 * string or a plugin named in a comment is nothing. A plugin the project already applies, in any form, counts as done. A file
 * whose anchor is not found gives a step for the person, and then no file of the group is written.
 */
import { legacyDecision } from '../../engine/legacy-marks';
import { mergeBlock } from '../../engine/markers';
import { findBlocks } from '../../engine/marks';
import type { EditResult } from '../../engine/splice';
import { GOOGLE_SERVICES_VERSION } from '../versions';

export const ROOT_TAG = 'gradle-root';
export const APP_TAG = 'gradle-app';

export type Dialect = 'groovy' | 'kotlin';
export const dialectOf = (file: string): Dialect => (/\.kts$/i.test(file) ? 'kotlin' : 'groovy');

export const classpathLine = (): string => `classpath("com.google.gms:google-services:${GOOGLE_SERVICES_VERSION}")`;

/** The lines (unindented, `unit` for the inner level) that apply the plugin once the Firebase file is in the module. */
export function appLines(dialect: Dialect, unit = '    '): string[] {
  const apply = dialect === 'kotlin' ? 'apply(plugin = "com.google.gms.google-services")' : "apply plugin: 'com.google.gms.google-services'";
  return ['if (file("google-services.json").exists()) {', `${unit}${apply}`, '}'];
}

interface Scanned {
  /** The text with the comments blanked (strings kept): where a plugin name is looked for. */
  code: string;
  /** The text with the comments and the content of the strings blanked: where the braces are counted. */
  masked: string;
}

/** Blanks comments and strings of Groovy or Kotlin. Both outputs are as long as `text`; line breaks are kept. */
export function scan(text: string): Scanned {
  const code = text.split('');
  const masked = text.split('');
  const blank = (arrays: string[][], from: number, to: number): void => {
    for (const array of arrays) for (let i = from; i < to; i += 1) if (array[i] !== '\n' && array[i] !== '\r') array[i] = ' ';
  };
  let at = 0;
  while (at < text.length) {
    const c = text[at];
    const next = text[at + 1];
    if (c === '/' && next === '/') {
      const end = text.indexOf('\n', at);
      const stop = end < 0 ? text.length : end;
      blank([code, masked], at, stop);
      at = stop;
    } else if (c === '/' && next === '*') {
      const end = text.indexOf('*/', at + 2);
      const stop = end < 0 ? text.length : end + 2;
      blank([code, masked], at, stop);
      at = stop;
    } else if ((c === '"' || c === "'") && text.startsWith(c.repeat(3), at)) {
      const end = text.indexOf(c.repeat(3), at + 3);
      const stop = end < 0 ? text.length : end + 3;
      blank([masked], at + 3, Math.max(at + 3, stop - 3));
      at = stop;
    } else if (c === '"' || c === "'") {
      let end = at + 1;
      while (end < text.length && text[end] !== c && text[end] !== '\n') end += text[end] === '\\' ? 2 : 1;
      const stop = Math.min(end, text.length);
      blank([masked], at + 1, stop);
      at = text[stop] === c ? stop + 1 : stop;
    } else {
      at += 1;
    }
  }
  return { code: code.join(''), masked: masked.join('') };
}

interface Line {
  text: string;
  start: number;
  /** Braces open before the line starts. */
  depth: number;
  /** Braces open after the line ends. */
  after: number;
}

function linesOf(masked: string): Line[] {
  const lines: Line[] = [];
  let start = 0;
  let depth = 0;
  for (const raw of masked.split('\n')) {
    const opens = (raw.match(/\{/g) ?? []).length;
    const closes = (raw.match(/\}/g) ?? []).length;
    lines.push({ text: raw.replace(/\r$/, ''), start, depth, after: depth + opens - closes });
    depth += opens - closes;
    start += raw.length + 1;
  }
  return lines;
}

const indentOf = (line: string): string => /^[ \t]*/.exec(line)![0];

/** One level of indentation: a tab when the file indents with tabs, else four spaces. */
const unitOf = (text: string): string => (/^\t/m.test(text) && !/^ {2,}\S/m.test(text) ? '\t' : '    ');

function manual(file: string, why: string, snippet: string): EditResult {
  return { kind: 'manual', why: `${file}: ${why}`, snippet, file };
}

const hasBlock = (text: string, tag: string): boolean => {
  const { blocks, malformed } = findBlocks(text, '//');
  return blocks.some((block) => block.tag === tag) || malformed.some((problem) => problem.tag === tag);
};

/** The edit for the Gradle file of the project (the `android` folder): the classpath of the plugin. */
export function planGradleRoot(text: string, file: string): EditResult {
  const snippet = classpathLine();
  const step = `Add \`${snippet}\` to the \`dependencies\` block inside \`buildscript\` in ${file}.`;
  const legacy = legacyDecision(text, { label: file, comment: '//', names: ['google-services'], tags: [ROOT_TAG], snippet });
  if (legacy) return legacy;
  const { code, masked } = scan(text);
  if (!hasBlock(text, ROOT_TAG) && /com\.google\.gms[:.]google-services/.test(code)) {
    return { kind: 'already', why: `${file} already has the google-services plugin.` };
  }
  const lines = linesOf(masked);
  const open = lines.findIndex((line) => line.depth === 0 && /^\s*buildscript\s*\{\s*$/.test(line.text));
  if (open < 0) return manual(file, `there is no top-level \`buildscript {\` block. ${step}`, snippet);
  const close = lines.findIndex((line, i) => i > open && line.after === 0);
  if (close < 0) return manual(file, `the braces of the \`buildscript\` block do not balance. ${step}`, snippet);
  const deps = lines.findIndex((line, i) => i > open && i < close && line.depth === 1 && line.after === 2 && /^\s*dependencies\s*\{\s*$/.test(line.text));
  if (deps < 0) return manual(file, `there is no multi-line \`dependencies {\` block inside \`buildscript\`. ${step}`, snippet);
  const next = lines[deps + 1];
  const inner = next && next.text.trim() !== '' && !next.text.trimStart().startsWith('}') ? indentOf(next.text) : `${indentOf(lines[deps].text)}${unitOf(text)}`;
  const anchor = next ? next.start : null;
  const merged = mergeBlock(text, { file, tag: ROOT_TAG, comment: '//', anchor, body: `${inner}${snippet}`, indent: inner });
  return merged.kind === 'manual' ? { ...merged, why: `${merged.why} ${step}`, snippet } : merged;
}

/** The edit for the app module: the guarded `apply` at the end of the file. */
export function planGradleApp(text: string, file: string): EditResult {
  const dialect = dialectOf(file);
  const unit = unitOf(text);
  const snippet = appLines(dialect, unit).join('\n');
  const step = `Add these lines at the end of ${file}:\n${snippet}`;
  const legacy = legacyDecision(text, { label: file, comment: '//', names: ['google-services'], tags: [APP_TAG], snippet });
  if (legacy) return legacy;
  const { code } = scan(text);
  if (!hasBlock(text, APP_TAG) && /com\.google\.gms\.google-services/.test(code)) {
    return { kind: 'already', why: `${file} already applies the google-services plugin.` };
  }
  if (!/com\.android\.application/.test(code)) {
    return manual(file, 'it is not an Android application module: there is no `com.android.application` plugin. If this is the app, ' + step, snippet);
  }
  const merged = mergeBlock(text, { file, tag: APP_TAG, comment: '//', anchor: text.length, body: appLines(dialect, unit).join('\n') });
  return merged.kind === 'manual' ? { ...merged, why: `${merged.why} ${step}`, snippet } : merged;
}

export interface GradlePlan {
  root: EditResult;
  app: EditResult;
}

/**
 * Both files as a group: when one of them is a step for the person, the other that would have been written becomes a step
 * too, with its own lines, so nothing is half done and the person gets both snippets.
 */
export function planGradle(root: { text: string; file: string }, app: { text: string; file: string }): GradlePlan {
  const plan: GradlePlan = { root: planGradleRoot(root.text, root.file), app: planGradleApp(app.text, app.file) };
  if (plan.root.kind !== 'manual' && plan.app.kind !== 'manual') return plan;
  const toManual = (result: EditResult, file: string, snippet: string): EditResult =>
    result.kind === 'edit' ? manual(file, 'it was left alone because the other Gradle file could not be changed, and the two go together.', snippet) : result;
  return {
    root: toManual(plan.root, root.file, classpathLine()),
    app: toManual(plan.app, app.file, appLines(dialectOf(app.file), unitOf(app.text)).join('\n')),
  };
}
