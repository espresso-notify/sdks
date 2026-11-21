/**
 * What the native flows write (React Native without Expo, and an Expo app that keeps `ios/` and `android/`), recognised from the
 * structure of each file, never from a comment: the Podfile line, the Firebase import and the guarded start of Firebase in the
 * app delegate, the background mode of `Info.plist`, the push key of the entitlements (and the entitlements file the wizard
 * creates), the two Gradle edits and the permission of the manifest. Only files under the app's own `ios/` and `android/` count.
 */
import { registerCreated } from '../engine/created';
import { genericLine, linesOf, registerRecogniser, wholeLines, type Owned } from '../engine/owned';
import { PERMISSION, PERMISSION_LINE } from './android/manifest';
import { scan as scanGradle } from './android/gradle';
import { mask, OBJC, SWIFT } from './ios/appdelegate';
import { FRAMEWORKS_LINE } from './ios/podfile';
import { APS_KEY, BG_MODE, BG_MODES_KEY, entitlementsTemplate, parse as parseXml, readTopDict, type Element } from './ios/plist';

/** `use_frameworks! :linkage => :dynamic` in the Podfile, outside comments. */
export function ownedInPodfile(text: string): Owned[] {
  let block = false;
  const found: Owned[] = [];
  for (const line of linesOf(text)) {
    if (/^=begin\b/.test(line.text)) block = true;
    else if (/^=end\b/.test(line.text)) block = false;
    else if (!block && line.text.trim() === FRAMEWORKS_LINE) found.push(genericLine('podfile-frameworks', line));
  }
  return found;
}

/** The Firebase import (generic) and the guarded start of Firebase (distinctive) in an app delegate, Swift or Objective-C. */
export function ownedInAppDelegate(text: string, rel: string): Owned[] {
  const swift = /\.swift$/i.test(rel);
  const k = swift ? SWIFT : OBJC;
  const masked = linesOf(mask(text, swift ? 'swift' : 'objc'));
  const lines = linesOf(text);
  const code = (i: number): boolean => i < masked.length && masked[i].text.trim() !== '';
  const at = (i: number): string | null => (i >= 0 && i < lines.length ? lines[i].text.trim() : null);
  const found: Owned[] = [];
  const range = (from: number, to: number): Owned => ({
    id: 'appdelegate-firebase',
    class: 'distinctive',
    start: lines[from].start,
    end: lines[to].end,
    snippet: lines.slice(from, to + 1).map((l) => l.text.trim()).join('\n'),
  });
  const taken = new Set<number>();
  if (swift) {
    // The method the wizard adds when `didFinishLaunchingWithOptions` is one expression (React Native 0.88), with the
    // blank line before it and, when the class had none, the `window` property.
    const method = ['func application(', '_ application: UIApplication,', 'willFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil', ') -> Bool {', k.open, k.call, '}', 'return true', '}'];
    for (let i = 0; i < lines.length; i += 1) {
      if (!method.every((expected, j) => at(i + j) === expected && code(i + j))) continue;
      let from = i;
      if (at(i - 1) === '') from = i - 1;
      if (from === i - 1 && at(i - 2) === 'var window: UIWindow?' && code(i - 2) && at(i - 3) === '') from = i - 3;
      found.push(range(from, i + method.length - 1));
      for (let j = from; j < i + method.length; j += 1) taken.add(j);
    }
  }
  for (let i = 0; i < lines.length; i += 1) {
    if (taken.has(i)) continue;
    if (at(i) === k.open && code(i) && at(i + 1) === k.call && code(i + 1) && at(i + 2) === '}' && code(i + 2)) found.push(range(i, i + 2));
    else if (at(i) === k.import && code(i)) found.push(genericLine('appdelegate-import', lines[i]));
  }
  return found;
}

const elementLine = (text: string, element: Element): { start: number; end: number } | null => wholeLines(text, element.start, element.end);

/** `remote-notification` in `UIBackgroundModes` of `Info.plist`: the string, or the key and its array when that is all they hold. */
export function ownedInInfoPlist(text: string): Owned[] {
  const top = readTopDict(text);
  const entry = top?.entries.find((e) => e.key === BG_MODES_KEY);
  if (!entry || entry.value.name !== 'array') return [];
  const string = entry.value.children.find((child) => child.name === 'string' && child.text.trim() === BG_MODE);
  if (!string) return [];
  if (entry.value.children.length === 1) {
    const from = elementLine(text, entry.keyElement);
    const to = wholeLines(text, entry.value.start, entry.value.end);
    const between = text.slice(entry.keyElement.end, entry.value.start);
    const inner = text.slice(entry.value.openEnd, entry.value.closeStart ?? entry.value.end).split('\n').length === 3;
    if (from && to && between.trim() === '' && inner) return [{ id: 'plist-bg-modes', class: 'generic', start: from.start, end: to.end, snippet: `<key>${BG_MODES_KEY}</key> with <string>${BG_MODE}</string>` }];
  }
  const line = elementLine(text, string);
  return line ? [{ id: 'plist-bg-modes', class: 'generic', ...line, snippet: `<string>${BG_MODE}</string>` }] : [];
}

/** The push key of an entitlements file; a dict left with nothing becomes `<dict/>` again (WNM-14). */
export function ownedInEntitlements(text: string): Owned[] {
  const top = readTopDict(text);
  const entry = top?.entries.find((e) => e.key === APS_KEY);
  if (!top || !entry || entry.value.name !== 'string') return [];
  const key = elementLine(text, entry.keyElement);
  const value = elementLine(text, entry.value);
  if (!key || !value || key.end !== value.start) return [];
  const snippet = `<key>${APS_KEY}</key> with <string>${entry.value.text.trim()}</string>`;
  if (top.entries.length === 1) {
    const open = wholeLines(text, top.dict.start, top.dict.openEnd);
    const close = wholeLines(text, top.close, top.dict.end);
    if (open && close && open.end === key.start && value.end === close.start) {
      const indent = /^[ \t]*/.exec(text.slice(open.start))![0];
      const closing = text.slice(close.start, close.end);
      const eol = closing.endsWith('\r\n') ? '\r\n' : closing.endsWith('\n') ? '\n' : '';
      return [{ id: 'entitlements-aps', class: 'generic', start: open.start, end: close.end, text: `${indent}<dict/>${eol}`, snippet }];
    }
  }
  return [{ id: 'entitlements-aps', class: 'generic', start: key.start, end: value.end, snippet }];
}

/** The classpath of google-services in the Gradle file of the project, outside comments. */
export function ownedInGradleRoot(text: string): Owned[] {
  const code = linesOf(scanGradle(text).code);
  return linesOf(text).flatMap((line, i) => (/^classpath\((["'])com\.google\.gms:google-services:[\w.-]+\1\)$/.test(line.text.trim()) && code[i]?.text.trim() !== '' ? [genericLine('gradle-root', line)] : []));
}

/** The guarded `apply` of google-services in the app module (Groovy or Kotlin), outside comments. */
export function ownedInGradleApp(text: string): Owned[] {
  const code = linesOf(scanGradle(text).code);
  const lines = linesOf(text);
  const found: Owned[] = [];
  const applies = ["apply plugin: 'com.google.gms.google-services'", 'apply(plugin = "com.google.gms.google-services")'];
  for (let i = 0; i + 2 < lines.length; i += 1) {
    if (lines[i].text.trim() !== 'if (file("google-services.json").exists()) {' || code[i]?.text.trim() === '') continue;
    if (!applies.includes(lines[i + 1].text.trim()) || lines[i + 2].text.trim() !== '}') continue;
    found.push({ id: 'gradle-app', class: 'distinctive', start: lines[i].start, end: lines[i + 2].end, snippet: lines.slice(i, i + 3).map((l) => l.text.trim()).join('\n') });
  }
  return found;
}

/** `POST_NOTIFICATIONS` in an Android manifest, written as the wizard writes the line. */
export function ownedInManifest(text: string): Owned[] {
  const root = parseXml(text)?.find((element) => element.name === 'manifest');
  if (!root) return [];
  return root.children.flatMap((child) => {
    if (child.name !== 'uses-permission' || !text.slice(child.start, child.openEnd).includes(PERMISSION)) return [];
    const line = elementLine(text, child);
    return line && text.slice(line.start, line.end).trim() === PERMISSION_LINE ? [{ id: 'android-permission', class: 'generic' as const, ...line, snippet: PERMISSION_LINE }] : [];
  });
}

const name = (rel: string): string => rel.split('/').pop() ?? rel;
registerRecogniser({ name: 'podfile', applies: (rel) => rel === 'ios/Podfile', find: (text) => ownedInPodfile(text) });
registerRecogniser({ name: 'appdelegate', applies: (rel) => /^ios\//i.test(rel) && /^AppDelegate\.(?:swift|mm?)$/i.test(name(rel)), find: ownedInAppDelegate });
registerRecogniser({ name: 'info-plist', applies: (rel) => /^ios\//i.test(rel) && name(rel) === 'Info.plist', find: (text) => ownedInInfoPlist(text) });
registerRecogniser({ name: 'entitlements', applies: (rel) => /^ios\/.*\.entitlements$/i.test(rel), find: (text) => ownedInEntitlements(text) });
registerRecogniser({ name: 'gradle-root', applies: (rel) => /^android\/build\.gradle(?:\.kts)?$/i.test(rel), find: (text) => ownedInGradleRoot(text) });
registerRecogniser({ name: 'gradle-app', applies: (rel) => /^android\/[^/]+\/build\.gradle(?:\.kts)?$/i.test(rel), find: (text) => ownedInGradleApp(text) });
registerRecogniser({ name: 'manifest', applies: (rel) => /^android\/.*AndroidManifest\.xml$/i.test(rel), find: (text) => ownedInManifest(text) });

registerCreated({ id: 'entitlements', path: /^ios\/[^/]+\/[^/]+\.entitlements$/i, shared: true, matches: (text) => text === entitlementsTemplate() });
