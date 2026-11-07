import type { Io } from '../spawn';
import type { LoginState } from './index';
import { postJson } from './network';

/** The server is told within this time; the exit never waits longer. */
export const CANCEL_DEADLINE_MS = 2000;

export type CancelResult = 'sent' | 'skipped' | 'failed';

/**
 * Tells the server the person cancelled in the terminal, so the page shows "cancelled in the terminal". It carries the
 * session identifier and the verifier and is sent once. Nothing is sent when no session was started (`--key`, the
 * variable), when the session is over (denied, expired, used) or when the key was already handed over. A failure of this
 * call never changes the exit code.
 */
export async function cancelSession(io: Pick<Io, 'fetch' | 'now'>, state: LoginState & { cancelSent?: boolean }, deadlineMs = CANCEL_DEADLINE_MS): Promise<CancelResult> {
  const session = state.session;
  if (!session || session.consumed || state.cancelSent) return 'skipped';
  state.cancelSent = true;
  const reply = await postJson(io, `${session.api}/api/cli-auth/cancel`, { session_id: session.id, verifier: session.verifier }, { timeoutMs: deadlineMs });
  return reply.kind === 'reply' && reply.status === 200 ? 'sent' : 'failed';
}
