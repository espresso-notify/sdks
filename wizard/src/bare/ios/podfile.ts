/**
 * The `Podfile`: React Native Firebase 26 needs dynamic frameworks on iOS, so the wizard puts
 * `use_frameworks! :linkage => :dynamic` (one line, nothing that marks it) inside the app target, right before
 * `use_react_native!`. The template already holds a block that reads `ENV['USE_FRAMEWORKS']`; it does nothing unless the
 * variable is set and it is left as it is. A `use_frameworks!` that is dynamic (or bare, which is dynamic) counts as done;
 * anything else the wizard cannot read is a step for the person with the exact line. `offerPodInstall` runs `pod install`
 * on macOS, in the `ios` folder and without a shell.
 */
import { legacyDecision } from '../../engine/legacy-marks';
import { insertSnippet } from '../../engine/insert';
import type { EditResult } from '../../engine/splice';
import type { ManualStep } from '../../plan';
import { invoke, type Io } from '../../spawn';

export const PODFILE_TAG = 'podfile-frameworks';
export const FRAMEWORKS_LINE = 'use_frameworks! :linkage => :dynamic';
/** The first major of React Native Firebase that needs dynamic frameworks. */
export const FIREBASE_DYNAMIC_FROM = 26;

const MANUAL_STEP = `Add \`${FRAMEWORKS_LINE}\` inside your app target in ios/Podfile, before \`use_react_native!\`.`;

/** The lines of the stock block of the React Native template, trimmed. The `Pod::UI.puts` line may be missing. */
const STOCK = {
  first: "linkage = ENV['USE_FRAMEWORKS']",
  condition: 'if linkage != nil',
  puts: 'Pod::UI.puts "Configuring Pod with #{linkage}ally linked Frameworks".green',
  call: 'use_frameworks! :linkage => linkage.to_sym',
  last: 'end',
};

interface Line {
  text: string;
  /** Char index of the start of the line. */
  start: number;
}

function linesOf(text: string): Line[] {
  const lines: Line[] = [];
  let start = 0;
  for (const raw of text.split('\n')) {
    lines.push({ text: raw.replace(/\r$/, ''), start });
    start += raw.length + 1;
  }
  return lines;
}

/** Whether each line is code: not blank, not a `#` comment and not inside `=begin ... =end`. */
function codeFlags(lines: Line[]): boolean[] {
  let block = false;
  return lines.map((line) => {
    if (/^=begin\b/.test(line.text)) {
      block = true;
      return false;
    }
    if (/^=end\b/.test(line.text)) {
      block = false;
      return false;
    }
    return !block && line.text.trim() !== '' && !line.text.trimStart().startsWith('#');
  });
}

function stockLines(lines: Line[]): Set<number> {
  const inBlock = new Set<number>();
  const at = (i: number): string | null => (i < lines.length ? lines[i].text.trim() : null);
  for (let i = 0; i < lines.length; i += 1) {
    if (at(i) !== STOCK.first || at(i + 1) !== STOCK.condition) continue;
    let next = i + 2;
    if (at(next) === STOCK.puts) next += 1;
    if (at(next) === STOCK.call && at(next + 1) === STOCK.last) for (let j = i; j <= next + 1; j += 1) inBlock.add(j);
  }
  return inBlock;
}

const manual = (file: string, why: string): EditResult => ({ kind: 'manual', why: `${file}: ${why}`, snippet: FRAMEWORKS_LINE, file });

/**
 * The edit that makes the Podfile use dynamic frameworks. `firebaseMajor` is the major of React Native Firebase the wizard
 * installs: below 26 nothing is needed.
 */
export function planPodfile(text: string, file: string, firebaseMajor: number): EditResult {
  const legacy = legacyDecision(text, { label: file, comment: '#', names: ['use-frameworks'], tags: [PODFILE_TAG], snippet: FRAMEWORKS_LINE });
  if (legacy) return legacy;
  if (firebaseMajor < FIREBASE_DYNAMIC_FROM) return { kind: 'already', why: `React Native Firebase ${firebaseMajor} does not need dynamic frameworks.` };
  const lines = linesOf(text);
  const code = codeFlags(lines);
  const stock = stockLines(lines);
  const live = lines.map((line, i) => ({ line, i })).filter(({ i }) => code[i] && !stock.has(i));

  if (live.some(({ line }) => /USE_FRAMEWORKS/.test(line.text))) {
    return manual(file, `the Podfile uses ENV['USE_FRAMEWORKS'] in a form other than the one in the React Native template, so the wizard cannot tell which linkage it sets. ${MANUAL_STEP}`);
  }
  const calls = live.filter(({ line }) => /\buse_frameworks!/.test(line.text));
  const dynamic = (t: string): boolean => /^\s*use_frameworks!\s*(?:#.*)?$/.test(t) || /\blinkage\s*(?:=>\s*|:\s*)(?::dynamic|(['"])dynamic\1)(?!\w)/.test(t);
  if (calls.some(({ line }) => /\blinkage\s*(?:=>\s*|:\s*)(?::static|(['"])static\1)(?!\w)/.test(line.text))) {
    return manual(file, `the Podfile sets static linkage (\`:linkage => :static\`), but React Native Firebase needs dynamic frameworks. ${MANUAL_STEP}`);
  }
  if (calls.some(({ line }) => !dynamic(line.text))) {
    return manual(file, `the Podfile calls use_frameworks! with a linkage the wizard cannot read. ${MANUAL_STEP}`);
  }
  if (calls.length > 0) return { kind: 'already', why: `${file} already uses dynamic frameworks.` };

  const targets = live.filter(({ line }) => /^target\s+(['"]).+\1\s+do\s*(?:#.*)?$/.test(line.text));
  if (targets.length !== 1) {
    return manual(file, `${targets.length === 0 ? "the Podfile has no top-level `target '...' do` block for the app" : 'the Podfile has more than one top-level target, so the wizard cannot tell which is the app'}. ${MANUAL_STEP}`);
  }
  const targetAt = targets[0].i;
  const end = live.find(({ line, i }) => i > targetAt && /^end\b/.test(line.text));
  const limit = end ? end.i : lines.length;
  const anchor = live.find(({ line, i }) => i > targetAt && i < limit && /^\s*use_react_native!(?:\s*\(|\s|$)/.test(line.text));
  if (!anchor) return manual(file, `the app target does not call \`use_react_native!\`. ${MANUAL_STEP}`);

  const indent = /^[ \t]*/.exec(anchor.line.text)![0];
  return insertSnippet(text, { file, anchor: anchor.line.start, body: `${indent}${FRAMEWORKS_LINE}`, snippet: FRAMEWORKS_LINE, why: 'use dynamic frameworks for React Native Firebase' });
}

// --- pod install --------------------------------------------------------------------------------------------------

export type PodsIo = Pick<Io, 'fs' | 'path' | 'platform' | 'env' | 'spawn' | 'out' | 'err' | 'confirm' | 'isTTY'>;

export interface PodsInput {
  /** The folder of the app (the one with `package.json`, `Gemfile` and `ios`). */
  root: string;
  /** `--pods`: run without asking. */
  pods: boolean;
  /** `--yes`: accept the offer. */
  yes: boolean;
}

export interface PodsOutcome {
  status: 'ran' | 'declined' | 'failed' | 'blocked' | 'not-macos';
  /** A step the person does, when the wizard could not (counted: the run ends with 2). */
  manual?: ManualStep;
}

const isFile = (io: PodsIo, file: string): boolean => {
  try {
    return io.fs.statSync(file).isFile();
  } catch {
    return false;
  }
};

/** The command and its arguments: through `bundle exec` when the app has a `Gemfile`. */
export function podCommand(io: Pick<PodsIo, 'fs' | 'path'>, root: string): { tool: 'bundle' | 'pod'; args: string[]; text: string } {
  const bundled = isFile(io as PodsIo, io.path.join(root, 'Gemfile'));
  return bundled ? { tool: 'bundle', args: ['exec', 'pod', 'install'], text: 'bundle exec pod install' } : { tool: 'pod', args: ['install'], text: 'pod install' };
}

const STATIC_WARNING = 'React Native Firebase needs dynamic frameworks, so `pod install` must not run with USE_FRAMEWORKS=static in the environment.';

/**
 * Offers `pod install` (macOS only; elsewhere it prints the command and counts nothing). It runs in the `ios` folder with
 * the terminal of the person and no shell. `--pods` runs it without asking and `--yes` accepts the question. With
 * `USE_FRAMEWORKS=static` in the environment it does not run, says why and counts a manual step.
 */
export async function offerPodInstall(io: PodsIo, input: PodsInput): Promise<PodsOutcome> {
  const command = podCommand(io, input.root);
  const ios = io.path.join(input.root, 'ios');
  if (io.platform !== 'darwin') {
    io.out(`CocoaPods runs on macOS only. On a Mac, run in ios/: ${command.text}\n`);
    return { status: 'not-macos' };
  }
  if (String(io.env.USE_FRAMEWORKS ?? '').trim().toLowerCase() === 'static') {
    io.err(`${STATIC_WARNING} Unset it (unset USE_FRAMEWORKS) and run in ios/: ${command.text}\n`);
    return { status: 'blocked', manual: { id: 'pod-install', label: 'ios/Podfile.lock', line: `Unset USE_FRAMEWORKS, then run in ios/: ${command.text}` } };
  }
  let accepted = input.pods || input.yes;
  if (!accepted && io.isTTY) accepted = (await io.confirm(`Run \`${command.text}\` in ios/ now?`, { defaultYes: true })) !== 'no';
  if (!accepted) {
    io.out(`Not run. When you are ready, run in ios/: ${command.text}\n`);
    return { status: 'declined' };
  }
  io.out(`Running in ios/: ${command.text}\n`);
  const code = await new Promise<number | Error>((resolve) => {
    let child;
    try {
      const invocation = invoke(command.tool, command.args, io.platform, io.env);
      child = io.spawn(invocation.file, invocation.args, { cwd: ios, ...(invocation.env ? { env: invocation.env } : {}), shell: false, windowsHide: true, stdio: 'inherit' });
    } catch (error) {
      resolve(error instanceof Error ? error : new Error(String(error)));
      return;
    }
    child.on('error', (error) => resolve(error));
    child.on('close', (exit) => resolve(exit ?? 1));
  });
  if (code === 0) return { status: 'ran' };
  const why = code instanceof Error ? code.message : `exit code ${code}`;
  io.err(`\`${command.text}\` did not finish (${why}). The files above are changed. Run it yourself, in the ios/ folder: ${command.text}\n`);
  return { status: 'failed', manual: { id: 'pod-install', label: 'ios/Podfile.lock', line: `Run in ios/: ${command.text}` } };
}
