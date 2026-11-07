/**
 * The React Native flow without Expo as a plan: the packages, the file that holds the key, the hook in the root component,
 * the background handler of `index.js`, and the native files of iOS and Android (planned in `native.ts`). The app is not
 * built or run here.
 */
import { allDependencies, isDir } from '../detect/fsutil';
import { differentKeyNote, planConfigFile } from '../js/config-file';
import { hookSnippet } from '../js/hook-snippet';
import { planIndexBackground } from '../js/index-background-handler';
import { planRootComponent } from '../js/root-component';
import type { InstallOutcome, Plan, PlanItem } from '../plan';
import type { PlanContext } from '../run';
import { legacyChecks, legacyUndoHandler } from '../engine/legacy-marks';
import { registerUndoHandler } from '../engine/undo';
import { bareInstallStep, planBareInstall } from './install';
import { pbxprojUndoHandler } from './ios/pbxproj/undo';
import { offerPodInstall } from './ios/podfile';
import { podLockCheck } from './ios/pod-lock';
import { ORDER, planAndroid, planIos, toItems, type Part } from './native';

// `--undo` reads the Xcode project through its own handler: the objects the wizard added to `project.pbxproj` carry no marks.
registerUndoHandler(pbxprojUndoHandler);
// ... and the blocks the wizard of 0.1.0 left, which have no hash: shown, and removed only when the person says yes.
registerUndoHandler(legacyUndoHandler);

/** The plan of an app without Expo. */
export async function planBare(ctx: PlanContext): Promise<Plan> {
  const { io, options, detection, key, probe, givenKey } = ctx;
  const root = detection.root;
  const say = (text: string): void => {
    if (!probe) io.out(text);
  };
  const plan: Plan = { items: [], manual: [], installs: [], checks: [] };
  const rn = detection.reactNative;
  if (!rn) {
    plan.manual.push({ id: 'react-native-version', label: 'package.json', line: 'The wizard could not tell the React Native version. Run your package manager install so that react-native is in node_modules, then run the wizard again.' });
    return plan;
  }
  const deps = allDependencies(detection.pkg);
  const install = planBareInstall({ io, root, manager: detection.packageManager, reactNative: rn, deps });
  if ('unsupported' in install) {
    plan.manual.push({ id: 'react-native-version', label: 'package.json', line: install.unsupported });
    return plan;
  }
  plan.manual.push(...install.manual);
  plan.checks!.push(...install.checks);
  const step = bareInstallStep(io, root, install);
  if (step) plan.installs!.push(step);

  const parts: Part[] = [];
  const codeItems: PlanItem[] = [];
  if (options.skipCode) {
    say('      Render this once at the root of the app, inside your auth provider. The key is not saved anywhere:\n\n');
    say(`${hookSnippet(key).split('\n').map((l) => (l ? `        ${l}` : l)).join('\n')}\n\n`);
  } else {
    const cfg = planConfigFile(io, root, { rootComponent: detection.rootComponent, key, probe, givenKey });
    if (cfg.differs) (plan.notes ??= []).push(differentKeyNote(cfg.rel));
    const rootPlan = planRootComponent(io, root, 'bare', { configFile: cfg.file });
    const background = planIndexBackground(io, root);
    codeItems.push(
      { id: 'config-file', file: cfg.file, label: cfg.rel, create: cfg.create, result: cfg.result },
      { id: 'root-hook', file: rootPlan.file ?? io.path.join(root, rootPlan.rel), label: rootPlan.rel, result: rootPlan.result },
      { id: 'bg-handler', file: background.file ?? io.path.join(root, background.rel), label: background.rel, result: background.result },
    );
    plan.checks!.push(...rootPlan.checks);
    for (const note of rootPlan.notes) say(`      ${note}\n`);
  }

  const hasIos = isDir(io, io.path.join(root, 'ios'));
  const hasAndroid = isDir(io, io.path.join(root, 'android'));
  let pods = false;
  if (hasIos) {
    const ios = planIos(io, root, install.firebaseMajor);
    parts.push(...ios.parts);
    pods = ios.pods;
  } else say('      There is no ios/ folder: the iOS steps are left to you.\n');
  if (hasAndroid) parts.push(...planAndroid(io, root));
  else say('      There is no android/ folder: the Android steps are left to you.\n');

  const native = toItems(parts, ORDER);
  plan.checks!.push(...legacyChecks([...codeItems, ...native]));
  plan.items.push(...codeItems);
  if (options.skipNative) {
    // The native files are read but not written. If any of them still needs a change, the app does not register without it.
    const pending = native.filter((item) => item.result.kind !== 'already');
    if (pending.length > 0) {
      plan.manual.push({
        id: 'skip-native',
        label: 'native files',
        line: `--skip-native left these native files as they are, and the app does not register devices until they are changed: ${pending.map((item) => item.label ?? item.id).join(', ')}. Run the wizard again without --skip-native.`,
      });
    }
  } else {
    plan.items.push(...native);
    if (hasIos && pods) {
      const podsIo = io;
      plan.after = async (): Promise<InstallOutcome> => {
        const outcome = await offerPodInstall(podsIo, { root, pods: options.pods, yes: options.yes });
        const lock = outcome.status === 'ran' ? podLockCheck(podsIo, root) : null;
        return { late: [], manual: outcome.manual ? [outcome.manual] : [], checks: lock ? [lock] : [] };
      };
    }
  }
  return plan;
}
