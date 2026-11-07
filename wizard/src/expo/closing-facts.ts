/** What the closing reads of an Expo app: the EAS project and the Firebase files against the identity in the config. */
import { listDir, readPackage, readText, type FsIo } from '../detect/fsutil';
import { findFile } from '../engine/json-insert';
import type { FileFact, Facts } from '../credentials/closing';
import { ANDROID_FILE, androidPackages, credentialFile, IOS_FILE, plistBundleId } from './app-identity';
import { jsonString } from './json-set';

const rel = (io: FsIo, root: string, file: string): string => io.path.relative(root, file).split(io.path.sep).join('/');

function stateOf(wanted: string | undefined, present: string[], where: string): FileFact {
  if (!wanted || present.length === 0 || present.includes(wanted)) return { state: 'found', where };
  return { state: 'mismatch', where, inFile: present.join(', '), inApp: wanted };
}

export function inspectExpo(io: FsIo, root: string): Facts {
  const folder = listDir(io, root);
  const jsonName = findFile(folder, ['app.config.json', 'app.json']);
  const dynamic = findFile(folder, ['app.config.js', 'app.config.ts', 'app.config.mjs', 'app.config.cjs']);
  const text = jsonName ? readText(io, io.path.join(root, jsonName)) : null;
  const pointed = (path: string[]): string | undefined => (text === null ? undefined : jsonString(text, path));
  let eas: Facts['eas'] = 'missing';
  if (text === null) eas = dynamic ? 'unknown' : 'missing';
  else if (pointed(['extra', 'eas', 'projectId'])) eas = 'found';
  const facts: Facts = { android: null, ios: null, eas };
  const android = credentialFile(io as never, root, ANDROID_FILE, pointed(['android', 'googleServicesFile']));
  facts.android = android ? stateOf(pointed(['android', 'package']), androidPackages(readText(io, android) ?? ''), rel(io, root, android)) : { state: 'missing', where: ANDROID_FILE };
  const ios = credentialFile(io as never, root, IOS_FILE, pointed(['ios', 'googleServicesFile']));
  if (ios) {
    const bundle = plistBundleId(readText(io, ios) ?? '');
    facts.ios = stateOf(pointed(['ios', 'bundleIdentifier']), bundle ? [bundle] : [], rel(io, root, ios));
  }
  if (expoHasWeb(io, root)) facts.expoWeb = true;
  return facts;
}

/** Whether the app also targets the web: `web` in `platforms` of its config, or `react-native-web` among the dependencies. */
export function expoHasWeb(io: FsIo, root: string): boolean {
  const pkg = readPackage(io, root);
  const deps = { ...(pkg?.dependencies as Record<string, string> | undefined), ...(pkg?.devDependencies as Record<string, string> | undefined) };
  if (deps['react-native-web'] !== undefined) return true;
  const name = findFile(listDir(io, root), ['app.config.json', 'app.json', 'app.config.js', 'app.config.ts', 'app.config.mjs', 'app.config.cjs']);
  const text = name ? readText(io, io.path.join(root, name)) : null;
  return text !== null && /["']?platforms["']?\s*:\s*\[[^\]]*["']web["']/.test(text);
}

