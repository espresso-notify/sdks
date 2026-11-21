/**
 * The run, end to end: arguments, the Node floor, detection, the checks, the key, the plan, the diff and the confirmation,
 * the writes and the closing. What changes in the project is a `Plan` that a platform's planner builds from the detection;
 * the orchestrator knows nothing about Expo or React Native.
 */
import { HELP_TEXT, keyProblem, parseArgs, type Options, type Step } from './args';
import { ENDPOINTS, NODE_FLOOR, type Endpoints } from './constants';
import { closing, type Facts } from './credentials/closing';
import { detectProject, type Detection } from './detect';
import { assertWithin } from './engine/contain';
import { undo } from './engine/undo';
import { stripOldMarks } from './engine/strip-plan';
import { applySplices, diffFromSplices, SpliceError, type Splice } from './engine/splice';
import { writeFileAtomic, WriteError } from './engine/writer';
import { PLACEHOLDER_KEY, resolveEndpoints, type Credentials, type KeyOutcome, type KeyResult, type LoginConfig, type LoginState } from './login';
import { cancelSession, CANCEL_DEADLINE_MS } from './login/cancel';
import { billingWarning, confirmTarget } from './login/confirm-target';
import { obtainKey } from './login/key-source';
import { chooseIntegration, integrationOfKind, type Integration } from './integrations';
import { safeTerminal } from './engine/shell-path';
import type { InstallOutcome, ManualStep, Plan, PlanItem } from './plan';
import { canAsk, preflight } from './preflight';
import type { Io } from './spawn';
import { WIZARD_VERSION } from './version';

export interface PlanContext {
  io: Io;
  options: Options;
  detection: Detection;
  /** The key to write in code: the real one, the sample of a dry run, or the sample while probing. */
  key: string;
  /** True while the wizard only asks "is anything missing?": the key is not known and any `pk_` already in the files counts. */
  probe: boolean;
  /** The key given by `--key` or the variable (the variable wins), when it is a public key; only the probe uses it, to warn of a different one. */
  givenKey?: string;
  /** The web flow after the key is known: the sites offered to the dashboard and what the exchange answered. */
  exchange?: { offered: readonly string[]; result: KeyResult };
}

export type Planner = (context: PlanContext) => Promise<Plan>;

export interface RunDeps {
  endpoints?: Endpoints;
  planner?: Planner;
  /** Replaces the key step (tests). */
  login?: (io: Io, options: Options, endpoints: Endpoints, state: LoginState, config?: LoginConfig) => Promise<KeyOutcome>;
  nodeVersion?: string;
  /** Limit for telling the server about a cancel (2 s). */
  cancelDeadlineMs?: number;
}

const compareVersions = (a: string, b: string): number => {
  const left = a.split('.').map((n) => parseInt(n, 10) || 0);
  const right = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i += 1) if ((left[i] ?? 0) !== (right[i] ?? 0)) return (left[i] ?? 0) - (right[i] ?? 0);
  return 0;
};

/** The public key the person gave without the browser: the variable, else `--key`. A key that is not a public key is not used here (the key step refuses it). */
function givenKeyOf(io: Io, options: Options): string | undefined {
  const fromEnv = io.env.ESPRESSO_PUBLIC_KEY?.trim();
  const given = fromEnv ? fromEnv : options.key;
  return given !== undefined && keyProblem(given) === null ? given : undefined;
}

const relative = (io: Io, root: string, file: string): string => io.path.relative(root, file).split(io.path.sep).join('/') || file;

interface Prepared {
  item: PlanItem;
  rel: string;
  /** Where the file really is, once the guard of the root has looked at it. */
  real: string;
  original: Buffer;
  splices: Splice[];
}

function readOriginal(io: Io, item: PlanItem): Buffer {
  if (item.create) return Buffer.alloc(0);
  return io.fs.readFileSync(item.file);
}

export async function run(argv: string[], terminal: Io, deps: RunDeps = {}): Promise<number> {
  // Everything the wizard prints can carry text of the project (a folder name, a version, a line of a diff): a control character
  // that moves the terminal never reaches it.
  const io: Io = { ...terminal, out: (text) => terminal.out(safeTerminal(text)), err: (text) => terminal.err(safeTerminal(text)) };
  const options = parseArgs(argv);
  if (options.help) {
    io.out(HELP_TEXT(WIZARD_VERSION));
    return 0;
  }
  if (options.version) {
    io.out(`${WIZARD_VERSION}\n`);
    return 0;
  }
  if (options.error) {
    io.err(`${options.error}\n\n`);
    io.err(HELP_TEXT(WIZARD_VERSION));
    return 1;
  }
  const node = deps.nodeVersion ?? process.versions.node;
  if (compareVersions(node, NODE_FLOOR) < 0) {
    io.err(`[espresso-notify] This wizard needs Node ${NODE_FLOOR} or newer; you have ${node}.\n`);
    return 1;
  }
  const endpoints = resolveEndpoints(io, options, deps.endpoints ?? ENDPOINTS);
  if (!endpoints) return 1;

  if (options.undo) {
    return undo(io, { yes: options.yes, dryRun: options.dryRun, app: options.app, pm: options.pm });
  }

  const choice = chooseIntegration(options);
  if (!choice.ok) {
    io.err(`[espresso-notify] ${choice.message}\n`);
    return choice.code;
  }
  const detected = await detectProject(io, options, choice.integration ? { kind: choice.integration.kind, label: `-i ${choice.integration.name}` } : undefined);
  if (!detected.ok) return detected.code;
  const { detection } = detected;
  const integration = choice.integration ?? integrationOfKind(detection.kind);
  io.out(`${choice.integration ? `Setting up: ${integration.name}.` : typeof integration.detected === 'function' ? integration.detected(detection) : integration.detected}\n`);
  const base = deps.planner ?? integration.plan;
  // An app set up by 0.2.0 carries its comment lines: every plan, the read-only probe included, drops them (WNM-15).
  const planner: Planner = async (context) => stripOldMarks(io, detection.root, await base(context));
  // Is anything missing? Decided by reading only, before git is asked, the browser opens or the server is called: a project
  // that is already set up says so and exits, even when its tree has other uncommitted changes (SW2-02.12, .17).
  if (!options.dryRun) {
    const probe = await planner({ io, options, detection, key: PLACEHOLDER_KEY, probe: true, givenKey: givenKeyOf(io, options) });
    if (!probe.items.some((item) => item.result.kind === 'edit') && (probe.installs ?? []).length === 0 && !probe.pending) return close(io, integration.inspect(io, detection.root), detection.kind, stepsOf(io, detection, probe, new Map(), new Map()), probe.notes ?? [], probe.checks ?? []);
  }

  const checked = await preflight(io, options, detection);
  if (!checked.ok) return checked.code;
  const state: LoginState = { session: null };
  try {
    return await work(io, options, endpoints, detection, deps, planner, state, integration);
  } finally {
    checked.release();
  }
}

async function work(io: Io, options: Options, endpoints: Endpoints, detection: Detection, deps: RunDeps, planner: Planner, state: LoginState, integration: Integration): Promise<number> {
  const ask = canAsk(io, options);
  const login = deps.login ?? ((i: Io, o: Options, e: Endpoints, s: LoginState, c?: LoginConfig) => obtainKey(i, o, e, s, c));
  const interrupt = watchInterrupt(io, state);
  try {
    // Ctrl+C while the wizard waits for the browser: tell the server, say nothing was changed, exit 1.
    // What a platform asks before the browser opens (the sites a web app offers to the page of the dashboard).
    const begun = integration.begin ? await Promise.race([integration.begin(io, options, detection), interrupt.first]) : ({ ok: true } as { ok: true; login?: LoginConfig; offered?: string[] });
    if (begun === 'interrupted') {
      reportInterrupted(io, []);
      return 1;
    }
    if (!begun.ok) return begun.code;
    const waiting = await Promise.race([login(io, options, endpoints, state, begun.login), interrupt.first]);
    if (waiting === 'interrupted') {
      await cancelSession(io, state, deps.cancelDeadlineMs ?? CANCEL_DEADLINE_MS);
      reportInterrupted(io, []);
      return 1;
    }
    if (!waiting.ok) return interrupt.requested ? 1 : waiting.code;
    const target = await Promise.race([confirmTarget(io, options, endpoints, waiting.result, ask), interrupt.first]);
    if (target === 'interrupted') {
      reportInterrupted(io, []);
      return 1;
    }
    if (!target.ok) return target.code;
    const plan = await planner({ io, options, detection, key: waiting.result.key, probe: false, ...(begun.offered ? { exchange: { offered: begun.offered, result: waiting.result } } : {}) });
    return await execute(io, options, detection, integration, plan, ask, waiting.result, interrupt, [...(plan.notes ?? []), ...(waiting.result.billing === 'past_due' ? billingWarning(endpoints) : [])]);
  } finally {
    interrupt.stop();
  }
}

interface Interrupt {
  readonly requested: boolean;
  /** Resolves with `'interrupted'` on the first Ctrl+C and never otherwise. */
  first: Promise<'interrupted'>;
  stop(): void;
}

/** Listens for Ctrl+C from the first moment the wizard may wait or write until the run ends. A second press changes nothing. */
function watchInterrupt(io: Io, state: LoginState): Interrupt {
  let requested = false;
  let resolveFirst: (value: 'interrupted') => void = () => undefined;
  const first = new Promise<'interrupted'>((resolve) => {
    resolveFirst = resolve;
  });
  const stop = io.onInterrupt(() => {
    if (requested) return;
    requested = true;
    state.interrupted = true;
    resolveFirst('interrupted');
  });
  return {
    get requested() {
      return requested;
    },
    first,
    stop,
  };
}

function reportInterrupted(io: Io, written: string[]): void {
  io.out('\nInterrupted.\n');
  io.out(written.length > 0 ? `Changed: ${written.join(', ')}\n` : 'No file was changed.\n');
  io.out('Run the wizard with `--undo` to take back what it inserted.\n');
}

function stepsOf(io: Io, detection: Detection, plan: Plan, done: Map<string, 'done' | 'failed' | 'declined'>, why: Map<string, string>): Step[] {
  const steps: Step[] = [];
  const manualGroups = new Set<string>();
  for (const item of plan.items) if (item.result.kind === 'manual' && item.group) manualGroups.add(item.group);
  for (const item of plan.items) {
    const label = item.label ?? relative(io, detection.root, item.file);
    const outcome = done.get(item.id);
    if (item.result.kind === 'manual') {
      steps.push({ id: item.id, label, status: 'manual', line: item.result.why });
    } else if (item.result.kind === 'already') {
      steps.push({ id: item.id, label, status: 'already' });
    } else if (outcome === 'done') {
      steps.push({ id: item.id, label, status: 'done' });
    } else if (outcome === 'failed') {
      steps.push({ id: item.id, label, status: 'failed', line: why.get(item.id) });
    } else if (item.group && manualGroups.has(item.group)) {
      steps.push({ id: item.id, label, status: 'manual', line: 'Left alone because another change in its group could not be made.' });
    } else {
      steps.push({ id: item.id, label, status: 'manual', line: why.get(item.id) ?? 'You chose not to apply this change.' });
    }
  }
  for (const step of plan.manual) steps.push({ id: step.id, label: step.label, status: 'manual', line: step.line });
  return steps;
}

function close(io: Io, facts: Facts, kind: Detection['kind'], steps: Step[], notes: string[] = [], checks: string[] = [], panel?: Credentials, webPush?: boolean): number {
  const { lines, code } = closing({ kind, steps, checks, facts, panel, webPush });
  for (const line of lines) io.out(`${line}\n`);
  for (const line of notes) io.out(`${line}\n`);
  return code;
}

async function execute(io: Io, options: Options, detection: Detection, integration: Integration, plan: Plan, ask: boolean, key: KeyResult, interrupt: Interrupt, notes: string[]): Promise<number> {
  const installs = plan.installs ?? [];
  const previews = installs.flatMap((install) => install.preview);
  // What the diff shows before the question: the edits of the plan and the previews of what the commands will do.
  const shown = [...plan.items, ...previews];
  const manualGroups = new Set<string>();
  for (const item of shown) if (item.result.kind === 'manual' && item.group) manualGroups.add(item.group);

  const prepared: Prepared[] = [];
  const failed = new Map<string, string>();
  const outcomes = new Map<string, 'done' | 'failed' | 'declined'>();
  const prepare = (item: PlanItem): Prepared | null => {
    try {
      // Before the file is read, shown or created: a path outside the app, or through a link, is refused with its reason.
      const real = assertWithin(io, detection.root, item.file);
      const original = readOriginal(io, item);
      return { item, rel: item.label ?? relative(io, detection.root, item.file), real, original, splices: item.result.kind === 'edit' ? item.result.splices : [] };
    } catch (error) {
      outcomes.set(item.id, 'failed');
      failed.set(item.id, error instanceof WriteError ? error.message : `Could not read the file (${(error as { code?: string }).code ?? (error as Error).message}).`);
      return null;
    }
  };
  const show = (entry: Prepared): void => {
    const elsewhere = entry.real !== io.path.resolve(entry.item.file) ? ` [real path: ${entry.real}]` : '';
    io.out(`\n${entry.item.create ? 'Create' : 'Change'} ${entry.rel}${elsewhere}${entry.item.create ? ` (folder ${relative(io, detection.root, io.path.dirname(entry.item.file))})` : ''}\n`);
    try {
      io.out(`${entry.item.summary ?? diffFromSplices(entry.rel, entry.original, entry.splices)}\n`);
    } catch (error) {
      io.err(`[espresso-notify] Could not show the change to ${entry.rel}: ${(error as Error).message}\n`);
    }
  };
  for (const item of shown) {
    if (item.result.kind !== 'edit') {
      if (item.result.kind === 'manual') {
        io.out(`\nYou do this one by hand: ${item.label ?? relative(io, detection.root, item.file)}\n  ${item.result.why}\n`);
        if (item.result.snippet) io.out(`${item.result.snippet.split('\n').map((l) => `    ${l}`).join('\n')}\n`);
      }
      continue;
    }
    if (item.group && manualGroups.has(item.group)) continue;
    const entry = prepare(item);
    if (entry) prepared.push(entry);
  }

  if (key.source === 'dry-run' || options.dryRun) io.out('\nDry run: nothing is written.\n');
  for (const install of installs) io.out(`\n${options.dryRun ? 'Would run' : 'Will run'}: ${install.command}\n`);
  for (const entry of prepared) show(entry);

  if (options.dryRun) {
    for (const entry of prepared) {
      outcomes.set(entry.item.id, 'done');
      if (entry.item.would) io.out(`${entry.item.would}\n`);
    }
    return close(io, integration.inspect(io, detection.root), detection.kind, stepsOf(io, detection, { items: shown, manual: plan.manual }, outcomes, failed), notes, plan.checks ?? [], key.credentials, key.webPush);
  }

  // Confirmation: one question for the whole plan, then one per file when the person asks for it.
  const writable = prepared.filter((entry) => !previews.includes(entry.item));
  let each = false;
  if ((writable.length > 0 || installs.length > 0) && ask) {
    const what = installs.length > 0 ? `Run ${installs.map((install) => install.command).join(' and ')} and write ${writable.length === 1 ? 'this change' : `these ${writable.length} changes`}` : `Write ${writable.length === 1 ? 'this change' : `these ${writable.length} changes`}`;
    const asked = await Promise.race([io.ask(`\n${what}? [Y = all, n = cancel, e = ask for each file] `, { keys: ['y', 'n', 'e'], enter: 'y' }), interrupt.first]);
    if (asked === 'interrupted') {
      reportInterrupted(io, []);
      return 1;
    }
    const answer = asked.trim().toLowerCase();
    if (answer === 'n' || answer === 'no') {
      io.err('[espresso-notify] Cancelled. Nothing was changed.\n');
      return 1;
    }
    each = answer === 'e' || answer === 'each';
  }

  // The commands run first: what they do to the files (Expo rewrites app.json) is put back before anything is written.
  const late: PlanItem[] = [];
  const more: ManualStep[] = [];
  const checks = [...(plan.checks ?? [])];
  for (const install of installs) {
    if (interrupt.requested) break;
    const outcome: InstallOutcome = await install.run();
    if (outcome.stop !== undefined) return 2;
    late.push(...outcome.late);
    more.push(...outcome.manual);
    checks.push(...outcome.checks);
  }
  if (plan.finish && !interrupt.requested) {
    const outcome = await plan.finish();
    if (outcome.stop !== undefined) return 2;
    late.push(...outcome.late);
    more.push(...outcome.manual);
    checks.push(...outcome.checks);
  }
  const toWrite = [...writable];
  for (const item of late) {
    if (item.result.kind !== 'edit') continue;
    const entry = prepare(item);
    if (entry) {
      show(entry);
      toWrite.push(entry);
    }
  }

  const written: string[] = [];
  let applyAll = !each;
  for (const entry of toWrite) {
    if (interrupt.requested) break;
    if (!applyAll) {
      const answer = await Promise.race([io.confirm(`Write ${entry.rel}?`, { defaultYes: true, allowAll: true }), interrupt.first]);
      if (answer === 'interrupted') break;
      if (answer === 'no') {
        outcomes.set(entry.item.id, 'declined');
        continue;
      }
      if (answer === 'all') applyAll = true;
    }
    try {
      const bytes = applySplices(entry.original, entry.splices);
      if (entry.item.create) {
        assertWithin(io, detection.root, entry.item.file);
        io.fs.mkdirSync?.(io.path.dirname(entry.item.file), { recursive: true });
      }
      await writeFileAtomic(io, entry.item.file, bytes, { root: detection.root });
      outcomes.set(entry.item.id, 'done');
      written.push(entry.rel);
      if (entry.item.done) io.out(`${entry.item.done}\n`);
    } catch (error) {
      outcomes.set(entry.item.id, 'failed');
      failed.set(entry.item.id, error instanceof WriteError || error instanceof SpliceError ? error.message : `Could not write the file (${(error as Error).message}).`);
      io.err(`[espresso-notify] ${failed.get(entry.item.id)}\n`);
    }
  }

  if (interrupt.requested) {
    reportInterrupted(io, written);
    return 1;
  }
  if (plan.after) {
    const outcome = await plan.after();
    if (outcome.stop !== undefined) return 2;
    more.push(...outcome.manual);
    checks.push(...outcome.checks);
  }
  return close(io, integration.inspect(io, detection.root), detection.kind, stepsOf(io, detection, { items: [...plan.items, ...late], manual: [...plan.manual, ...more] }, outcomes, failed), notes, checks, key.credentials, key.webPush);
}
