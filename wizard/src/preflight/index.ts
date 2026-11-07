import type { Options } from '../args';
import type { Detection } from '../detect';
import type { Io } from '../spawn';
import { isCi } from '../spawn';
import { gitCheckDisabled, gitState } from './git';
import { acquireLock } from './lock';

export { acquireLock, lockFileFor } from './lock';
export { gitCheckDisabled, gitState, parsePorcelain } from './git';

export type PreflightIo = Pick<
  Io,
  'fs' | 'path' | 'spawn' | 'platform' | 'env' | 'isTTY' | 'out' | 'err' | 'ask' | 'confirm' | 'tmpdir' | 'homedir' | 'pid' | 'isAlive' | 'onInterrupt' | 'onExit'
>;

/**
 * Whether a person can be asked: both ends are a terminal, `CI` is not set and `--yes` was not given. Otherwise nothing is
 * asked and every question takes its default (SW2-02.11).
 */
export function canAsk(io: Pick<Io, 'isTTY' | 'env'>, options: Pick<Options, 'yes'>): boolean {
  return io.isTTY && !isCi(io.env.CI) && !options.yes;
}

export type Preflight = { ok: true; release: () => void } | { ok: false; code: 1 };

const MAX_LISTED = 10;

function listFiles(files: string[]): string[] {
  const lines = files.slice(0, MAX_LISTED).map((file) => `  ${file}`);
  if (files.length > MAX_LISTED) lines.push(`  ...and ${files.length - MAX_LISTED} more`);
  return lines;
}

/**
 * The checks that come before any change: another run on the same folder, another push library, and the git tree. Each
 * refusal says why and ends with exit code 1; the answer to a question is its default when nobody can answer. Returns the
 * function that releases the lock of the run.
 */
export async function preflight(io: PreflightIo, options: Options, detection: Detection): Promise<Preflight> {
  const askable = canAsk(io, options);
  // A dry run writes nothing anywhere, so it takes no lock.
  const lock = options.dryRun ? { ok: true as const, release: () => undefined } : acquireLock(io, detection.root);
  if (!lock.ok) {
    io.err(`[espresso-notify] Another run of the wizard is already working on this app${lock.pid ? ` (process ${lock.pid})` : ''}. Wait for it to end, then run again.\n`);
    return { ok: false, code: 1 };
  }
  const stop = (message: string[]): Preflight => {
    lock.release();
    for (const line of message) io.err(line.endsWith('\n') ? line : `${line}\n`);
    return { ok: false, code: 1 };
  };

  // Another push library (D-10).
  const { conflicting } = detection.push;
  if (conflicting.length > 0 && !options.allowOtherPush) {
    io.out(`This app already uses ${conflicting.join(', ')} for push. Two push libraries in one app fight over the device token and the handlers.\n`);
    if (!askable) {
      return stop([`[espresso-notify] Nothing was changed. To go on anyway, run again with \`--allow-other-push\`.`]);
    }
    if ((await io.confirm('Install Espresso Notify next to it anyway?', { defaultYes: false })) !== 'yes') {
      return stop(['[espresso-notify] Cancelled. Nothing was changed.']);
    }
  }

  // The tree of git is the safety net in place of a copy of each file (D-16).
  if (!options.allowDirty && !gitCheckDisabled(io.env) && !options.dryRun) {
    const state = await gitState(io, detection.root);
    if (state.kind === 'dirty') {
      io.out('This app has uncommitted changes in git. Commit them first, so the changes of the wizard are easy to review and undo:\n');
      for (const line of listFiles(state.files)) io.out(`${line}\n`);
      if (!askable) {
        return stop(['[espresso-notify] Nothing was changed. Commit or stash your changes, or run again with `--allow-dirty`.']);
      }
      if ((await io.confirm('Continue anyway?', { defaultYes: false })) !== 'yes') {
        return stop(['[espresso-notify] Cancelled. Nothing was changed.']);
      }
    } else if (state.kind === 'no-repo') {
      io.out('This folder is not in a git repository, so git cannot bring back a file the wizard changes. `--undo` still removes what it inserted.\n');
      if (options.yes) {
        io.out('Going on because of `--yes`.\n');
      } else if (!askable) {
        return stop(['[espresso-notify] Nothing was changed. Put the app under git, or run again with `--allow-dirty`.']);
      } else if ((await io.confirm('Continue without git?', { defaultYes: false })) !== 'yes') {
        return stop(['[espresso-notify] Cancelled. Nothing was changed.']);
      }
    }
  }
  return { ok: true, release: lock.release };
}
