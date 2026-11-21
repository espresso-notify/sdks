/**
 * Steps 1 to 3 of the wizard of 0.1.0, ported: `npx expo install` of the SDK and the Expo packages it reads, with the bytes of
 * the JSON configs kept before and put back after (Expo rewrites `app.json` on its own and loses what the person wrote), the
 * second run when npm moves the CLI in the middle, and the plugin written into the config as one piece of text. `package.json`
 * and the lock file are the package manager's; nothing is marked there and no copy is made.
 */
import type { Io } from '../spawn';
import { invoke } from '../spawn';
import { findFile, PLUGIN, relaxedJson } from '../engine/json-insert';
import { listDir, type FsIo } from '../detect/fsutil';
import type { ManualStep } from '../plan';

export const EXPO_PACKAGES = ['expo-notifications', 'expo-constants', 'expo-device', 'expo-application', 'expo-localization', 'expo-secure-store'];
export const INSTALL_ARGS = ['expo', 'install', PLUGIN, ...EXPO_PACKAGES];
export const WANTED_PACKAGES = [PLUGIN, ...EXPO_PACKAGES];
export const CODE_CONFIGS = ['app.config.js', 'app.config.ts', 'app.config.mjs', 'app.config.cjs'];
/**
 * The config plugins `expo install` adds by itself for `EXPO_PACKAGES`: the packages that ship an `app.plugin.js` and are not
 * among the plugins Expo applies on its own (`getAutoPlugins` of `@expo/prebuild-config`, which lists expo-notifications).
 * With a config written as code Expo cannot add them, so the wizard writes them with its own plugin (WAC-08).
 */
export const EXPO_CONFIG_PLUGINS = ['expo-localization', 'expo-secure-store'];

export type InstallIo = Pick<Io, 'fs' | 'path' | 'spawn' | 'platform' | 'env' | 'out' | 'err' | 'pid'>;

export const installCommand = (): string => `npx ${INSTALL_ARGS.join(' ')}`;

/** The packages of the install that the dependencies do not list. */
export const missingPackages = (deps: Record<string, string>): string[] => WANTED_PACKAGES.filter((name) => !deps[name]);

const parseJson = (text: string): unknown => JSON.parse(String(text).replace(/^﻿/, ''));
const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;
const reasonOf = (error: unknown): string => String((error as { code?: unknown; message?: unknown } | null)?.code ?? (error as { message?: unknown } | null)?.message ?? error);
const modeDigits = (mode: number): string => (mode & 0o777).toString(8).padStart(3, '0');

// --- the plugins Expo adds ----------------------------------------------------------------------------------------

/** The entries of `plugins` of a JSON Expo config (inside "expo" when that is an object, else at the root); `null` when the text cannot be read. */
function listedPlugins(text: string): unknown[] | null {
  let json: unknown;
  try {
    json = parseJson(text);
  } catch {
    try {
      json = parseJson(relaxedJson(text));
    } catch {
      return null;
    }
  }
  if (json === null || typeof json !== 'object' || Array.isArray(json)) return [];
  const root = json as Record<string, unknown>;
  const target = root.expo && typeof root.expo === 'object' && !Array.isArray(root.expo) ? (root.expo as Record<string, unknown>) : root;
  return Array.isArray(target.plugins) ? (target.plugins as unknown[]) : [];
}

const looseText = (bytes: Uint8Array | string): string => (typeof bytes === 'string' ? bytes : Buffer.from(bytes).toString('utf8'));

/**
 * The plugins (names) that are in the config `after` and were not in the config `before`: what `expo install` added. The
 * comparison is of the plugins listed, not of the bytes. When `before` cannot be read at all (JSON5 with unquoted keys),
 * a name counts as already there if the old text holds it between quotes.
 */
export function pluginsAdded(beforeBytes: Uint8Array | string, afterBytes: Uint8Array | string): string[] {
  const after = listedPlugins(looseText(afterBytes));
  if (!after) return [];
  const beforeText = looseText(beforeBytes);
  const before = listedPlugins(beforeText);
  const known = (entry: unknown): boolean =>
    before ? before.some((old) => JSON.stringify(old) === JSON.stringify(entry)) : beforeText.includes(JSON.stringify(entry)) || beforeText.includes(`'${entry}'`);
  return [...new Set(after.filter((entry): entry is string => typeof entry === 'string' && !known(entry)))];
}

// --- the snapshot -------------------------------------------------------------------------------------------------

export interface Snapshot {
  name: string;
  file: string;
  bytes: Buffer;
  link: string | null;
  target: string | null;
  mode: number | null;
}

interface Facts {
  link: string | null;
  target: string | null;
  mode: number | null;
}

/** What the file system says about `file` besides its bytes: where a symbolic link points, and the permission bits. */
function fileFacts(io: FsIo, file: string): Facts {
  const facts: Facts = { link: null, target: null, mode: null };
  try {
    if (io.fs.lstatSync(file).isSymbolicLink() && io.fs.readlinkSync) {
      facts.link = io.fs.readlinkSync(file);
      facts.target = io.path.resolve(io.path.dirname(file), facts.link);
    }
    facts.mode = io.fs.statSync(file).mode & 0o7777;
  } catch {
    // a dangling link, or a file that is gone: nothing more to know
  }
  return facts;
}

const readOrNull = (io: FsIo, file: string): Buffer | null => {
  try {
    return io.fs.readFileSync(file);
  } catch {
    return null;
  }
};

/**
 * The JSON configs of the folder with their exact bytes, read before `expo install` runs: it adds config plugins to the
 * static config by itself and writes the file again from the parsed object, through a new file, so a symbolic link is gone
 * afterwards and the permissions are the default ones. `app.config.json` goes before `app.json`, as in Expo.
 */
export function snapshotJsonConfigs(io: FsIo, cwd: string): Snapshot[] {
  const folder = listDir(io, cwd);
  const found: Snapshot[] = [];
  for (const wanted of ['app.config.json', 'app.json']) {
    const name = findFile(folder, [wanted]);
    if (!name) continue;
    const file = io.path.join(cwd, name);
    const bytes = readOrNull(io, file);
    if (bytes) found.push({ name, file, bytes, ...fileFacts(io, file) });
  }
  return found;
}

export interface Rewritten {
  name: string;
  added: string[];
  gone: boolean;
  link: string | null;
  mode: number | null;
  problems: { kind: 'link' | 'mode'; reason: string; now?: number }[];
}

/**
 * Puts back, byte for byte, every config of `snapshots` that `expo install` changed, and says what Expo had added to each
 * (the plugins), so the wizard can insert them as text. Besides the bytes it puts back a symbolic link that Expo replaced by
 * a regular file and the permissions. What it cannot put back is returned in `problems`, never thrown.
 */
export function restoreJsonConfigs(snapshots: Snapshot[], io: InstallIo): Rewritten[] {
  const rewritten: Rewritten[] = [];
  const { fs } = io;
  for (const snap of snapshots) {
    const now = readOrNull(io, snap.file);
    let facts = fileFacts(io, snap.file);
    const linkLost = snap.link !== null && facts.link !== snap.link;
    const bytesChanged = now === null || !sameBytes(now, snap.bytes);
    const modeChanged = snap.mode !== null && facts.mode !== null && facts.mode !== snap.mode;
    if (!linkLost && !bytesChanged && !modeChanged) continue;
    const item: Rewritten = { name: snap.name, added: now === null ? [] : pluginsAdded(snap.bytes, now), gone: now === null, link: snap.link, mode: snap.mode, problems: [] };
    if (linkLost && snap.target && snap.link) {
      // the link points to a file Expo did not touch: it gets the bytes only if they are not the ones it had
      const target = readOrNull(io, snap.target);
      if (target === null || !sameBytes(target, snap.bytes)) fs.writeFileSync(snap.target, snap.bytes);
      // the link is made beside the file and renamed over it, so a failure leaves the file as it is
      const spare = `${snap.file}.espresso-${io.pid}.tmp`;
      try {
        if (!fs.symlinkSync) throw new Error('no symbolic links here');
        fs.symlinkSync(snap.link, spare);
        fs.renameSync(spare, snap.file);
      } catch (error) {
        try {
          fs.unlinkSync(spare);
        } catch {
          // not there
        }
        item.problems.push({ kind: 'link', reason: reasonOf(error) });
        if (facts.link !== null) fs.unlinkSync(snap.file); // another link: never write through it
        fs.writeFileSync(snap.file, snap.bytes);
      }
    } else if (bytesChanged) {
      fs.writeFileSync(snap.file, snap.bytes);
    }
    facts = fileFacts(io, snap.file);
    if (snap.mode !== null && facts.mode !== null && facts.mode !== snap.mode) {
      try {
        fs.chmodSync(snap.file, snap.mode);
      } catch (error) {
        item.problems.push({ kind: 'mode', reason: reasonOf(error), now: facts.mode });
      }
    }
    rewritten.push(item);
  }
  return rewritten;
}

// --- the install --------------------------------------------------------------------------------------------------

export interface InstallRun {
  /** False when the install did not finish: the wizard stops and the run ends with 2. */
  ok: boolean;
  stop: string | null;
  /** The plugins `expo install` added to each JSON config it rewrote (file name to names). */
  expoAdded: Map<string, string[]>;
  manual: ManualStep[];
  checks: string[];
}

/** Runs `npx expo install ...` in `root` with the terminal of the person; the code it exits with, or the error that kept it from starting. */
function startInstall(io: InstallIo, root: string): Promise<number | Error> {
  return new Promise((resolve) => {
    let child;
    try {
      const invocation = invoke('npx', INSTALL_ARGS, io.platform, io.env);
      child = io.spawn(invocation.file, invocation.args, { cwd: root, ...(invocation.env ? { env: invocation.env } : {}), shell: false, windowsHide: true, stdio: 'inherit' });
    } catch (error) {
      resolve(error instanceof Error ? error : new Error(String(error)));
      return;
    }
    child.on('error', (error) => resolve(error));
    child.on('close', (code) => resolve(code ?? 1));
  });
}

/** The packages of the install that `package.json` lists now (read again); `null` when it cannot be read. */
function stillMissing(io: FsIo, root: string): string[] | null {
  try {
    const now = parseJson(io.fs.readFileSync(io.path.join(root, 'package.json')).toString('utf8')) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
    const listed = { ...(now.devDependencies ?? {}), ...(now.dependencies ?? {}) };
    return WANTED_PACKAGES.filter((name) => !listed[name]);
  } catch {
    return null;
  }
}

/**
 * Runs the install and puts the JSON configs back as the person wrote them. A second run when npm moved the CLI in the
 * middle (D-229); a config that is code makes `expo install` exit with 1 after a good install and the wizard goes on.
 */
export async function runExpoInstall(io: InstallIo, root: string): Promise<InstallRun> {
  const command = installCommand();
  const manual: ManualStep[] = [];
  const checks: string[] = [];
  const expoAdded = new Map<string, string[]>();
  io.out(`      Running: ${command}\n`);
  // `expo install` rewrites app.json / app.config.json on its own when it adds the plugins of the packages: keep the bytes.
  const snapshots = snapshotJsonConfigs(io, root);
  let code = await startInstall(io, root);
  if (typeof code === 'number' && code !== 0) {
    // With npm, an `expo install` that has to move react or react-native to the versions of the Expo SDK can end the
    // `npm install` well and then die: npm moves @expo/cli while the CLI is still running. The packages are in package.json
    // and only the plugins the CLI adds to the config are missing. A config written as code is the other reason for such an
    // exit, and a second run changes nothing there. The second run finds the tree settled and finishes: the same command.
    const left = stillMissing(io, root);
    const codeConfig = findFile(listDir(io, root), CODE_CONFIGS);
    if (left && left.length === 0 && !codeConfig) {
      io.out(
        `      \`expo install\` exited with code ${code} after the packages were installed. With npm this happens when it moves react or react-native ` +
          'to the versions of your Expo SDK: the CLI is moved while it runs and cannot add the config plugins. Running it again (the same command):\n',
      );
      code = await startInstall(io, root);
    }
  }
  for (const rewritten of restoreJsonConfigs(snapshots, io)) {
    const name = rewritten.name;
    if (rewritten.gone && rewritten.problems.length === 0) {
      io.out(`      ${name} was gone after \`expo install\`. The wizard put it back as you wrote it; step 3 adds the plugins as text.\n`);
    } else if (rewritten.problems.length === 0) {
      io.out(`      Expo rewrote ${name} on its own (it drops comments and changes line endings and numbers). The wizard put your file back as you wrote it; step 3 adds the plugins as text.\n`);
    } else {
      // Something could not be put back: say exactly what, never "as you wrote it".
      const said = rewritten.problems.map((problem) =>
        problem.kind === 'link'
          ? `${name} was a link to ${rewritten.link} and is a regular file now (the wizard could not make the link again: ${problem.reason}); its content is the one you wrote, and ${rewritten.link} was not changed`
          : `the permissions of ${name} are ${modeDigits(problem.now ?? 0)} instead of ${modeDigits(rewritten.mode ?? 0)} (the wizard could not set them back: ${problem.reason})`,
      );
      io.out(`      Expo rewrote ${name} on its own. The wizard put the bytes back, but not everything: ${said.join('; ')}. Step 3 adds the plugins as text.\n`);
      for (const problem of rewritten.problems) {
        if (problem.kind === 'link') {
          manual.push({
            id: `link-${name}`,
            label: name,
            line:
              `${name} is a regular file now, not the link to ${rewritten.link} it was (the wizard could not make the link again: ${problem.reason}): the plugins go into ${name}; ` +
              `to keep the link, add them to ${rewritten.link} too and make the link again`,
          });
        } else {
          checks.push(`Check the permissions of ${name}: they are ${modeDigits(problem.now ?? 0)} and were ${modeDigits(rewritten.mode ?? 0)}, and the wizard could not set them back.`);
        }
      }
    }
    expoAdded.set(name, rewritten.added);
  }
  if (code !== 0) {
    // `expo install` installs the packages first and only then tries to add the plugin to the config; with an
    // app.config.js / app.config.ts it cannot, and it exits 1 after a good install. package.json says which happened.
    const left = code instanceof Error ? null : stillMissing(io, root);
    const codeConfig = findFile(listDir(io, root), CODE_CONFIGS);
    if (left && left.length === 0 && codeConfig) {
      // Expo installs the packages first and then refuses to edit a config that is code: the install is done (WAC-15).
      io.out(`      Expo does not write plugins into a config written as code (${codeConfig}), so \`expo install\` exited with code ${code} after installing every package; step 3 adds them.\n`);
    } else if (left && left.length === 0) {
      io.err(
        `[espresso-notify] \`expo install\` exited with code ${code}, but every package is in package.json now; the wizard goes on.\n`,
      );
    } else {
      const message =
        `[espresso-notify] The install did not finish${code instanceof Error ? ` (${code.message})` : ` (exit code ${code})`}. ` +
        `Run it yourself from the project folder, then run the wizard again:\n  ${command}`;
      io.err(`${message}\n`);
      return { ok: false, stop: message, expoAdded, manual, checks };
    }
  }
  return { ok: true, stop: null, expoAdded, manual, checks };
}

