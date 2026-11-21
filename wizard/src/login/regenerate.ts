import type { Endpoints } from '../constants';
import { browserLogin, type BrowserOutcome, type LoginConfig, type LoginIo, type LoginState } from './index';

export const REPEAT_COMMAND = 'npx @espresso-notify/wizard';

/**
 * The login with the offer of a new link when the session expires. A new link is a new session with a new verifier, a new
 * identifier and a new code: nothing of the old one is reused and the old one is never extended. Without a person to answer
 * (no terminal, CI or `--yes`) it ends with exit 2 and says the command to repeat.
 */
export async function loginWithNewLinks(io: LoginIo, endpoints: Endpoints, state: LoginState, config: LoginConfig & { canAsk: boolean }): Promise<BrowserOutcome> {
  for (;;) {
    const outcome = await browserLogin(io, endpoints, state, config);
    if (outcome.ok || outcome.end !== 'expired') return outcome;
    state.session = null;
    if (!config.canAsk) {
      io.err(`[espresso-notify] Run \`${REPEAT_COMMAND}\` again to get a new link.\n`);
      return outcome;
    }
    const answer = (await io.ask('Generate a new link? (Y/n) ', { keys: ['y', 'n'], enter: 'y' })).trim().toLowerCase();
    if (answer !== '' && answer !== 'y' && answer !== 'yes') return outcome;
  }
}
