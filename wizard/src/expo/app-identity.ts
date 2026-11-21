/**
 * The identity of the app and the EAS project (SW2-04.3 to .6). A bundle identifier or an Android package that is missing is
 * asked for and written as typed, never invented; without a terminal it is a manual step. A missing EAS project id is
 * offered `npx eas-cli@latest init` with the terminal of the person; the wizard reads only the id (and the owner) that
 * the command wrote into the config, never a credential. The Firebase files found in the app are linked to the config.
 */
import type { Io } from '../spawn';
import { invoke } from '../spawn';
import { findFile } from '../engine/json-insert';
import { listDir } from '../detect/fsutil';
import type { ManualStep } from '../plan';
import { restoreJsonConfigs, snapshotJsonConfigs } from './install';
import { hasJsonValue, jsonString, type JsonSet } from './json-set';
import { readCodeValues, type CodeValues } from '../js/app-config-values';

export type IdentityIo = Pick<Io, 'fs' | 'path' | 'spawn' | 'platform' | 'env' | 'out' | 'err' | 'pid' | 'ask'>;

export const EAS_INIT_ARGS = ['eas-cli@latest', 'init'];
export const EAS_INIT_COMMAND = `npx ${EAS_INIT_ARGS.join(' ')}`;
export const ANDROID_FILE = 'google-services.json';
export const IOS_FILE = 'GoogleService-Info.plist';

const BUNDLE_ID = /^[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/;
const ANDROID_PACKAGE = /^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+$/;

export interface IdentityInput {
  io: IdentityIo;
  root: string;
  /** The JSON config of the app and its text, when there is one the wizard can read. */
  json: { name: string; text: string } | null;
  /** The config written as code, when there is one. */
  dynamic: string | undefined;
  /** Its text, when it could be read (UTF-8, under the size cap): the identity is read from its AST (WAC-18). */
  code?: string | null;
  /** A person can answer and this is a real run (not a dry run, not the probe). */
  ask: boolean;
}

export interface IdentityPlan {
  sets: JsonSet[];
  manual: ManualStep[];
  checks: string[];
  /** Lines to print as the wizard goes. */
  lines: string[];
  /** `extra.eas.projectId` is missing and the wizard may offer `eas init`. */
  offerEas: boolean;
  /** Something is missing that a question could still fix, so a run with a terminal is not "nothing to change". */
  missing: boolean;
}

const nameOf = (io: IdentityIo, root: string, file: string): string => io.path.relative(root, file).split(io.path.sep).join('/');

/** The path of a credential file: the one the config points to, else the standard name in the app folder. */
export function credentialFile(io: IdentityIo, root: string, wanted: string, pointedTo: string | undefined): string | null {
  const candidates: string[] = [];
  if (pointedTo) candidates.push(io.path.resolve(root, pointedTo));
  const entry = findFile(listDir(io, root), [wanted.toLowerCase()]);
  if (entry) candidates.push(io.path.join(root, entry));
  for (const file of candidates) {
    try {
      if (io.fs.statSync(file).isFile()) return file;
    } catch {
      // not there
    }
  }
  return null;
}

/** The package names a `google-services.json` lists. */
export function androidPackages(text: string): string[] {
  try {
    const json = JSON.parse(text.replace(/^﻿/, '')) as { client?: { client_info?: { android_client_info?: { package_name?: string } } }[] };
    return (json.client ?? []).map((c) => c.client_info?.android_client_info?.package_name).filter((n): n is string => typeof n === 'string');
  } catch {
    return [];
  }
}

/** The `BUNDLE_ID` of a `GoogleService-Info.plist`. */
export function plistBundleId(text: string): string | undefined {
  return /<key>BUNDLE_ID<\/key>\s*<string>([^<]*)<\/string>/.exec(text)?.[1];
}

async function askValue(io: IdentityIo, question: string, valid: RegExp, what: string): Promise<string | null> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const typed = (await io.ask(question)).trim();
    if (typed === '') return null;
    if (valid.test(typed)) return typed;
    io.out(`      "${typed.slice(0, 80)}" is not a valid ${what}. Try again, or press Enter to skip.\n`);
  }
  return null;
}

export async function planIdentity(input: IdentityInput): Promise<IdentityPlan> {
  const { io, root, json, dynamic } = input;
  const plan: IdentityPlan = { sets: [], manual: [], checks: [], lines: [], offerEas: false, missing: false };
  // A config written as code: the values are read from the object Expo gets (WAC-18). A file the wizard cannot follow keeps
  // the behaviour of a code config before: nothing asked, the values left to the person.
  const code = dynamic && typeof input.code === 'string' ? readCodeValues(input.code, dynamic, Boolean(json)) : null;
  if (dynamic && code) return planCodeIdentity(input, plan, dynamic, code);
  if (!json) {
    if (dynamic) plan.lines.push(`      Make sure ${dynamic} sets extra.eas.projectId. If it does not, run: eas init`);
    return plan;
  }
  const { name, text } = json;
  const typed: Record<string, string> = {};

  const identity = [
    { path: ['ios', 'bundleIdentifier'], label: 'ios.bundleIdentifier', question: '      iOS bundle identifier of your app (for example com.example.app, Enter to skip): ', valid: BUNDLE_ID, what: 'bundle identifier' },
    { path: ['android', 'package'], label: 'android.package', question: '      Android application id of your app (for example com.example.app, Enter to skip): ', valid: ANDROID_PACKAGE, what: 'application id' },
  ];
  for (const item of identity) {
    if (hasJsonValue(text, item.path)) continue;
    const manual = (): void => {
      plan.manual.push({ id: `expo-set-${item.path.join('-')}`, label: item.label, line: `set ${item.label} in ${name} to the identifier of your app (for example "com.example.app"); the wizard never invents it` });
    };
    plan.missing = true;
    if (!input.ask) {
      manual();
      continue;
    }
    const value = await askValue(io, item.question, item.valid, item.what);
    if (value === null) {
      manual();
      continue;
    }
    typed[item.label] = value;
    plan.sets.push({ path: item.path, value, label: item.label });
  }

  // The EAS project: asked for after the identity, because `eas init` reads the config.
  if (!hasJsonValue(text, ['extra', 'eas', 'projectId'])) {
    plan.missing = true;
    if (input.ask) plan.offerEas = true;
    else plan.manual.push({ id: 'eas-init', label: 'EAS project', line: `run \`${EAS_INIT_COMMAND}\` in this folder: it creates the EAS project and writes extra.eas.projectId` });
  }

  // The Firebase files found in the app: linked to the config, and checked against the identity of the app.
  const identityOf = (label: string, path: string[]): string | undefined => typed[label] ?? jsonString(text, path);
  const android = credentialFile(io, root, ANDROID_FILE, jsonString(text, ['android', 'googleServicesFile']));
  if (android) {
    if (!hasJsonValue(text, ['android', 'googleServicesFile'])) plan.sets.push({ path: ['android', 'googleServicesFile'], value: `./${nameOf(io, root, android)}`, label: 'android.googleServicesFile' });
    const wanted = identityOf('android.package', ['android', 'package']);
    const packages = androidPackages(io.fs.readFileSync(android).toString('utf8'));
    if (wanted && packages.length > 0 && !packages.includes(wanted)) {
      plan.checks.push(`Check ${nameOf(io, root, android)}: its package_name (${packages.join(', ')}) is not the android.package of the app (${wanted}). The wizard did not change the file.`);
    }
  }
  const ios = credentialFile(io, root, IOS_FILE, jsonString(text, ['ios', 'googleServicesFile']));
  if (ios) {
    if (!hasJsonValue(text, ['ios', 'googleServicesFile'])) plan.sets.push({ path: ['ios', 'googleServicesFile'], value: `./${nameOf(io, root, ios)}`, label: 'ios.googleServicesFile' });
    const wanted = identityOf('ios.bundleIdentifier', ['ios', 'bundleIdentifier']);
    const bundle = plistBundleId(io.fs.readFileSync(ios).toString('utf8'));
    if (wanted && bundle && bundle !== wanted) {
      plan.checks.push(`Check ${nameOf(io, root, ios)}: its BUNDLE_ID (${bundle}) is not the ios.bundleIdentifier of the app (${wanted}). The wizard did not change the file.`);
    }
  }
  return plan;
}

const IDENTITY = [
  { path: ['ios', 'bundleIdentifier'], label: 'ios.bundleIdentifier', question: '      iOS bundle identifier of your app (for example com.example.app, Enter to skip): ', valid: BUNDLE_ID, what: 'bundle identifier' },
  { path: ['android', 'package'], label: 'android.package', question: '      Android application id of your app (for example com.example.app, Enter to skip): ', valid: ANDROID_PACKAGE, what: 'application id' },
];

/**
 * The identity of an app whose config is code (WAC-18, WAC-19). A path the code sets (a string or any expression) is left as
 * it is; a path the code leaves to `app.json` (it spreads `config` and does not set it) is read and written in `app.json` as
 * before; a path nothing sets is asked for (or found: the Firebase files) and written into the code, never invented; a path
 * the wizard cannot tell (another spread may bring it) is left alone.
 */
async function planCodeIdentity(input: IdentityInput, plan: IdentityPlan, dynamic: string, code: CodeValues): Promise<IdentityPlan> {
  const { io, root, json } = input;
  const typed: Record<string, string> = {};
  const valueOf = (path: string[]): string | undefined => {
    const found = code.read(path);
    if (found.kind === 'value') return found.value;
    if (found.kind === 'json' && json) return jsonString(json.text, path);
    return undefined;
  };
  /** Where a missing value goes: the code, the JSON config, or nowhere (it is set, or the wizard cannot tell). */
  const placeOf = (path: string[]): 'code' | 'json' | null => {
    const found = code.read(path);
    if (found.kind === 'absent') return 'code';
    if (found.kind === 'json' && json && !hasJsonValue(json.text, path)) return 'json';
    return null;
  };
  const push = (path: string[], value: string, label: string, place: 'code' | 'json'): void => {
    plan.sets.push({ path, value, label, ...(place === 'code' ? { target: 'code' as const } : {}) });
  };

  for (const item of IDENTITY) {
    const place = placeOf(item.path);
    if (!place) continue;
    const file = place === 'code' ? dynamic : json!.name;
    const manual = (): void => {
      plan.manual.push({ id: `expo-set-${item.path.join('-')}`, label: item.label, line: `set ${item.label} in ${file} to the identifier of your app (for example "com.example.app"); the wizard never invents it` });
    };
    plan.missing = true;
    if (!input.ask) {
      manual();
      continue;
    }
    const value = await askValue(io, item.question, item.valid, item.what);
    if (value === null) {
      manual();
      continue;
    }
    typed[item.label] = value;
    push(item.path, value, item.label, place);
  }

  // The EAS project: `eas init` writes only into a JSON config, so it is offered when the code leaves the id to app.json.
  const eas = ['extra', 'eas', 'projectId'];
  const easPlace = placeOf(eas);
  if (easPlace === 'json') {
    plan.missing = true;
    if (input.ask) plan.offerEas = true;
    else plan.manual.push({ id: 'eas-init', label: 'EAS project', line: `run \`${EAS_INIT_COMMAND}\` in this folder: it creates the EAS project and writes extra.eas.projectId` });
  } else if (easPlace === 'code' || code.read(eas).kind === 'unknown') {
    plan.lines.push(`      Make sure ${dynamic} sets extra.eas.projectId. If it does not, run: eas init`);
  }

  // The Firebase files found in the app: linked to the config where nothing sets them, and checked against the identity.
  const identityOf = (label: string, path: string[]): string | undefined => typed[label] ?? valueOf(path);
  const files = [
    { wanted: ANDROID_FILE, path: ['android', 'googleServicesFile'], label: 'android.googleServicesFile' },
    { wanted: IOS_FILE, path: ['ios', 'googleServicesFile'], label: 'ios.googleServicesFile' },
  ];
  for (const entry of files) {
    const file = credentialFile(io, root, entry.wanted, valueOf(entry.path));
    if (!file) continue;
    const place = placeOf(entry.path);
    if (place) push(entry.path, `./${nameOf(io, root, file)}`, entry.label, place);
    const text = io.fs.readFileSync(file).toString('utf8');
    if (entry.wanted === ANDROID_FILE) {
      const wanted = identityOf('android.package', ['android', 'package']);
      const packages = androidPackages(text);
      if (wanted && packages.length > 0 && !packages.includes(wanted)) {
        plan.checks.push(`Check ${nameOf(io, root, file)}: its package_name (${packages.join(', ')}) is not the android.package of the app (${wanted}). The wizard did not change the file.`);
      }
    } else {
      const wanted = identityOf('ios.bundleIdentifier', ['ios', 'bundleIdentifier']);
      const bundle = plistBundleId(text);
      if (wanted && bundle && bundle !== wanted) {
        plan.checks.push(`Check ${nameOf(io, root, file)}: its BUNDLE_ID (${bundle}) is not the ios.bundleIdentifier of the app (${wanted}). The wizard did not change the file.`);
      }
    }
  }
  return plan;
}

export interface EasResult {
  ok: boolean;
  /** The values `eas init` wrote into the config, to be written back as text. */
  sets: JsonSet[];
  /** Why it did not give a project id (the command failed, or it wrote none). */
  why: string | null;
}

/**
 * Runs `npx eas-cli@latest init` with the terminal of the person. The JSON configs are kept before and put back after, as
 * for `expo install`; the project id (and the owner, when the command wrote one) is read from what the command left and
 * comes back as values to insert as text. Nothing else is read: no credential, no token, no output of the command.
 */
export function runEasInit(io: IdentityIo, root: string, config: string | undefined): Promise<EasResult> {
  const snapshots = snapshotJsonConfigs(io, root);
  const before = config ? (snapshots.find((s) => s.name === config)?.bytes.toString('utf8') ?? '') : '';
  return new Promise((resolve) => {
    const finish = (code: number | Error): void => {
      let after = '';
      if (config) {
        try {
          after = io.fs.readFileSync(io.path.join(root, config)).toString('utf8');
        } catch {
          after = '';
        }
      }
      restoreJsonConfigs(snapshots, io);
      const projectId = after ? jsonString(after, ['extra', 'eas', 'projectId']) : undefined;
      if (code !== 0 || !projectId) {
        const reason = code instanceof Error ? `could not start (${code.message})` : code !== 0 ? `exited with code ${code}` : 'did not write extra.eas.projectId';
        resolve({ ok: false, sets: [], why: `${EAS_INIT_COMMAND} ${reason}` });
        return;
      }
      const sets: JsonSet[] = [{ path: ['extra', 'eas', 'projectId'], value: projectId, label: 'extra.eas.projectId' }];
      const owner = jsonString(after, ['owner']);
      if (owner && !hasJsonValue(before, ['owner'])) sets.push({ path: ['owner'], value: owner, label: 'owner' });
      resolve({ ok: true, sets, why: null });
    };
    let child;
    try {
      const invocation = invoke('npx', EAS_INIT_ARGS, io.platform, io.env);
      child = io.spawn(invocation.file, invocation.args, { cwd: root, ...(invocation.env ? { env: invocation.env } : {}), shell: false, windowsHide: true, stdio: 'inherit' });
    } catch (error) {
      finish(error instanceof Error ? error : new Error(String(error)));
      return;
    }
    child.on('error', (error) => finish(error));
    child.on('close', (code) => finish(code ?? 1));
  });
}
