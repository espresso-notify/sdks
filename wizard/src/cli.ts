import { HELP_TEXT } from './args';
import type { Endpoints } from './constants';
import { run, type RunDeps } from './run';
import type { Io } from './spawn';
import { WIZARD_VERSION } from './version';

export { NODE_FLOOR } from './constants';

export const HELP = HELP_TEXT(WIZARD_VERSION);

/** Runs the command and answers with the exit code. */
export function main(argv: string[], io: Io, endpoints: Endpoints, deps: RunDeps = {}): Promise<number> {
  return run(argv, io, { ...deps, endpoints });
}
