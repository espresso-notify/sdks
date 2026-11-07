/**
 * The packages of the bare React Native flow: `@espresso-notify/react-native`, `@react-native-firebase/app`,
 * `@react-native-firebase/messaging` and `react-native-notify-kit`, installed with the package manager the app already
 * uses. React Native Firebase goes in on the major its React Native asks for (25 below React Native 0.80, 26 from there).
 * Packages that are already in `package.json` are skipped; two Firebase packages on different majors are never changed by
 * the wizard, and the person gets the command that aligns them. The command is a file and a list of arguments from a closed
 * list (no shell; on Windows through `cmd.exe /d /s /c`).
 */
import type { Manager } from '../args';
import { readText, type FsIo } from '../detect/fsutil';
import { isMonorepoRoot } from '../detect/monorepo';
import { installedVersion, majorFromRange, type Version } from '../detect/versions';
import type { InstallOutcome, InstallStep, ManualStep } from '../plan';
import { packageSpec, reportChildFailure, runChild, type Io } from '../spawn';
import { BARE_PACKAGES, FIREBASE_APP, FIREBASE_MESSAGING, firebaseMajorFor, MIN_REACT_NATIVE_MINOR } from './versions';

export type BareInstallIo = Pick<Io, 'fs' | 'path' | 'spawn' | 'platform' | 'env' | 'out' | 'err'>;

export interface BareInstallInput {
  io: BareInstallIo;
  /** The folder of the app. */
  root: string;
  manager: Manager;
  reactNative: Pick<Version, 'major' | 'minor' | 'version'>;
  /** `dependencies` and `devDependencies` of the app. */
  deps: Record<string, string>;
}

export interface BareInstallPlan {
  firebaseMajor: number;
  /** The packages that are not in the app yet and that the wizard installs. */
  install: string[];
  /** The same, with the major of the Firebase packages (`@react-native-firebase/app@26`). */
  specs: string[];
  tool: Manager;
  args: string[];
  /** The command for the person to read; `null` when nothing is installed. */
  command: string | null;
  manual: ManualStep[];
  checks: string[];
}

export type BareInstallResult = BareInstallPlan | { unsupported: string };

const LEAD: Record<Manager, string[]> = { npm: ['install', '--'], yarn: ['add'], pnpm: ['add'], bun: ['add'] };

/** The flag a manager wants when the app is the root of its own workspace: pnpm refuses `add` there, Yarn 1 asks for `-W`. */
function workspaceRootFlag(io: Pick<BareInstallIo, 'fs' | 'path'>, root: string, manager: Manager): string[] {
  const fsio: FsIo = io;
  if (!isMonorepoRoot(fsio, root)) return [];
  if (manager === 'pnpm') return readText(fsio, io.path.join(root, 'pnpm-workspace.yaml')) !== null ? ['-w'] : [];
  if (manager === 'yarn') {
    const lock = readText(fsio, io.path.join(root, 'yarn.lock'));
    return lock !== null && /^# yarn lockfile v1/m.test(lock) ? ['-W'] : [];
  }
  return [];
}

/** The major a package is on: the installed version, else the range of `package.json`. */
function declaredMajor(io: Pick<BareInstallIo, 'fs' | 'path'>, root: string, name: string, range: string): { major: number; version: string } | null {
  const installed = installedVersion(io as FsIo, root, name);
  if (installed) return { major: installed.major, version: installed.version };
  const major = majorFromRange(range);
  return major === null ? null : { major, version: range.trim() };
}

/** A version read from the project is text of the project: control characters never reach the terminal. */
const printable = (text: string): string => text.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, '?');

export function planBareInstall(input: BareInstallInput): BareInstallResult {
  const { io, root, manager, reactNative, deps } = input;
  const firebaseMajor = firebaseMajorFor(reactNative);
  if (firebaseMajor === null) {
    return { unsupported: `This project is on React Native ${printable(reactNative.version)}. The SDK needs React Native 0.${MIN_REACT_NATIVE_MINOR} or newer. Upgrade first (https://reactnative.dev/docs/upgrading), then run the wizard again.` };
  }
  const manual: ManualStep[] = [];
  const checks: string[] = [];

  // The Firebase pair: both on one major, or the person aligns them.
  const found = [FIREBASE_APP, FIREBASE_MESSAGING].map((name) => ({ name, declared: deps[name] ? declaredMajor(io, root, name, deps[name]) : null, listed: Boolean(deps[name]) }));
  const majors = new Set(found.map((entry) => (entry.listed ? entry.declared?.major : firebaseMajor)).filter((m): m is number => m !== undefined));
  const mismatch = majors.size > 1;
  for (const entry of found) {
    if (entry.listed && entry.declared && entry.declared.major !== firebaseMajor && !mismatch) {
      checks.push(`${entry.name} is on ${printable(entry.declared.version)}, and React Native ${printable(reactNative.version)} works with major ${firebaseMajor}. The wizard does not change it.`);
    }
  }
  const skipFirebase = mismatch;
  const install = BARE_PACKAGES.filter((name) => !deps[name] && !(skipFirebase && (name === FIREBASE_APP || name === FIREBASE_MESSAGING)));
  const specs = install.map((name) => packageSpec(name === FIREBASE_APP || name === FIREBASE_MESSAGING ? `${name}@${firebaseMajor}` : name));
  const flags = workspaceRootFlag(io, root, manager);
  const args = [...LEAD[manager], ...flags, ...specs];
  if (skipFirebase) {
    const align = [...LEAD[manager], ...flags, `${FIREBASE_APP}@${firebaseMajor}`, `${FIREBASE_MESSAGING}@${firebaseMajor}`];
    const said = found.map((entry) => `${entry.name} ${entry.listed ? `is on ${printable(entry.declared?.version ?? deps[entry.name])}` : 'is not installed'}`).join(' and ');
    manual.push({
      id: 'firebase-majors',
      label: 'React Native Firebase',
      line: `${said}, and they must be on the same major (${firebaseMajor} for React Native ${printable(reactNative.version)}). The wizard did not change them. Run: ${manager} ${align.join(' ')}`,
    });
  }
  return { firebaseMajor, install: [...install], specs, tool: manager, args, command: specs.length > 0 ? `${manager} ${args.join(' ')}` : null, manual, checks };
}

/** The command as a step that runs after the confirmation; `null` when every package is installed already. */
export function bareInstallStep(io: BareInstallIo, root: string, plan: BareInstallPlan): InstallStep | null {
  if (plan.command === null) return null;
  const command = plan.command;
  return {
    id: 'bare-install',
    command,
    preview: [],
    run: async (): Promise<InstallOutcome> => {
      io.out(`      Running: ${command}\n`);
      const result = await runChild(io, plan.tool, plan.args, root);
      if (result.code === 0 && !result.startError) return { late: [], manual: [], checks: [] };
      reportChildFailure(io, `\`${command}\``, result);
      const message = `[espresso-notify] The install did not finish. Run it yourself from the project folder, then run the wizard again:\n  ${command}`;
      io.err(`${message}\n`);
      return { stop: message, late: [], manual: [], checks: [] };
    },
  };
}

/** Whether the app lists every package of the flow. */
export const allInstalled = (deps: Record<string, string>): boolean => BARE_PACKAGES.every((name) => Boolean(deps[name]));
