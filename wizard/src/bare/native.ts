/**
 * The native files of a React Native app (also an Expo app that versions `ios/` and `android/`): the plan of each edit, the
 * groups that are written all or none (SW2-05.8), and the items for the run. Edits that only work together form a group and,
 * when one member is a step for the person, the members that would have been written become steps too, each with its own
 * lines, so nothing is half done.
 *
 *   ios-push      `<App>.entitlements` (created, or the key added), the capability in `project.pbxproj`, `Info.plist`
 *   ios-firebase  `AppDelegate` (the guarded start of Firebase) and `GoogleService-Info.plist` in the Xcode target
 *   gradle        the classpath and the guarded plugin (planned in `android/gradle.ts`)
 *
 * `firebaseMajor: null` is an app that does not use React Native Firebase (Expo): no Podfile, no AppDelegate, no plist link.
 */
import { isDir, isFile, listDir, type FsIo } from '../detect/fsutil';
import type { EditResult } from '../engine/splice';
import type { PlanItem } from '../plan';
import { planGradle } from './android/gradle';
import { planManifest } from './android/manifest';
import { languageOf, planAppDelegate, snippetFor as appDelegateSnippet } from './ios/appdelegate';
import { entitlementsSnippet, planEntitlementsLink } from './ios/pbxproj/entitlements-edit';
import { GOOGLE_PLIST, plistSnippet, planGoogleServiceLink } from './ios/pbxproj/google-service-plist';
import { APS_KEY, APS_VALUE, BG_MODE, BG_MODES_KEY, planEntitlements, planInfoPlist } from './ios/plist';
import { planPodfile } from './ios/podfile';

/** One edit of the native files before the groups decide whether it is written. */
export interface Part {
  id: string;
  group?: string;
  file: string;
  label: string;
  create?: boolean;
  result: EditResult;
  /** What the person adds by hand when the part is left alone. */
  snippet: string;
}

export const relative = (io: FsIo, root: string, file: string): string => io.path.relative(root, file).split(io.path.sep).join('/');

/** A native file above this size is not edited (1 MB); the Xcode project, which can be large, has 8 MB. */
export const MAX_NATIVE_FILE_BYTES = 1024 * 1024;
export const MAX_PROJECT_FILE_BYTES = 8 * 1024 * 1024;

/** The text of a file as strict UTF-8, or why not. */
export function readUtf8(io: FsIo, file: string, limit = MAX_NATIVE_FILE_BYTES): { text: string } | { why: string } {
  let bytes: Buffer;
  try {
    if (io.fs.statSync(file).size > limit) return { why: `is larger than ${limit / (1024 * 1024)} MB, so the wizard did not edit it` };
    bytes = io.fs.readFileSync(file);
  } catch (error) {
    return { why: `could not be read (${(error as { code?: string }).code ?? (error as Error).message})` };
  }
  const text = bytes.toString('utf8');
  return Buffer.from(text, 'utf8').equals(bytes) ? { text } : { why: 'is not saved as UTF-8 text' };
}

const manual = (label: string, why: string, snippet: string): EditResult => ({ kind: 'manual', why: `${label}: ${why}`, snippet, file: label });

/** `ios/<Name>.xcodeproj` (not Pods), else the `name` of `app.json`. */
function findAppName(io: FsIo, root: string, iosEntries: { name: string; directory: boolean }[]): string | null {
  const projects = iosEntries
    .filter((entry) => entry.directory && entry.name.endsWith('.xcodeproj') && entry.name !== 'Pods.xcodeproj')
    .map((entry) => entry.name.slice(0, -'.xcodeproj'.length))
    .sort();
  if (projects.length > 0) return projects[0];
  const read = readUtf8(io, io.path.join(root, 'app.json'));
  if ('text' in read) {
    try {
      const name = (JSON.parse(read.text.replace(/^﻿/, '')) as { name?: unknown }).name;
      if (typeof name === 'string' && name.trim()) return name.trim();
    } catch {
      // not JSON
    }
  }
  return null;
}

/** `AppDelegate.swift`, `.mm` or `.m` in the folder named like the app, else the only one under `ios`. */
function findAppDelegate(io: FsIo, iosDir: string, entries: { name: string; directory: boolean }[], appName: string | null): string | null {
  const inFolder = (folder: string): string | null => {
    for (const name of ['AppDelegate.swift', 'AppDelegate.mm', 'AppDelegate.m']) {
      const file = io.path.join(iosDir, folder, name);
      if (isFile(io, file)) return file;
    }
    return null;
  };
  if (appName) {
    const named = inFolder(appName);
    if (named) return named;
  }
  const found = entries
    .filter((entry) => entry.directory && !/^(Pods|build|DerivedData)$/.test(entry.name) && !entry.name.endsWith('.xcodeproj') && !entry.name.endsWith('.xcworkspace'))
    .map((entry) => inFolder(entry.name))
    .filter((file): file is string => file !== null);
  return found.length === 1 ? found[0] : null;
}

/** A Gradle file of `dir`: the Groovy one, else the Kotlin DSL one. */
const findGradle = (io: FsIo, dir: string): string | null => ['build.gradle', 'build.gradle.kts'].map((name) => io.path.join(dir, name)).find((file) => isFile(io, file)) ?? null;

/** Group members are written all or none: when one is a step, the edits of the others become steps too. */
function allOrNone(parts: Part[]): Part[] {
  if (!parts.some((part) => part.result.kind === 'manual')) return parts;
  return parts.map((part) =>
    part.result.kind === 'edit' ? { ...part, result: manual(part.label, 'it was left alone because another change in its group could not be made, and they go together.', part.snippet) } : part,
  );
}

/** The parts as plan items: the edits of one file become one item (one write), the steps stay as they are. */
export function toItems(parts: Part[], order: string[]): PlanItem[] {
  const items: PlanItem[] = [];
  const byFile = new Map<string, PlanItem>();
  for (const part of parts) {
    // A file that has an item already says what it needs; a second "already" for the same file adds nothing.
    if (part.result.kind === 'already' && parts.some((other) => other !== part && other.file === part.file)) continue;
    if (part.result.kind === 'edit') {
      const known = byFile.get(part.file);
      if (known && known.result.kind === 'edit') {
        known.result = { kind: 'edit', splices: [...known.result.splices, ...part.result.splices] };
        continue;
      }
      const item: PlanItem = { id: part.id, group: part.group, file: part.file, label: part.label, create: part.create, result: part.result };
      byFile.set(part.file, item);
      items.push(item);
    } else {
      items.push({ id: part.id, group: part.group, file: part.file, label: part.label, result: part.result });
    }
  }
  return items.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}

export const ORDER = ['config-file', 'root-hook', 'bg-handler', 'ios-entitlements', 'ios-info-plist', 'ios-pbxproj', 'ios-appdelegate', 'ios-podfile', 'android-manifest', 'gradle-root', 'gradle-app'];

const INFO_SNIPPET = [`<key>${BG_MODES_KEY}</key>`, '<array>', `\t<string>${BG_MODE}</string>`, '</array>'].join('\n');
const ENTITLEMENTS_KEY_SNIPPET = [`<key>${APS_KEY}</key>`, `<string>${APS_VALUE}</string>`].join('\n');

/** The iOS parts, or one step when the project has no `ios` folder the wizard can read. */
export function planIos(io: FsIo, root: string, firebaseMajor: number | null, emptyDict = false): { parts: Part[]; pods: boolean } {
  const iosDir = io.path.join(root, 'ios');
  const entries = listDir(io, iosDir);
  const appName = findAppName(io, root, entries);
  const rel = (file: string): string => relative(io, root, file);
  const parts: Part[] = [];

  const pbxproj = appName ? io.path.join(iosDir, `${appName}.xcodeproj`, 'project.pbxproj') : null;
  const infoFile = appName ? io.path.join(iosDir, appName, 'Info.plist') : null;
  const delegateFile = findAppDelegate(io, iosDir, entries, appName);
  const podfile = io.path.join(iosDir, 'Podfile');

  // ios-push: entitlements file, the capability in the project, Info.plist
  const pushSnippet = appName ? entitlementsSnippet(appName) : 'In Xcode: add the Push Notifications capability and the Remote notifications background mode to your app target.';
  const pbxText = pbxproj ? readUtf8(io, pbxproj, MAX_PROJECT_FILE_BYTES) : { why: 'was not found' };
  const infoText = infoFile && isFile(io, infoFile) ? readUtf8(io, infoFile) : { why: 'was not found' };
  const pushParts: Part[] = [];
  let entitlementsFile: string | null = null;
  let pbxEdit: EditResult | null = null;
  if (!appName || !pbxproj || !('text' in pbxText)) {
    const label = pbxproj ? rel(pbxproj) : 'ios/<App>.xcodeproj/project.pbxproj';
    pushParts.push({ id: 'ios-pbxproj', group: 'ios-push', file: pbxproj ?? iosDir, label, result: manual(label, `the Xcode project ${'why' in pbxText ? pbxText.why : 'cannot be read'}`, pushSnippet), snippet: pushSnippet });
  } else {
    const link = planEntitlementsLink(pbxText.text, appName, rel(pbxproj));
    pbxEdit = link.kind === 'edit' ? { kind: 'edit', splices: link.splices } : link.kind === 'already' ? { kind: 'already', why: link.why } : link;
    pushParts.push({ id: 'ios-pbxproj', group: 'ios-push', file: pbxproj, label: rel(pbxproj), result: pbxEdit, snippet: pushSnippet });
    if (link.kind !== 'manual') {
      entitlementsFile = io.path.join(iosDir, ...link.entitlements.split('/'));
      const existing = isFile(io, entitlementsFile) ? readUtf8(io, entitlementsFile) : null;
      const label = rel(entitlementsFile);
      if (existing && !('text' in existing)) {
        pushParts.push({ id: 'ios-entitlements', group: 'ios-push', file: entitlementsFile, label, result: manual(label, `it ${existing.why}`, ENTITLEMENTS_KEY_SNIPPET), snippet: ENTITLEMENTS_KEY_SNIPPET });
      } else {
        const plan = planEntitlements(existing ? existing.text : null, label, false, { emptyDict });
        pushParts.push({ id: 'ios-entitlements', group: 'ios-push', file: entitlementsFile, label, create: plan.create, result: plan.result, snippet: ENTITLEMENTS_KEY_SNIPPET });
      }
    }
  }
  const infoLabel = infoFile ? rel(infoFile) : 'ios/<App>/Info.plist';
  pushParts.push({
    id: 'ios-info-plist',
    group: 'ios-push',
    file: infoFile ?? iosDir,
    label: infoLabel,
    result: 'text' in infoText ? planInfoPlist(infoText.text, infoLabel) : manual(infoLabel, `it ${infoText.why}`, INFO_SNIPPET),
    snippet: INFO_SNIPPET,
  });
  parts.push(...allOrNone(pushParts));

  if (firebaseMajor === null) return { parts, pods: false };

  // ios-firebase: AppDelegate and the plist in the target
  const firebaseParts: Part[] = [];
  const plistPresent = Boolean(appName) && isFile(io, io.path.join(iosDir, appName ?? '', GOOGLE_PLIST));
  const delegateLabel = delegateFile ? rel(delegateFile) : 'ios/<App>/AppDelegate.swift';
  const delegateRead = delegateFile ? readUtf8(io, delegateFile) : null;
  const language = delegateFile ? languageOf(delegateFile) : null;
  const delegateSnippet = appDelegateSnippet(language ?? 'swift');
  firebaseParts.push({
    id: 'ios-appdelegate',
    group: 'ios-firebase',
    file: delegateFile ?? iosDir,
    label: delegateLabel,
    result: delegateRead && 'text' in delegateRead ? planAppDelegate(delegateRead.text, delegateLabel) : manual(delegateLabel, delegateRead ? `it ${delegateRead.why}` : 'was not found', delegateSnippet),
    snippet: delegateSnippet,
  });
  if (pbxproj && 'text' in pbxText && appName) {
    const linkLabel = rel(pbxproj);
    firebaseParts.push({
      id: 'ios-pbxproj-plist',
      group: 'ios-firebase',
      file: pbxproj,
      label: linkLabel,
      result: planGoogleServiceLink(pbxText.text, { appName, file: linkLabel, present: plistPresent }),
      snippet: plistSnippet(appName),
    });
  }
  const resolved = allOrNone(firebaseParts);
  parts.push(...resolved);

  // ios-podfile
  const podfileLabel = rel(podfile);
  const podfileRead = isFile(io, podfile) ? readUtf8(io, podfile) : null;
  const hasPodfile = Boolean(podfileRead && 'text' in podfileRead);
  parts.push({
    id: 'ios-podfile',
    file: podfile,
    label: podfileLabel,
    result: podfileRead && 'text' in podfileRead ? planPodfile(podfileRead.text, podfileLabel, firebaseMajor) : manual(podfileLabel, podfileRead ? `it ${podfileRead.why}` : 'was not found', 'use_frameworks! :linkage => :dynamic'),
    snippet: 'use_frameworks! :linkage => :dynamic',
  });
  return { parts, pods: hasPodfile };
}

export function planAndroid(io: FsIo, root: string): Part[] {
  const androidDir = io.path.join(root, 'android');
  const rel = (file: string): string => relative(io, root, file);
  const parts: Part[] = [];
  const manifest = io.path.join(androidDir, 'app', 'src', 'main', 'AndroidManifest.xml');
  const manifestRead = isFile(io, manifest) ? readUtf8(io, manifest) : null;
  const manifestLabel = rel(manifest);
  parts.push({
    id: 'android-manifest',
    file: manifest,
    label: manifestLabel,
    result: manifestRead && 'text' in manifestRead ? planManifest(manifestRead.text, manifestLabel) : manual(manifestLabel, manifestRead ? `it ${manifestRead.why}` : 'was not found', '<uses-permission android:name="android.permission.POST_NOTIFICATIONS"/>'),
    snippet: '<uses-permission android:name="android.permission.POST_NOTIFICATIONS"/>',
  });
  const rootGradle = findGradle(io, androidDir);
  const appGradle = findGradle(io, io.path.join(androidDir, 'app'));
  const rootRead = rootGradle ? readUtf8(io, rootGradle) : null;
  const appRead = appGradle ? readUtf8(io, appGradle) : null;
  if (rootGradle && appGradle && rootRead && 'text' in rootRead && appRead && 'text' in appRead) {
    const gradle = planGradle({ text: rootRead.text, file: rel(rootGradle) }, { text: appRead.text, file: rel(appGradle) });
    parts.push(
      { id: 'gradle-root', group: 'gradle', file: rootGradle, label: rel(rootGradle), result: gradle.root, snippet: '' },
      { id: 'gradle-app', group: 'gradle', file: appGradle, label: rel(appGradle), result: gradle.app, snippet: '' },
    );
  } else {
    const snippet = 'classpath("com.google.gms:google-services:4.5.0") in android/build.gradle, and the plugin at the end of android/app/build.gradle';
    const label = 'android/build.gradle and android/app/build.gradle';
    parts.push({ id: 'gradle-root', group: 'gradle', file: androidDir, label, result: manual(label, 'a Gradle file was not found or cannot be read', snippet), snippet });
  }
  return parts;
}
