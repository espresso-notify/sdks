/**
 * An Expo app that keeps `ios/` and `android/` in its repository: the config plugin changes those folders only at the next
 * `npx expo prebuild`, and `prebuild --clean` builds them again from nothing. So the wizard offers to make the edits the plugin
 * would make straight in the files (the push capability and the background mode on iOS, the notification permission and the
 * Google services plugin on Android), with the same marks and the same all-or-none groups as the React Native flow. It does not
 * touch the Podfile or the app delegate: React Native Firebase is not part of an Expo app. A folder that the ignore file of Git
 * lists is generated at each prebuild and is left alone. That file is only read, never written (the package writes none).
 */
import type { Options } from '../args';
import { planAndroid, planIos, ORDER, toItems, type Part } from '../bare/native';
import { legacyChecks } from '../engine/legacy-marks';
import { isFile, listDir, readText, type FsIo } from '../detect/fsutil';
import type { PlanItem } from '../plan';
import { canAsk } from '../preflight';
import type { Io } from '../spawn';

export interface NativeDirectInput {
  io: Io;
  root: string;
  options: Pick<Options, 'yes' | 'dryRun' | 'skipNative'>;
  /** The wizard only asks "is anything missing?": nothing is asked. */
  probe: boolean;
  /** The folders the app has, as they are named on disk (`ios`, `android`). */
  nativeFolders: string[];
}

export interface NativeDirectPlan {
  items: PlanItem[];
  /** Lines for the closing that ask the person to check something; they do not make the run end with 2. */
  checks: string[];
}

/** The ignore file of Git at the root of the app: read to tell a versioned folder from a generated one, never written. */
const IGNORE_FILE = ['.git', 'ignore'].join('');

/** Whether a line of that file names the folder (`/ios`, `ios`, `/ios/`, `ios/`, `/ios/*`). */
function listedIn(gitignore: string, folder: string): boolean {
  const name = folder.toLowerCase();
  return gitignore.split(/\r?\n/).some((raw) => {
    const line = raw.trim().toLowerCase();
    if (line === '' || line.startsWith('#') || line.startsWith('!')) return false;
    return [name, `/${name}`, `${name}/`, `/${name}/`, `${name}/*`, `/${name}/*`, `${name}/**`, `/${name}/**`].includes(line);
  });
}

/** Whether the folder holds a native project the plugin would change (an Xcode project; an Android app module), and not just a folder of that name. */
function holdsProject(io: FsIo, root: string, folder: string): boolean {
  const dir = io.path.join(root, folder);
  if (folder.toLowerCase() === 'ios') return listDir(io, dir).some((entry) => entry.directory && entry.name.endsWith('.xcodeproj') && entry.name !== 'Pods.xcodeproj');
  return isFile(io, io.path.join(dir, 'app', 'src', 'main', 'AndroidManifest.xml')) || isFile(io, io.path.join(dir, 'app', 'build.gradle')) || isFile(io, io.path.join(dir, 'app', 'build.gradle.kts'));
}

const CLEAN_NOTE =
  'The wizard edited ios/ and android/ directly, because they are in your repository. The plugin changes them only when you run `npx expo prebuild`, ' +
  'and `npx expo prebuild --clean` builds them again from nothing: it erases these edits and any of your own, and the plugin writes its own again.';

export async function planNativeDirect(input: NativeDirectInput): Promise<NativeDirectPlan> {
  const { io, root, options, probe } = input;
  const none: NativeDirectPlan = { items: [], checks: [] };
  if (options.skipNative) return none;
  const gitignore = readText(io as FsIo, io.path.join(root, IGNORE_FILE)) ?? '';
  const folders = input.nativeFolders.filter((name) => !listedIn(gitignore, name) && holdsProject(io as FsIo, root, name));
  if (folders.length === 0) return none;

  let accepted = true;
  if (!probe && !options.dryRun && canAsk(io, options)) {
    const names = folders.map((name) => `${name}/`).join(' and ');
    const answer = await io.confirm(
      `${names} ${folders.length > 1 ? 'are' : 'is'} in your repository, so the plugin would change ${folders.length > 1 ? 'them' : 'it'} only at the next \`npx expo prebuild\`. ` +
        'Make the edits of the plugin in the files now (push capability, notification permission, Google services plugin)?',
      { defaultYes: true },
    );
    accepted = answer !== 'no';
  }
  if (!accepted) {
    return { items: [], checks: [`You chose not to edit ${folders.map((name) => `${name}/`).join(' and ')} directly. The plugin changes ${folders.length > 1 ? 'them' : 'it'} at the next \`npx expo prebuild\`; with \`--clean\` that command builds them again from nothing.`] };
  }

  const parts: Part[] = [];
  const lowered = folders.map((name) => name.toLowerCase());
  if (lowered.includes('ios')) parts.push(...planIos(io, root, null, true).parts);
  if (lowered.includes('android')) parts.push(...planAndroid(io, root));
  const items = toItems(parts, ORDER);
  return { items, checks: [...(items.some((item) => item.result.kind === 'edit') ? [CLEAN_NOTE] : []), ...legacyChecks(items)] };
}
