/**
 * The app delegate: React Native Firebase needs `FirebaseApp.configure()` (or `[FIRApp configure]`) when the app starts.
 * The call is guarded, because it aborts the launch when `GoogleService-Info.plist` is not in the app and the wizard cannot
 * make that file:
 *
 *     if Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist") != nil { FirebaseApp.configure() }
 *
 * Three shapes are known. Swift with a block body (the template of React Native 0.77 to 0.87): the guard is the first
 * statement of `didFinishLaunchingWithOptions`. Swift with a body of one expression and no `return` (0.88): a new method
 * `application(_:willFinishLaunchingWithOptions:)` carries the guard, so no line that exists changes; when the class has no `window`
 * property, `var window: UIWindow?` goes in the same block (React Native Firebase reads it at launch). Objective-C++ (0.76):
 * the guard is the first statement of the method. The import goes next to the other imports. Nothing marks the lines: the
 * configure call and the import in the code are what a second run and `--undo` read. A file that is not one of these gets a
 * step for the person with the lines to add, and no bytes.
 */
import { legacyDecision } from '../../engine/legacy-marks';
import { insertSnippet } from '../../engine/insert';
import type { EditResult, Splice } from '../../engine/splice';

export const IMPORT_TAG = 'appdelegate-import';
export const CONFIGURE_TAG = 'appdelegate-firebase';

export type Language = 'swift' | 'objc';

/** The language of an app delegate by the name of the file. */
export const languageOf = (file: string): Language | null => (/\.swift$/i.test(file) ? 'swift' : /\.(mm|m)$/i.test(file) ? 'objc' : null);

export const SWIFT = {
  import: 'import FirebaseCore',
  hasImport: /^[ \t]*(?:@testable[ \t]+)?import[ \t]+Firebase(?:Core)?[ \t]*$/m,
  anyImport: /^[ \t]*(?:@testable[ \t]+)?import[ \t]+\w/,
  configured: /\bFirebaseApp\s*\.\s*configure\s*\(/,
  open: 'if Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist") != nil {',
  call: 'FirebaseApp.configure()',
};
export const OBJC = {
  import: '#import <Firebase.h>',
  hasImport: /^[ \t]*(?:#[ \t]*(?:import|include)[ \t]*[<"]Firebase(?:\.h|Core\/)|@import[ \t]+Firebase)/m,
  anyImport: /^[ \t]*(?:#[ \t]*(?:import|include)[ \t]|@import[ \t])/,
  configured: /\[\s*FIRApp\s+configure/,
  open: 'if ([[NSBundle mainBundle] pathForResource:@"GoogleService-Info" ofType:@"plist"]) {',
  call: '[FIRApp configure];',
};

/**
 * `text` with every comment, string and character literal replaced by spaces (line breaks kept), so a brace or a keyword
 * found in the result is code. The result is as long as `text`, so an index means the same in both.
 */
export function mask(text: string, language: Language): string {
  const out = text.split('');
  const blank = (from: number, to: number): void => {
    for (let i = from; i < to; i += 1) if (out[i] !== '\n' && out[i] !== '\r') out[i] = ' ';
  };
  let at = 0;
  while (at < text.length) {
    const c = text[at];
    const next = text[at + 1];
    if (c === '/' && next === '/') {
      const end = text.indexOf('\n', at);
      const stop = end < 0 ? text.length : end;
      blank(at, stop);
      at = stop;
    } else if (c === '/' && next === '*') {
      let depth = 1;
      let i = at + 2;
      while (i < text.length && depth > 0) {
        if (text[i] === '/' && text[i + 1] === '*' && language === 'swift') {
          depth += 1;
          i += 2;
        } else if (text[i] === '*' && text[i + 1] === '/') {
          depth -= 1;
          i += 2;
        } else i += 1;
      }
      blank(at, i);
      at = i;
    } else if (language === 'swift' && text.startsWith('"""', at)) {
      const end = text.indexOf('"""', at + 3);
      const stop = end < 0 ? text.length : end + 3;
      blank(at, stop);
      at = stop;
    } else if (c === '"' || (language === 'objc' && c === "'")) {
      let i = at + 1;
      while (i < text.length && text[i] !== c && text[i] !== '\n') i += text[i] === '\\' ? 2 : 1;
      blank(at, Math.min(i + 1, text.length));
      at = Math.min(i + 1, text.length);
    } else at += 1;
  }
  return out.join('');
}

const lineStartOf = (text: string, at: number): number => text.lastIndexOf('\n', at - 1) + 1;
const lineEndAfter = (text: string, at: number): number => {
  const newline = text.indexOf('\n', at);
  return newline < 0 ? text.length : newline + 1;
};
const indentAt = (text: string, at: number): string => /^[ \t]*/.exec(text.slice(lineStartOf(text, at)))![0];

/** The index of the `}` that closes the `{` at `open`; `-1` when the braces do not pair up. */
function closeOf(masked: string, open: number): number {
  let depth = 0;
  for (let i = open; i < masked.length; i += 1) {
    if (masked[i] === '{') depth += 1;
    else if (masked[i] === '}') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

export function snippetFor(language: Language): string {
  const k = language === 'swift' ? SWIFT : OBJC;
  return [k.import, '', k.open, `  ${k.call}`, '}'].join('\n');
}

const manual = (file: string, language: Language, why: string): EditResult => ({ kind: 'manual', why: `${file}: ${why}`, snippet: snippetFor(language), file });

/** The result of two blocks that go in together: both or none. */
function together(file: string, language: Language, parts: EditResult[]): EditResult {
  const bad = parts.find((part) => part.kind === 'manual');
  if (bad && bad.kind === 'manual') return { ...bad, snippet: snippetFor(language) };
  const splices: Splice[] = parts.flatMap((part) => (part.kind === 'edit' ? part.splices : []));
  if (splices.length > 0) return { kind: 'edit', splices };
  return { kind: 'already', why: `${file} already starts Firebase.` };
}

/**
 * The edit that starts Firebase, guarded, in an app delegate. `already` when a configure call is there (with the reason
 * written out when it is not guarded, because that call aborts the launch without the plist).
 */
export function planAppDelegate(text: string, file: string): EditResult {
  const language = languageOf(file);
  if (!language) return { kind: 'manual', why: `${file} is not an app delegate the wizard knows (Swift or Objective-C).`, snippet: snippetFor('swift'), file };
  const k = language === 'swift' ? SWIFT : OBJC;
  const legacy = legacyDecision(text, { label: file, comment: '//', names: ['firebase-import', 'firebase-configure'], tags: [IMPORT_TAG, CONFIGURE_TAG], snippet: snippetFor(language) });
  if (legacy) return legacy;
  const masked = mask(text, language);

  const configure = k.configured.exec(masked);
  if (configure) {
    const guarded = /\b(?:if|guard)\b[^\n{]*GoogleService-Info/.test(text.slice(Math.max(0, configure.index - 400), configure.index));
    return {
      kind: 'already',
      why: guarded
        ? `${file} already starts Firebase.`
        : `${file} calls ${k.call.replace(/;$/, '')} without checking that GoogleService-Info.plist is in the app, so the app aborts at launch until you add the file.`,
    };
  }

  const found = /\bdidFinishLaunchingWithOptions\b/.exec(masked);
  if (!found) return manual(file, language, 'there is no `didFinishLaunchingWithOptions` method to start Firebase in');
  const signatureStart = language === 'swift' ? masked.lastIndexOf('func', found.index) : masked.lastIndexOf('-', found.index);
  const head = signatureStart >= 0 ? masked.slice(signatureStart, found.index) : '';
  const looksRight = language === 'swift' ? /^func\s+application\s*\(/.test(head) : /^-\s*\(\s*BOOL\s*\)\s*application\s*:/.test(head);
  if (!looksRight || /[{};]/.test(head)) return manual(file, language, 'the signature of `didFinishLaunchingWithOptions` is not in the usual form');
  const open = masked.indexOf('{', found.index);
  const between = open < 0 ? '' : masked.slice(found.index, open);
  if (open < 0 || between.includes(';') || between.includes('}')) return manual(file, language, 'the body of `didFinishLaunchingWithOptions` was not found');
  const close = closeOf(masked, open);
  if (close < 0) return manual(file, language, 'the braces of the file do not pair up');

  // the lines of the body that hold code, as (start of line, text)
  const bodyLines: { start: number; text: string }[] = [];
  let cursor = open + 1;
  while (cursor < close) {
    const end = Math.min(lineEndAfter(masked, cursor), close);
    const raw = masked.slice(cursor, end);
    if (raw.trim() !== '') bodyLines.push({ start: cursor, text: raw.replace(/\r?\n$/, '') });
    cursor = lineEndAfter(masked, cursor);
  }
  if (masked.slice(open + 1, lineEndAfter(masked, open)).trim() !== '') {
    return manual(file, language, 'the body of `didFinishLaunchingWithOptions` has code on the line of its opening brace');
  }
  if (bodyLines.length === 0) return manual(file, language, 'the body of `didFinishLaunchingWithOptions` is empty');

  const signatureIndent = indentAt(text, signatureStart);
  const first = bodyLines[0];
  const bodyIndent = /^[ \t]*/.exec(first.text)![0];
  const unit = bodyIndent.startsWith(signatureIndent) && bodyIndent.length > signatureIndent.length ? bodyIndent.slice(signatureIndent.length) : '  ';
  const hasReturn = /(?:^|[\s;{}])return\b/.test(masked.slice(open + 1, close));

  const guard = (indent: string): string => [`${indent}${k.open}`, `${indent}${unit}${k.call}`, `${indent}}`].join('\n');

  // the import, next to the others
  let importPart: EditResult = { kind: 'already', why: 'the import is there' };
  const textLines = text.split('\n');
  const noBom = (line: string): string => line.replace(/^\uFEFF/, '');
  const importThere = masked.split('\n').some((line, i) => k.anyImport.test(noBom(line)) && k.hasImport.test(noBom(textLines[i])));
  if (!importThere) {
    const lines = masked.split('\n');
    let last = -1;
    let offset = 0;
    let depth = 0;
    for (let i = 0; i < lines.length; i += 1) {
      const line = noBom(lines[i].replace(/\r$/, ''));
      if (depth === 0 && k.anyImport.test(line)) last = offset + lines[i].length + 1;
      for (const c of line) depth += c === '{' ? 1 : c === '}' ? -1 : 0;
      offset += lines[i].length + 1;
    }
    if (last < 0 || last > text.length) return manual(file, language, 'the file has no import to put the Firebase import next to');
    importPart = insertSnippet(text, { file, anchor: last, body: k.import, why: 'import Firebase' });
  }

  if (language === 'swift' && bodyLines.length === 1 && !/^\s*return\b/.test(bodyLines[0].text)) {
    // form B: a body of one expression; the guard goes in a method of its own after this one
    const after = lineEndAfter(text, close);
    if (!/^[ \t]*\r?\n?$/.test(text.slice(close + 1, after))) return manual(file, language, 'the method `didFinishLaunchingWithOptions` shares its last line with other code');
    // The template of 0.88 has scenes and no `window` property; React Native Firebase messaging reads `delegate.window` at launch and the
    // app closes without it. The property goes in with the method, so --undo takes it out with the rest.
    const hasWindow = /\b(?:var|let)\s+window\b/.test(masked);
    const method = [
      '',
      ...(hasWindow ? [] : [`${signatureIndent}var window: UIWindow?`, '']),
      `${signatureIndent}func application(`,
      `${signatureIndent}${unit}_ application: UIApplication,`,
      `${signatureIndent}${unit}willFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil`,
      `${signatureIndent}) -> Bool {`,
      guard(`${signatureIndent}${unit}`),
      `${signatureIndent}${unit}return true`,
      `${signatureIndent}}`,
    ].join('\n');
    const block = insertSnippet(text, { file, anchor: after, body: method, why: 'start Firebase, guarded, before launch' });
    return together(file, language, [importPart, block]);
  }
  if (language === 'swift' && !hasReturn) return manual(file, language, 'the body of `didFinishLaunchingWithOptions` is not in a form the wizard knows');

  const block = insertSnippet(text, { file, anchor: first.start, body: guard(bodyIndent), why: 'start Firebase, guarded, at launch' });
  return together(file, language, [importPart, block]);
}
