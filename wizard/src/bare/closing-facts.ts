/** What the closing reads of a React Native app without Expo: the Firebase files against the identifiers in the native projects. */
import { isDir, listDir, readText, type FsIo } from '../detect/fsutil';
import type { Facts } from '../credentials/closing';
import { ANDROID_FILE, androidPackages, IOS_FILE, plistBundleId } from '../expo/app-identity';

const rel = (io: FsIo, root: string, file: string): string => io.path.relative(root, file).split(io.path.sep).join('/');

/** The literal values `applicationId` takes in a Gradle file (Groovy or Kotlin DSL). */
export function applicationIds(text: string): string[] {
  const found: string[] = [];
  for (const match of text.matchAll(/^[ \t]*applicationId(?:[ \t]*=[ \t]*|[ \t]+)["']([^"'$]+)["']/gm)) found.push(match[1]);
  return found;
}

/** The literal `PRODUCT_BUNDLE_IDENTIFIER` values of a `project.pbxproj`. */
export function bundleIds(text: string): string[] {
  const found: string[] = [];
  for (const match of text.matchAll(/PRODUCT_BUNDLE_IDENTIFIER\s*=\s*"?([^";\s$]+)"?\s*;/g)) found.push(match[1]);
  return found;
}

export function inspectBare(io: FsIo, root: string): Facts {
  const facts: Facts = { android: null, ios: null, eas: null };
  const androidDir = io.path.join(root, 'android');
  if (isDir(io, androidDir)) {
    const file = io.path.join(androidDir, 'app', ANDROID_FILE);
    const where = rel(io, root, file);
    const text = readText(io, file);
    if (text === null) facts.android = { state: 'missing', where };
    else {
      const gradle = ['build.gradle', 'build.gradle.kts'].map((name) => readText(io, io.path.join(androidDir, 'app', name)) ?? '').join('\n');
      const ids = applicationIds(gradle);
      const packages = androidPackages(text);
      facts.android = ids.length === 0 || packages.length === 0 || packages.some((name) => ids.includes(name)) ? { state: 'found', where } : { state: 'mismatch', where, inFile: packages.join(', '), inApp: ids.join(', ') };
    }
  }
  const iosDir = io.path.join(root, 'ios');
  if (isDir(io, iosDir)) {
    const folders = listDir(io, iosDir).filter((entry) => entry.directory && entry.name !== 'Pods');
    const app = folders.find((entry) => readText(io, io.path.join(iosDir, entry.name, IOS_FILE)) !== null);
    if (!app) {
      const guess = folders.find((entry) => !entry.name.endsWith('.xcodeproj') && !entry.name.endsWith('.xcworkspace') && !entry.name.endsWith('Tests'));
      facts.ios = { state: 'missing', where: `ios/${guess?.name ?? '<YourApp>'}/${IOS_FILE}` };
    } else {
      const file = io.path.join(iosDir, app.name, IOS_FILE);
      const where = rel(io, root, file);
      const bundle = plistBundleId(readText(io, file) ?? '');
      const project = folders.find((entry) => entry.name.endsWith('.xcodeproj'));
      const ids = project ? bundleIds(readText(io, io.path.join(iosDir, project.name, 'project.pbxproj')) ?? '') : [];
      facts.ios = !bundle || ids.length === 0 || ids.includes(bundle) ? { state: 'found', where } : { state: 'mismatch', where, inFile: bundle, inApp: ids.join(', ') };
    }
  }
  return facts;
}

