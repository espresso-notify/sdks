/**
 * The Expo flow as a plan: what is installed, what goes into the Expo config, the identity of the app, the file that holds
 * the key and the hook in the root component. The commands (`expo install`, `eas init`) run after the confirmation and the
 * edits that depend on them are made once they are done.
 */
import { allDependencies, listDir } from '../detect/fsutil';
import { findFile } from '../engine/json-insert';
import { differentKeyNote, planConfigFile } from '../js/config-file';
import { hookSnippet } from '../js/hook-snippet';
import { MAX_SOURCE_BYTES, planRootComponent } from '../js/root-component';
import type { InstallOutcome, InstallStep, ManualStep, Plan, PlanItem } from '../plan';
import { canAsk } from '../preflight';
import type { PlanContext } from '../run';
import { EAS_INIT_COMMAND, planIdentity, runEasInit } from './app-identity';
import { planExpoConfig, prebuildNotice, type ConfigPlan } from './config-plugin';
import { planNativeDirect } from './native-direct';
import { CODE_CONFIGS, installCommand, missingPackages, runExpoInstall } from './install';
import type { JsonSet } from './json-set';

export { hookSnippet };

export async function planExpo(ctx: PlanContext): Promise<Plan> {
  const { io, options, detection, key, probe, givenKey } = ctx;
  const root = detection.root;
  const say = (stream: 'out' | 'err', text: string): void => {
    if (probe) return;
    if (stream === 'out') io.out(text);
    else io.err(text);
  };
  const plan: Plan = { items: [], manual: [], installs: [], checks: [] };
  const missing = missingPackages(allDependencies(detection.pkg));
  const folder = listDir(io, root);
  const jsonName = findFile(folder, ['app.config.json', 'app.json']);
  const dynamic = findFile(folder, CODE_CONFIGS);
  let jsonText: string | null = null;
  if (jsonName) {
    try {
      jsonText = io.fs.readFileSync(io.path.join(root, jsonName)).toString('utf8');
    } catch {
      jsonText = null;
    }
  }
  // The config written as code, read as text only (UTF-8, under the size cap); never run (WAC-13).
  let codeText: string | null = null;
  if (dynamic) {
    try {
      const bytes = io.fs.readFileSync(io.path.join(root, dynamic));
      const text = bytes.toString('utf8');
      if (bytes.length <= MAX_SOURCE_BYTES && Buffer.from(text, 'utf8').equals(bytes)) codeText = text;
    } catch {
      codeText = null;
    }
  }
  const askable = canAsk(io, options) && !options.dryRun && !probe;

  const identity = await planIdentity({ io, root, json: jsonName && jsonText !== null ? { name: jsonName, text: jsonText } : null, dynamic, code: codeText, ask: askable });
  for (const line of identity.lines) say('out', `${line}\n`);
  if (identity.missing && canAsk(io, options) && !options.dryRun) plan.pending = true;
  plan.checks!.push(...identity.checks);

  let eas = false;
  if (identity.offerEas && askable) {
    const answer = await io.confirm(`The app has no EAS project yet. Create it now with \`${EAS_INIT_COMMAND}\`? It asks you to sign in to Expo itself.`, { defaultYes: true });
    eas = answer !== 'no';
    if (!eas) plan.manual.push({ id: 'eas-init', label: 'EAS project', line: `run \`${EAS_INIT_COMMAND}\` in this folder: it creates the EAS project and writes extra.eas.projectId` });
  } else if (identity.offerEas && probe) {
    plan.pending = true;
  }
  plan.manual.push(...identity.manual);

  const state = { expoAdded: new Map<string, string[]>(), easSets: [] as JsonSet[] };
  const build = (quiet: boolean): ConfigPlan =>
    planExpoConfig({ io, root, expoAdded: state.expoAdded, say: quiet || probe ? () => undefined : say, dryRun: options.dryRun, sets: [...identity.sets, ...state.easSets] });

  const installs: InstallStep[] = [];
  if (missing.length > 0) {
    installs.push({
      id: 'expo-install',
      command: installCommand(),
      preview: [],
      run: async (): Promise<InstallOutcome> => {
        const result = await runExpoInstall(io, root);
        state.expoAdded = result.expoAdded;
        return { stop: result.ok ? undefined : (result.stop ?? 'The install did not finish.'), late: [], manual: result.manual, checks: result.checks };
      },
    });
  }
  if (eas) {
    installs.push({
      id: 'eas-init',
      command: EAS_INIT_COMMAND,
      preview: [],
      run: async (): Promise<InstallOutcome> => {
        const result = await runEasInit(io, root, jsonName);
        const manual: ManualStep[] = [];
        if (result.ok) state.easSets = result.sets;
        else manual.push({ id: 'eas-init', label: 'EAS project', line: `${result.why ?? EAS_INIT_COMMAND}. Run \`${EAS_INIT_COMMAND}\` yourself in this folder` });
        return { late: [], manual, checks: [] };
      },
    });
  }

  let nativeFolders: string[] = [];
  if (installs.length === 0) {
    const config = build(false);
    nativeFolders = config.nativeFolders;
    plan.items.push(...config.items);
    plan.manual.push(...config.manual);
    plan.checks!.push(...config.checks);
    for (const line of prebuildNotice(config.nativeFolders)) say('out', `${line}\n`);
  } else {
    // The diff shows the config as it would be before the commands; what they really change is known only after they ran.
    const preview = build(options.dryRun ? false : true);
    nativeFolders = preview.nativeFolders;
    installs[0].preview = preview.items;
    if (options.dryRun) {
      plan.manual.push(...preview.manual);
      plan.checks!.push(...preview.checks);
    }
    for (const line of prebuildNotice(preview.nativeFolders)) say('out', `${line}\n`);
    plan.installs = installs;
    plan.finish = async (): Promise<InstallOutcome> => {
      const config = build(false);
      return { late: config.items, manual: config.manual, checks: config.checks };
    };
  }

  // The folders `ios/` and `android/` that the app keeps in its repository: the edits the plugin would make there at prebuild.
  const direct = await planNativeDirect({ io, root, options, probe, nativeFolders });
  plan.checks!.push(...direct.checks);

  if (options.skipCode) {
    plan.items.push(...direct.items);
    say('out', '      Render this once at the root of the app, inside your auth provider. The key is not saved anywhere:\n\n');
    say('out', `${hookSnippet(key).split('\n').map((l) => (l ? `        ${l}` : l)).join('\n')}\n\n`);
    return plan;
  }

  const rootComponent = detection.rootComponent;
  const cfg = planConfigFile(io, root, { rootComponent, key, probe, givenKey });
  if (cfg.differs) (plan.notes ??= []).push(differentKeyNote(cfg.rel));
  const rootPlan = planRootComponent(io, root, 'expo', { configFile: cfg.file });
  const configItem: PlanItem = { id: 'config-file', file: cfg.file, label: cfg.rel, create: cfg.create, result: cfg.result };
  const hookItem: PlanItem = { id: 'root-hook', file: rootPlan.file ?? io.path.join(root, rootPlan.rel), label: rootPlan.rel, result: rootPlan.result };
  plan.items.push(configItem, hookItem, ...direct.items);
  plan.checks!.push(...rootPlan.checks);
  for (const note of rootPlan.notes) say('out', `      ${note}\n`);
  return plan;
}
