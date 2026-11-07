/**
 * The command line, the state of each step and the exit code. A step is `done`, `already` there, `skipped` on purpose,
 * `manual` (the person does it) or `failed`; the wizard never says "Done" while one is `manual` or `failed`.
 */

export type Mode = 'expo' | 'bare' | 'web';
export type Manager = 'npm' | 'yarn' | 'pnpm' | 'bun';

export interface Options {
  help: boolean;
  version: boolean;
  dryRun: boolean;
  yes: boolean;
  pods: boolean;
  undo: boolean;
  skipConnect: boolean;
  skipCode: boolean;
  skipNative: boolean;
  allowDirty: boolean;
  allowOtherPush: boolean;
  debug: boolean;
  key?: string;
  app?: string;
  mode?: Mode;
  pm?: Manager;
  panelUrl?: string;
  apiUrl?: string;
  integration?: string;
  /** The sites the person says may use the key (`--origin`, repeatable). Not checked here: the web flow normalizes them. */
  origins: string[];
  error?: string;
}

const FLAGS: Record<string, keyof Options> = {
  '--help': 'help',
  '-h': 'help',
  '--version': 'version',
  '-v': 'version',
  '--dry-run': 'dryRun',
  '--yes': 'yes',
  '-y': 'yes',
  '--pods': 'pods',
  '--undo': 'undo',
  '--skip-connect': 'skipConnect',
  '--skip-code': 'skipCode',
  '--skip-native': 'skipNative',
  '--allow-dirty': 'allowDirty',
  '--allow-other-push': 'allowOtherPush',
  '--debug': 'debug',
};

const VALUES: Record<string, keyof Options> = {
  '--key': 'key',
  '--app': 'app',
  '--mode': 'mode',
  '--pm': 'pm',
  '--panel-url': 'panelUrl',
  '--api-url': 'apiUrl',
  '--integration': 'integration',
  '-i': 'integration',
};

/** The options that may come more than once and gather their values. */
const REPEATED: Record<string, keyof Options> = {
  '--origin': 'origins',
};

/**
 * Reads the arguments after the program name. A first argument `setup` (the command of the previous wizard) is ignored.
 * The first problem found is in `error`; the options read until then are kept.
 */
export function parseArgs(argv: readonly string[]): Options {
  const options: Options = {
    help: false,
    version: false,
    dryRun: false,
    yes: false,
    pods: false,
    undo: false,
    skipConnect: false,
    skipCode: false,
    skipNative: false,
    allowDirty: false,
    allowOtherPush: false,
    debug: false,
    origins: [],
  };
  const args = argv.filter((arg, index) => !(index === 0 && arg === 'setup'));
  const fail = (message: string): void => {
    options.error ??= message;
  };
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    const eq = arg.startsWith('--') ? arg.indexOf('=') : -1;
    const name = eq > 0 ? arg.slice(0, eq) : arg;
    if (FLAGS[name] !== undefined && eq < 0) {
      (options as unknown as Record<string, boolean>)[FLAGS[name]] = true;
    } else if (VALUES[name] !== undefined || REPEATED[name] !== undefined) {
      const field = VALUES[name] ?? REPEATED[name];
      let value: string | undefined;
      if (eq > 0) value = arg.slice(eq + 1);
      else {
        value = args[i + 1];
        if (value !== undefined && !value.startsWith('--') && !(value.startsWith('-') && value.length === 2)) i += 1;
        else value = undefined;
      }
      if (value === undefined || value === '') {
        fail(`\`${name}\` needs a value after it.`);
        continue;
      }
      if (field === 'origins') options.origins.push(value);
      else if (field === 'mode' && value !== 'expo' && value !== 'bare') fail('`--mode` is `expo` or `bare`.');
      else if (field === 'pm' && !['npm', 'yarn', 'pnpm', 'bun'].includes(value)) fail('`--pm` is `npm`, `yarn`, `pnpm` or `bun`.');
      else (options as unknown as Record<string, string>)[field] = value;
    } else {
      fail(`Unknown option: ${arg}`);
    }
  }
  return options;
}

/** `null` when `key` is a public key; otherwise why it is not (never repeats the key). */
export function keyProblem(key: unknown): string | null {
  if (typeof key !== 'string' || !key) return 'The key is empty.';
  if (key.startsWith('sk_')) {
    return (
      'That looks like a SECRET key (it starts with sk_). A secret key must never go into an app or a terminal log: ' +
      'anyone who gets it can send notifications to all your users. Use the PUBLIC key of the project (pk_live_... or pk_test_...) ' +
      'and rotate the secret key if it was exposed.'
    );
  }
  if (!/^pk_[A-Za-z0-9_.-]{4,}$/.test(key)) return 'That is not a public key. A public key starts with pk_live_ or pk_test_.';
  return null;
}

export type StepStatus = 'done' | 'already' | 'manual' | 'failed' | 'skipped';

export interface Step {
  id: string;
  status: StepStatus;
  /** What the step is, for the summary. */
  label: string;
  /** For `manual` and `failed`: the exact line the person does, or why it failed. */
  line?: string;
}

const pending = (steps: readonly Step[]): Step[] => steps.filter((step) => step.status === 'manual' || step.status === 'failed');

/** 0 when no step is left to the person, 2 when one is `manual` or `failed`. (1 is a refusal and never comes from steps.) */
export function exitCodeOf(steps: readonly Step[]): 0 | 2 {
  return pending(steps).length > 0 ? 2 : 0;
}

/**
 * The closing lines. With a step left they list it and end with "N manual step(s) left"; the words that claim everything
 * is in place never appear there. Without one, "Nothing to change" only when no step did anything.
 */
export function summarize(steps: readonly Step[], checks: readonly string[] = []): { lines: string[]; code: 0 | 2 } {
  const left = pending(steps);
  if (left.length > 0) {
    const lines = left.map((step) => (step.line ? `- ${step.label}: ${step.line}` : `- ${step.label}`));
    lines.push(`${left.length} manual step(s) left`);
    return { lines, code: 2 };
  }
  // A request to check something is not a success claim: the closing says what the wizard could do and what to look at.
  if (checks.length > 0) return { lines: [`Finished what the wizard can do. ${checks.join(' ')}`], code: 0 };
  const changed = steps.some((step) => step.status === 'done');
  return { lines: [changed ? 'Done.' : 'Nothing to change.'], code: 0 };
}

export const HELP_TEXT = (version: string): string => `Espresso Notify setup wizard ${version}

Usage: npx @espresso-notify/wizard [options]

Connects your app to Espresso Notify: signs you in in the browser, installs the SDK and wires it into your code.

Options:
  -i, --integration <name>  the platform to set up (detected from the project when missing)
  --dry-run                 print what the wizard would do and change nothing
  -y, --yes                 do not ask anything (for CI)
  --key <pk>                the public key of your project (pk_live_... or pk_test_...)
  --skip-connect            do not sign in; take the key from --key or paste it
  --skip-code               install and configure the plugin only; print the hook snippet
  --skip-native             do not change native files
  --pods                    run \`pod install\` without asking
  --undo                    remove what the wizard inserted
  --allow-dirty             go on with uncommitted changes in git
  --allow-other-push        go on when another push library is installed
  --app <folder>            the app folder in a monorepo
  --mode <name>             decide when the project fits more than one kind
  --pm <npm|yarn|pnpm|bun>  the package manager, when there are several lock files or none
  --origin <url>            a site address that may use the key; repeat it for more
  --panel-url <url>         the dashboard address (https or loopback)
  --api-url <url>           the API address (https or loopback)
  --debug                   print the steps on screen, never the key
  -v, --version             print the version
  -h, --help                print this text

Environment:
  ESPRESSO_PUBLIC_KEY       the public key of your project; wins over --key and skips the browser login

Exit codes:
  0  done, or nothing to do
  1  refused: not a project the wizard handles, a version below the floor, a secret key, an unknown option, you said no,
     uncommitted changes or another push library without the option that allows them, another run in progress
  2  a step failed or a manual step is left, or the login could not be completed
`;
