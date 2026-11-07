/**
 * Where the public key comes from, in a fixed order (SW2-01.16, .17, .23, .28):
 *   1. `--dry-run`: a sample key, nothing else
 *   2. the variable `ESPRESSO_PUBLIC_KEY`
 *   3. `--key`
 *   4. `--skip-connect`: a pasted key
 *   5. the login in the browser
 * The first four make no call to the Espresso Notify servers and never open a browser. The variable wins over `--key`; a
 * secret key or a key of the wrong shape is refused in either, and the message names where it came from, never the key.
 */
import type { Options } from '../args';
import { keyProblem } from '../args';
import type { Endpoints } from '../constants';
import { isCi } from '../spawn';
import { PLACEHOLDER_KEY, stop, type KeyOutcome, type LoginConfig, type LoginIo, type LoginState } from './index';
import { loginWithNewLinks } from './regenerate';

export type KeyIo = LoginIo;

export const KEY_ENV = 'ESPRESSO_PUBLIC_KEY';

export async function obtainKey(io: KeyIo, options: Options, endpoints: Endpoints, state: LoginState = { session: null }, config: LoginConfig = {}): Promise<KeyOutcome> {
  if (options.dryRun) {
    io.out(`Dry run: no sign-in. The diffs use the sample key ${PLACEHOLDER_KEY}; the real key would come from the browser login.\n`);
    return { ok: true, result: { key: PLACEHOLDER_KEY, source: 'dry-run' } };
  }

  const fromEnv = io.env[KEY_ENV];
  const envKey = fromEnv !== undefined && fromEnv.trim() !== '' ? fromEnv.trim() : undefined;
  for (const [origin, value] of [[KEY_ENV, envKey], ['`--key`', options.key]] as const) {
    if (value === undefined) continue;
    const problem = keyProblem(value);
    if (problem) return stop(io, 1, `${origin}: ${problem}`);
  }
  if (envKey !== undefined) {
    if (options.key !== undefined) io.out(`Both ${KEY_ENV} and \`--key\` are set; using ${KEY_ENV}.\n`);
    return { ok: true, result: { key: envKey, source: 'env' } };
  }
  if (options.key !== undefined) return { ok: true, result: { key: options.key, source: 'flag' } };

  const interactive = io.isTTY && !isCi(io.env.CI) && !options.yes;
  if (options.skipConnect) {
    if (!interactive) return stop(io, 1, `\`--skip-connect\` needs the public key: pass \`--key <pk>\` or set ${KEY_ENV}.`);
    const pasted = (await io.ask('Paste the public key of your project (pk_live_... or pk_test_...): ')).trim();
    const problem = keyProblem(pasted);
    if (problem) return stop(io, 1, problem);
    return { ok: true, result: { key: pasted, source: 'prompt' } };
  }

  if (!io.isTTY || isCi(io.env.CI)) {
    return stop(io, 1, `There is no terminal to sign in with. Pass the public key with \`--key <pk>\` or set ${KEY_ENV}.`);
  }
  const outcome = await loginWithNewLinks(io, endpoints, state, { ...config, canAsk: config.canAsk ?? interactive });
  return outcome.ok ? { ok: true, result: outcome.result } : { ok: false, code: outcome.code };
}
