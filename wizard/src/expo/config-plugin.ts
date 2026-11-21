/**
 * Step 3 of the wizard of 0.1.0: the plugin in the Expo config. A JSON config gets it as one piece of text (every other byte
 * stays as written); a config that is code goes through `planCodeConfig`. Anything the wizard cannot do without risking
 * the values of the person is left alone and becomes a manual step with the exact line to add.
 */
import { addPluginsToJsonText, findFile, findFolder, isEspressoPlugin, isJson5Like, PLUGIN } from '../engine/json-insert';
import type { ManualStep, PlanItem } from '../plan';
import { listDir, type FsIo } from '../detect/fsutil';
import { planCodeConfig } from '../js/app-config-plugin';
import { resolveWithin } from '../engine/contain';
import { CODE_CONFIGS, EXPO_CONFIG_PLUGINS } from './install';

/**
 * The plugins of `EXPO_CONFIG_PLUGINS` that `expo install` would have written: the ones whose package has a plugin file
 * (`app.plugin.js`) where Node resolves it from the app folder (its `node_modules`, then those of the folders above, as in a
 * monorepo). Only the existence of the file is asked; nothing is read or run. A package that is not there is left out, as
 * Expo leaves it out: a plugin Expo cannot resolve stops `expo prebuild`.
 */
export function expoPluginsToWrite(io: FsIo, root: string): string[] {
  const found = (name: string): boolean => {
    for (let dir = io.path.resolve(root); ; ) {
      try {
        if (io.fs.statSync(io.path.join(dir, 'node_modules', name, 'app.plugin.js')).isFile()) return true;
      } catch {
        // not in this folder
      }
      const up = io.path.dirname(dir);
      if (up === dir) return false;
      dir = up;
    }
  };
  return EXPO_CONFIG_PLUGINS.filter(found);
}
import { EditChain, setJsonValue, type JsonSet } from './json-set';

export interface ConfigPlanInput {
  io: FsIo & { platform: string };
  root: string;
  /** What `expo install` added to each JSON config (file name to names); empty when it did not run. */
  expoAdded: Map<string, string[]>;
  say(stream: 'out' | 'err', text: string): void;
  dryRun: boolean;
  /** Values that go into the same JSON config as the plugin (identity of the app, the EAS project, the Firebase files). */
  sets?: JsonSet[];
}

export interface ConfigPlan {
  items: PlanItem[];
  manual: ManualStep[];
  checks: string[];
  /** The config file the plugin goes to (JSON or code), when there is one. */
  file: string | null;
  /** `extra.eas.projectId`, when the JSON config sets it. */
  projectId: string | undefined;
  /** The JSON config the wizard could not read. */
  unreadable: string;
  dynamic: string | undefined;
  jsonConfig: string | undefined;
  /** The `ios` and `android` folders that exist, as they are named on disk. */
  nativeFolders: string[];
}

const parseJson = (text: string): unknown => JSON.parse(String(text).replace(/^﻿/, ''));
const quoteAll = (names: string[]): string => names.map((name) => `"${name}"`).join(', ');
const reasonOf = (error: unknown): string => String((error as { code?: unknown; message?: unknown } | null)?.code ?? (error as { message?: unknown } | null)?.message ?? error);

/** The text of the bytes when they are valid UTF-8 (a byte order mark is kept as U+FEFF), else `null`. */
function strictUtf8(bytes: Buffer): string | null {
  const text = bytes.toString('utf8');
  return Buffer.from(text, 'utf8').equals(bytes) ? text : null;
}

const specifierOf = (entry: unknown): unknown => (Array.isArray(entry) ? entry[0] : entry);

/** The first entry of `plugins` that is this plugin written with a backslash. */
function backslashPlugin(plugins: unknown, platformPath: { normalize(path: string): string }): unknown {
  if (!Array.isArray(plugins)) return undefined;
  return plugins.find((entry) => isEspressoPlugin(entry, platformPath) && String(specifierOf(entry)).includes('\\'));
}

export function planExpoConfig(input: ConfigPlanInput): ConfigPlan {
  const { io, root, expoAdded, say } = input;
  const items: PlanItem[] = [];
  const manual: ManualStep[] = [];
  const checks: string[] = [];
  const folder = listDir(io, root);
  const dynamic = findFile(folder, CODE_CONFIGS);
  const jsonConfig = findFile(folder, ['app.config.json', 'app.json']);
  const plan: ConfigPlan = { items, manual, checks, file: null, projectId: undefined, unreadable: '', dynamic, jsonConfig, nativeFolders: [] };
  const leaveSets = (name: string): void => {
    for (const set of input.sets ?? []) manual.push({ id: `expo-set-${set.path.join('-')}`, label: set.label, line: `set ${set.label} to "${set.value}" in ${name}` });
  };
  const nativeFolders = ['ios', 'android'].map((name) => findFolder(folder, name)).filter((name): name is string => Boolean(name));
  plan.nativeFolders = nativeFolders;

  /** A plugin written with a backslash in `file`. Off Windows Expo cannot resolve it: a manual step, the file left alone. */
  const reportBackslash = (file: string, entry: unknown, alsoAdd: string[] = []): boolean => {
    const spelled = JSON.stringify(specifierOf(entry));
    if (io.platform === 'win32') {
      say('out', `      ${file} lists the plugin as ${spelled}, written with "\\": that resolves on Windows, but EAS Build runs on Linux or macOS, where Expo cannot resolve it. Write it as "${PLUGIN}".\n`);
      checks.push(`Check ${file}: the plugin is written with "\\" (${spelled}), and EAS Build (Linux or macOS) needs "${PLUGIN}" with "/".`);
      return false;
    }
    say(
      'err',
      `[espresso-notify] ${file} lists the plugin as ${spelled}, a path written with "\\". Expo cannot resolve that on macOS and Linux ` +
        `(EAS Build runs there), so the file was left alone. Write it as "${PLUGIN}" (with "/") yourself.\n`,
    );
    const more = alsoAdd.length > 0 ? ` and add ${alsoAdd.map((name) => `"${name}"`).join(', ')} to the same list` : '';
    manual.push({
      id: 'expo-config',
      label: file,
      line: `write the plugin as "${PLUGIN}" (with "/", not "\\") in the "plugins" list of ${file}${more}: Expo cannot resolve ${spelled} on macOS and Linux, where EAS Build runs`,
    });
    return true;
  };

  if (dynamic) {
    let bytes: Buffer | null = null;
    // A link (wherever it points) or a path outside the app is neither read nor planned: the file the diff would show is not
    // the file the wizard would write (WAC-14). It becomes one manual step with the exact lines, as a shape it cannot read.
    const within = resolveWithin(io, root, io.path.join(root, dynamic));
    const refused = within.ok
      ? undefined
      : within.reason === 'symlink'
        ? 'it is, or is inside, a symbolic link'
        : within.reason === 'outside'
          ? 'it is outside the app folder'
          : 'the app folder cannot be read';
    if (!refused) {
      try {
        bytes = io.fs.readFileSync(io.path.join(root, dynamic));
      } catch {
        // unreadable: treated as not mentioning the plugin
      }
    }
    let json: { name: string; text: string | null } | null = null;
    if (jsonConfig) {
      let text: string | null = null;
      try {
        text = io.fs.readFileSync(io.path.join(root, jsonConfig)).toString('utf8');
      } catch {
        // unreadable: no proof
      }
      json = { name: jsonConfig, text };
    }
    // `expo install` cannot write plugins into code: the wizard writes its own and the ones Expo would have added (WAC-08).
    const fromExpo = expoPluginsToWrite(io, root);
    const all = input.sets ?? [];
    const codeSets = all.filter((set) => set.target === 'code');
    const jsonSets = all.filter((set) => set.target !== 'code');
    const outcome = planCodeConfig({ name: dynamic, bytes, refused, json, platform: io.platform, pathModule: io.path, plugins: [PLUGIN, ...fromExpo], sets: codeSets });
    for (const line of outcome.lines) say(line.stream, `${line.text}\n`);
    checks.push(...outcome.checks);
    const codeFile = io.path.join(root, dynamic);
    if (outcome.result.kind === 'edit') {
      // the plugins and the identity values written into the code (WAC-01..10, WAC-18)
      const added = outcome.added ?? [];
      const setsDone = codeSets.filter((set) => outcome.setsDone?.includes(set.label));
      const done = [
        ...(added.length > 0 ? [`      Added ${quoteAll(added)} to the plugins in ${dynamic}.`] : []),
        ...setsDone.map((set) => `      Set ${set.label} to "${set.value}" in ${dynamic}.`),
      ];
      const would = [
        ...(added.length > 0 ? [`      Would add ${quoteAll(added)} to the plugins in ${dynamic}.`] : []),
        ...setsDone.map((set) => `      Would set ${set.label} to "${set.value}" in ${dynamic}.`),
      ];
      items.push({ id: 'expo-config', file: codeFile, label: dynamic, result: outcome.result, done: done.join('\n'), would: would.join('\n') });
    } else if (outcome.result.kind === 'manual') {
      manual.push({ id: 'expo-config', label: dynamic, line: outcome.result.why });
    }
    const codeLeft = outcome.result.kind === 'manual' ? codeSets : codeSets.filter((set) => !outcome.setsDone?.includes(set.label));
    for (const set of codeLeft) manual.push({ id: `expo-set-${set.path.join('-')}`, label: set.label, line: `set ${set.label} to "${set.value}" in ${dynamic}` });
    if (jsonConfig && (outcome.route === 'json' || jsonSets.length > 0)) {
      // The code spreads the config Expo reads from the JSON file: the plugins (when the code sets none, WAC-06) and the
      // values the code leaves to it go into that file, through the JSON engine.
      const jsonPlan = planJsonConfig(input, { ...plan, items: [], manual: [] }, jsonConfig, jsonSets, fromExpo, reportBackslash, outcome.route === 'json');
      items.push(...jsonPlan.items);
      manual.push(...jsonPlan.manual);
      plan.unreadable = jsonPlan.unreadable;
      plan.projectId = jsonPlan.projectId;
      plan.file = outcome.route === 'json' ? jsonPlan.file : codeFile;
    } else {
      plan.file = codeFile;
      for (const set of jsonSets) manual.push({ id: `expo-set-${set.path.join('-')}`, label: set.label, line: `set ${set.label} to "${set.value}" in ${dynamic}` });
    }
    return plan;
  }

  if (!jsonConfig) {
    say('err', `[espresso-notify] There is no app.json, app.config.json or app.config.js here. Add the plugin to the Expo config of the app yourself:\n  "plugins": ["${PLUGIN}"]\n`);
    manual.push({ id: 'expo-config', label: 'Expo config', line: `add "${PLUGIN}" to the "plugins" list of the Expo config of the app` });
    leaveSets('the Expo config of the app');
    return plan;
  }

  return planJsonConfig(input, plan, jsonConfig, input.sets ?? [], [], reportBackslash, true);
}

/**
 * The plugins (and the values of `sets`) in the JSON config `jsonConfig`, as inserted text. `codeAdds` are plugins the wizard
 * writes because a config that is code kept `expo install` from writing them.
 */
function planJsonConfig(
  input: ConfigPlanInput,
  plan: ConfigPlan,
  jsonConfig: string,
  sets: JsonSet[],
  codeAdds: readonly string[],
  reportBackslash: (file: string, entry: unknown, alsoAdd?: string[]) => boolean,
  /** False when the plugins go into the code and only `sets` go into the JSON file. */
  withPlugins: boolean,
): ConfigPlan {
  const { io, root, expoAdded, say } = input;
  const { items, manual } = plan;
  const leaveSets = (name: string): void => {
    for (const set of sets) manual.push({ id: `expo-set-${set.path.join('-')}`, label: set.label, line: `set ${set.label} to "${set.value}" in ${name}` });
  };
  const configPath = io.path.join(root, jsonConfig);
  plan.file = configPath;
  let bytes: Buffer;
  try {
    bytes = io.fs.readFileSync(configPath);
  } catch (error) {
    if (withPlugins) {
      say('err', `[espresso-notify] ${jsonConfig} could not be read (${reasonOf(error)}). Add "${PLUGIN}" to "plugins" yourself.\n`);
      manual.push({ id: 'expo-config', label: jsonConfig, line: `add "${PLUGIN}" to the "plugins" list of ${jsonConfig}` });
    }
    leaveSets(jsonConfig);
    return plan;
  }
  const text = strictUtf8(bytes);
  // The plugins `expo install` added to this file (it was put back as written): they go in as text, with ours last.
  const fromExpo = [...new Set([...(expoAdded.get(jsonConfig) ?? []), ...codeAdds])].filter((name) => !isEspressoPlugin(name, io.path));
  if (text === null) {
    // Not UTF-8 (a legacy code page, UTF-16): writing it back would change bytes the person did not touch.
    const lines = [...fromExpo, PLUGIN];
    plan.unreadable = jsonConfig;
    if (withPlugins) {
      say('err', `[espresso-notify] ${jsonConfig} is not saved as UTF-8 text (a legacy code page or UTF-16, maybe), so it was left alone. Add ${quoteAll(lines)} to "plugins" yourself.\n`);
      manual.push({ id: 'expo-config', label: jsonConfig, line: `add ${quoteAll(lines)} to the "plugins" list of ${jsonConfig}` });
    }
    leaveSets(jsonConfig);
    return plan;
  }
  let json: unknown;
  try {
    json = parseJson(text);
  } catch {
    const relaxed = isJson5Like(text);
    plan.unreadable = jsonConfig;
    const reason = relaxed
      ? `${jsonConfig} has comments or a trailing comma. Expo accepts that, but the wizard reads plain JSON only and would lose the comments if it rewrote the file,`
      : `${jsonConfig} is not valid JSON,`;
    const lines = [...fromExpo, PLUGIN];
    if (withPlugins) {
      say('err', `[espresso-notify] ${reason} so it was left alone. Add ${quoteAll(lines)} to "plugins" yourself.\n`);
      manual.push({ id: 'expo-config', label: jsonConfig, line: `add ${quoteAll(lines)} to the "plugins" list of ${jsonConfig}` });
    }
    leaveSets(jsonConfig);
    return plan;
  }

  const plain = json !== null && typeof json === 'object' && !Array.isArray(json);
  const root0 = json as Record<string, unknown>;
  const target = (plain && root0.expo && typeof root0.expo === 'object' && !Array.isArray(root0.expo) ? root0.expo : json) as Record<string, unknown>;
  const extra = plain ? (target.extra as { eas?: { projectId?: string } } | undefined) : undefined;
  plan.projectId = extra?.eas?.projectId;
  // an "expo" that is present and is not null or an object is what Expo reads, so the root proves nothing
  const expoIsNotAnObject = plain && root0.expo !== undefined && root0.expo !== null && target === json;
  const listed = plain && !expoIsNotAnObject && Array.isArray(target.plugins) ? (target.plugins as unknown[]) : [];
  const fromExpoToAdd = fromExpo.filter((name) => !listed.some((entry) => JSON.stringify(entry) === JSON.stringify(name)));
  const lines = withPlugins ? [...fromExpoToAdd, ...(listed.some((entry) => isEspressoPlugin(entry, io.path)) ? [] : [PLUGIN])] : [];
  const backslashed = withPlugins ? backslashPlugin(listed, io.path) : undefined;
  if (backslashed !== undefined && reportBackslash(jsonConfig, backslashed, fromExpoToAdd)) {
    // left alone: Expo cannot resolve the entry here, so the person writes it with "/" (a manual step)
    leaveSets(jsonConfig);
    return plan;
  }
  const setManual = (set: JsonSet): ManualStep => ({ id: `expo-set-${set.path.join('-')}`, label: set.label, line: `set ${set.label} to "${set.value}" in ${jsonConfig}` });
  if (lines.length === 0 && withPlugins) {
    if (backslashed === undefined && sets.length === 0) say('out', `      ${jsonConfig} already lists the plugin: nothing to do.\n`);
  }
  // The plugins are put in by inserting text: the file is never written again from the parsed object, which would change
  // values the person wrote (1.0, a big integer, an escape, a repeated key).
  const chain = new EditChain(text);
  const done: string[] = [];
  const would: string[] = [];
  if (lines.length > 0) {
    const edit = addPluginsToJsonText(text, lines);
    if ('problem' in edit) {
      say('err', `[espresso-notify] ${jsonConfig} ${edit.problem}, so it was left alone. Add ${quoteAll(lines)} to "plugins" yourself.\n`);
      manual.push({ id: 'expo-config', label: jsonConfig, line: `add ${quoteAll(lines)} to the "plugins" list of ${jsonConfig}` });
      for (const set of sets) manual.push(setManual(set));
      return plan;
    }
    chain.accept(edit.text, 'plugins');
    done.push(`      Added ${quoteAll(lines)} to expo.plugins in ${jsonConfig}.`);
    would.push(`      Would add ${quoteAll(lines)} to expo.plugins in ${jsonConfig}.`);
  }
  for (const set of sets) {
    const result = setJsonValue(chain.text, set);
    if ('already' in result) continue;
    if ('problem' in result) {
      say('err', `[espresso-notify] ${jsonConfig} ${result.problem}, so ${set.label} was not written. Set it yourself.\n`);
      manual.push(setManual(set));
      continue;
    }
    chain.accept(result.text, set.label);
    done.push(`      Set ${set.label} to "${set.value}" in ${jsonConfig}.`);
    would.push(`      Would set ${set.label} to "${set.value}" in ${jsonConfig}.`);
  }
  const splices = chain.splices(`list the plugin and set ${sets.length} value(s) in ${jsonConfig}`);
  if (splices.length === 0) return plan;
  if (input.dryRun) {
    const unwritable = whyNotWritable(io, configPath);
    if (unwritable !== null) {
      // a read-only file: the real run could not write it either, so the dry run says so and ends with 2
      say('err', `[espresso-notify] ${jsonConfig} could not be written (${unwritable}), so it would be left alone. Add ${quoteAll(lines)} to "plugins" yourself.\n`);
      manual.push({ id: 'expo-config', label: jsonConfig, line: `add ${quoteAll(lines)} to the "plugins" list of ${jsonConfig}` });
      return plan;
    }
  }
  items.push({ id: 'expo-config', file: configPath, label: jsonConfig, result: { kind: 'edit', splices }, done: done.join('\n'), would: would.join('\n') });
  return plan;
}

/** Why `file` cannot be written (`EACCES`, `EROFS`), or `null` when it can; a file system that cannot be asked says it can. */
function whyNotWritable(io: FsIo, file: string): string | null {
  if (!io.fs.accessSync) return null;
  try {
    io.fs.accessSync(file, 2);
    return null;
  } catch (error) {
    return reasonOf(error);
  }
}

/** What the wizard says when the app already has `ios/` or `android/`: the plugin changes them only at the next prebuild. */
export function prebuildNotice(nativeFolders: string[]): string[] {
  if (nativeFolders.length === 0) return [];
  const many = nativeFolders.length > 1;
  return [
    `      The ${nativeFolders.map((name) => `${name}/`).join(' and ')} folder${many ? 's' : ''} already exist${many ? '' : 's'}: the plugin changes the native projects only when you run`,
    '      `npx expo prebuild`, so run it after this step. Do not add --clean if you keep changes of your own in those folders:',
    '      it builds them again from nothing.',
  ];
}
