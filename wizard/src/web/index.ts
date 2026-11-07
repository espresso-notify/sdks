/**
 * The web flow as a plan (SWW-01, SWW-05): the package the app installs, the service worker copied from it, the client module,
 * the component or plugin of the framework and the one `import` in the entry point. The command (`npm install`) runs after
 * the confirmation, and the worker, which only exists once the package is in `node_modules`, comes back from it as an edit
 * that depends on the install. The engine knows none of this: it receives a `Plan` like the one of Expo and React Native.
 */
import { allDependencies, type FsIo } from '../detect/fsutil';
import type { Options } from '../args';
import type { Detection } from '../detect';
import { differentKeyNote } from '../js/config-file';
import type { Integration } from '../integrations';
import type { InstallStep, ManualStep, Plan, PlanItem } from '../plan';
import type { PlanContext } from '../run';
import type { Io } from '../spawn';
import { buttonSnippet, clientBody, planClientFile, planNextComponent, planNuxtPlugin, type CreatedPlan, type Language } from './client-module';
import type { WebDetection } from './detect';
import { detectedMessage, exhaustive } from './detect';
import { inspectWeb } from './closing-facts';
import { editsEntry, planEntry, type EntryPlan } from './entry';
import { planAstro } from './astro-layout';
import { planReactEntry } from './react-entry';
import { planNextLayout } from './next-app';
import { dryRunLine, originsLeft, originsStep, suggestOrigins } from './origins';
import { PACKAGE_NAME, readPackageWorker, WORKER_STEP_ID } from './service-worker';
import { webInstallStep, workerOutcome } from './install';
import './undo';

export { PACKAGE_NAME };

/** What the wizard does with the code of each framework. */
export type Strategy = 'files' | 'snippet' | 'page';

/**
 * `files`: the module, the framework's piece and the import; `snippet`: the package and the worker, and the module is printed;
 * `page`: no bundler, the worker only. Only a framework the wizard has no strategy for (Gatsby, Docusaurus, Eleventy, Qwik, any
 * other bundler) is `snippet` (SWF-08).
 */
export function strategyOf(web: Pick<WebDetection, 'framework' | 'entry' | 'hasBundler'>): Strategy {
  if (!web.hasBundler) return 'page';
  switch (web.framework) {
    case 'other':
      return 'snippet';
    case 'next':
    case 'nuxt':
    case 'sveltekit':
    case 'angular':
    case 'cra':
    case 'vite':
    case 'vue-cli':
    case 'solidstart':
    case 'remix':
    case 'react-router':
    case 'astro':
    case 'plain':
      return 'files';
    default:
      return exhaustive(web.framework);
  }
}

const itemOf = (id: string, plan: { file: string; rel: string; create: boolean; result: PlanItem['result'] }): PlanItem => ({
  id,
  file: plan.file,
  label: plan.rel,
  create: plan.create,
  result: plan.result,
  done: `${plan.create ? 'Created' : 'Changed'} ${plan.rel}.`,
  would: `Would ${plan.create ? 'create' : 'change'}: ${plan.rel}`,
});

const fromCreated = (id: string, plan: CreatedPlan): PlanItem => itemOf(id, plan);

/** The words of the step by hand that gives the module to a page the wizard does not edit. */
function snippetStep(web: WebDetection, key: string, language: Language): ManualStep {
  const where =
    web.framework === 'plain'
      ? 'This page has no bundler, so the package cannot be imported from a script tag. Add a bundler (for example Vite), then import this module once where your app starts'
      : web.label === 'Gatsby'
        ? 'The wizard does not edit the code of Gatsby. Put this in a module and import it from gatsby-browser.js, which Gatsby runs only in the browser when the site starts'
        : `The wizard does not edit the code of ${web.label}. Put this in a module and import it once where your app starts in the browser`;
  return { id: 'web-client', label: 'client module', line: `${where}:\n\n${clientBody(key, language).trimEnd().split('\n').map((l) => `    ${l}`).join('\n')}\n\n  and call it from a click: ${buttonSnippet(web)}` };
}

export async function planWeb(ctx: PlanContext): Promise<Plan> {
  const { io, options, detection, key, probe, givenKey } = ctx;
  const web = detection.web as WebDetection;
  const root = detection.root;
  const language = detection.language;
  const say = (text: string): void => {
    if (!probe) io.out(text);
  };
  const plan: Plan = { items: [], manual: [], installs: [], checks: [], notes: [] };
  const strategy = strategyOf(web);

  // The package and the worker.
  const deps = allDependencies(detection.pkg);
  const bringsPackage = strategy !== 'page' && web.hasPackageJson;
  const found = readPackageWorker(io, root);
  if (bringsPackage && (deps[PACKAGE_NAME] === undefined || (!found.ok && found.reason === 'not-installed'))) {
    plan.installs!.push(webInstallStep(io, root, detection.packageManager, web));
  } else if (found.ok || bringsPackage) {
    const outcome = workerOutcome(io, root, web);
    if (outcome.stop !== undefined) {
      plan.manual.push({ id: WORKER_STEP_ID, label: 'service worker', line: outcome.stop.replace(/^\[espresso-notify\] /, '') });
    } else {
      plan.items.push(...outcome.late);
      plan.manual.push(...outcome.manual);
      plan.checks!.push(...outcome.checks);
    }
  } else {
    // A page without a bundler and without the package: the worker is a step by hand with the exact place.
    plan.manual.push({ id: WORKER_STEP_ID, label: 'service worker', line: workerByHand(web) });
  }

  // The code.
  if (web.sdkImported) {
    say(`      The entry point already imports ${PACKAGE_NAME}; the wizard left the code as it is.\n`);
  } else if (options.skipCode) {
    say('      Put this module where your app starts in the browser. The key is public and is not saved anywhere else:\n\n');
    say(`${clientBody(key, language).trimEnd().split('\n').map((l) => `        ${l}`).join('\n')}\n\n`);
  } else if (strategy === 'files') {
    planFiles(io, root, web, detection, { key, language, probe, givenKey }, plan);
  } else {
    plan.manual.push(snippetStep(web, key, language));
  }

  // The sites that may use the key (SWW-04): recorded by the page of the dashboard, else a step by hand.
  const exchange = ctx.exchange;
  if (!probe && exchange && exchange.result.source !== 'dry-run') {
    const added = exchange.result.source === 'browser' ? exchange.result.originsAdded : undefined;
    if (added && added.length > 0) say(`      Allowed web origins recorded in the dashboard: ${added.join(', ')}\n`);
    const left = originsLeft(exchange.offered, added);
    if (added !== undefined && left.length > 0 && added.length > 0) say(`      Not recorded (you did not allow them): ${left.join(', ')}\n`);
    const step = originsStep(exchange.offered, added);
    if (step) plan.manual.push(step);
  }
  return plan;
}

function planFiles(io: FsIo, root: string, web: WebDetection, detection: Detection, input: { key: string; language: Language; probe: boolean; givenKey?: string }, plan: Plan): void {
  const { key, language, probe, givenKey } = input;
  const client = planClientFile(io, root, { language, key, probe, givenKey });
  if (client.differs) plan.notes!.push(differentKeyNote(client.rel));
  plan.items.push(itemOf('web-client', client));
  const folder = io.path.dirname(client.moduleFile);

  if (web.framework === 'nuxt') {
    plan.items.push(fromCreated('web-plugin', planNuxtPlugin(io, root, client.moduleFile, language)));
    return;
  }
  if (web.framework === 'next' && web.router === 'app') {
    const component = planNextComponent(io, root, folder, language);
    plan.items.push(fromCreated('web-component-file', component));
    const layout = planNextLayout(io, root, web.entry, component.file);
    plan.items.push({ id: 'web-layout', file: layout.file ?? io.path.join(root, layout.rel), label: layout.rel, result: layout.result, done: `Changed ${layout.rel}.`, would: `Would change: ${layout.rel}` });
    return;
  }
  if (web.framework === 'astro') {
    const layout = planAstro(io, root, web, client.moduleFile);
    plan.items.push(entryItem(root, io, layout));
    return;
  }
  if (web.framework === 'remix' || web.framework === 'react-router') {
    const entry = planReactEntry(io, root, web, client.moduleFile, language);
    plan.items.push(entryItem(root, io, entry));
    if (entry.create && entry.result.kind === 'edit') plan.notes!.push(createdEntryNote(entry, web.label));
    return;
  }
  if (editsEntry(web) || web.framework === 'sveltekit' || web.framework === 'next') {
    const entry = planEntry(io, root, web, client.moduleFile, language);
    plan.items.push({ id: 'web-entry', file: entry.file ?? io.path.join(root, entry.rel), label: entry.rel, create: entry.create, result: entry.result, done: `${entry.create ? 'Created' : 'Changed'} ${entry.rel}.`, would: `Would ${entry.create ? 'create' : 'change'}: ${entry.rel}` });
  }
}

/** The closing says which browser entry the wizard made, because the app had none and the file now exists (SWF-06.5). */
const createdEntryNote = (entry: EntryPlan, label: string): string =>
  `Created ${entry.rel}, the browser entry of ${label}, because the app had none. It holds the default of ${label} and the client import; \`--undo\` deletes it.`;

const entryItem = (root: string, io: FsIo, entry: EntryPlan): PlanItem => ({
  id: 'web-entry',
  file: entry.file ?? io.path.join(root, entry.rel),
  label: entry.rel,
  create: entry.create,
  result: entry.result,
  done: `${entry.create ? 'Created' : 'Changed'} ${entry.rel}.`,
  would: `Would ${entry.create ? 'create' : 'change'}: ${entry.rel}`,
});

/** The worker of a page that has no package: where it goes and how to get it. */
function workerByHand(web: Pick<WebDetection, 'publicDir' | 'publicManual'>): string {
  const folder = web.publicDir ?? web.publicManual?.path.replace(/\/push\/espressonotify\/.*$/, '') ?? 'public';
  return `Copy the service worker into the folder your server serves at the root: run \`npx ${PACKAGE_NAME} public ${folder === '' ? '.' : folder}\`. It must answer at /push/espressonotify/espresso-notify-sw.js.`;
}

export const detectedWeb = (detection: Detection): string => (detection.web ? detectedMessage(detection.web) : 'Detected a web app.');

/**
 * Before the browser opens: the sites offered to the page of the dashboard, from the development port, `--origin` and, with a
 * person at the terminal, the address of the site. A dry run only says what it would offer; it asks nothing.
 */
export async function beginWeb(io: Io, options: Options, detection: Detection): Promise<{ ok: true; origins: string[] } | { ok: false; code: 1 }> {
  const web = detection.web as WebDetection;
  const suggested = await suggestOrigins(io, { origins: options.origins, yes: options.yes || options.dryRun }, web);
  if (!suggested.ok) return suggested;
  if (options.dryRun) io.out(`${dryRunLine(suggested.origins)}\n`);
  return { ok: true, origins: suggested.origins };
}

export const webIntegration: Integration = {
  name: 'web',
  kind: 'web',
  detected: detectedWeb,
  plan: planWeb,
  inspect: inspectWeb,
  begin: async (io, options, detection) => {
    const begun = await beginWeb(io, options, detection);
    return begun.ok ? { ok: true, login: { web: { origins: begun.origins } }, offered: begun.origins } : begun;
  },
};
