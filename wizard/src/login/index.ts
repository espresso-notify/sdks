/**
 * The key of the project: where it comes from and the login in the browser that fetches it (SW2-01). The wizard starts a
 * session with a PKCE challenge, opens the dashboard page, polls with the verifier and receives the public key of ONE project.
 * It never sees a secret key or a dashboard credential, and decides only by the `code` of an answer, never by its text.
 */
import type { Options } from '../args';
import { keyProblem } from '../args';
import type { Endpoints } from '../constants';
import { checkBrowserUrl, isCi, type Io } from '../spawn';
import { WIZARD_VERSION } from '../version';
import { codeOf, describeFailure, postJson, type Reply } from './network';
import { challengeOf, newVerifier, osFamily } from './pkce';

export const PLACEHOLDER_KEY = 'pk_live_xxxxxxxxxxxx';
export const CLIENT_NAME = '@espresso-notify/wizard';
export const POLL_INTERVAL_MS = 3000;
export const SLOW_DOWN_EXTRA_MS = 5000;
export const MAX_INTERVAL_MS = 30_000;
export const POLL_BUDGET_MS = 600_000;
export const START_ATTEMPTS = 3;
const KEY_ENV = 'ESPRESSO_PUBLIC_KEY';
const OFFICIAL_API = 'https://api.espressonotify.com';
const SESSION_ID = /^[A-Za-z0-9_-]{43}$/;

export interface Credentials {
  fcm: boolean;
  apns: boolean;
  expo: boolean;
}

export interface KeyResult {
  key: string;
  source: 'dry-run' | 'env' | 'flag' | 'prompt' | 'browser';
  organization?: string;
  project?: string;
  credentials?: Credentials;
  billing?: 'ok' | 'past_due';
  /** Web flow only: whether the project has Web Push keys (the exchange answers a yes or a no, never the keys). `undefined` when the server did not say. */
  webPush?: boolean;
  /** Web flow only: the sites the dashboard page recorded for this run. `undefined` when the server did not send the field (an older server). */
  originsAdded?: string[];
}

/** The session that is open on the server, for the cancel when the person interrupts. */
export interface SessionHandle {
  id: string;
  verifier: string;
  api: string;
  /** The key was handed over: the session is used and there is nothing to cancel. */
  consumed?: boolean;
}

export interface LoginState {
  session: SessionHandle | null;
  /** Set when the person pressed Ctrl+C: the wait stops at its next step. */
  interrupted?: boolean;
}

export type KeyOutcome = { ok: true; result: KeyResult } | { ok: false; code: 1 | 2 };

export type LoginIo = Pick<Io, 'fetch' | 'now' | 'sleep' | 'randomBytes' | 'platform' | 'env' | 'isTTY' | 'out' | 'err' | 'ask' | 'openBrowser'>;

export interface LoginConfig {
  /** Limit for one request, in ms (10 s). */
  timeoutMs?: number;
  /** Whether a person can be asked (a terminal, no CI, no `--yes`). Default: a terminal and no CI. */
  canAsk?: boolean;
  /** The web flow: the start of the session carries `integration: web` and the sites offered to the dashboard page, and nothing more. */
  web?: { origins: readonly string[] };
}

function isLoopback(host: string): boolean {
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}

/** `--panel-url` and `--api-url` accept `https` or a loopback address; the wizard says when the address is not the official one. */
export function resolveEndpoints(io: Pick<Io, 'err' | 'out'>, options: Pick<Options, 'panelUrl' | 'apiUrl'>, base: Endpoints): Endpoints | null {
  const resolved = { ...base };
  const take = (flag: string, value: string | undefined, field: 'api' | 'panel'): boolean => {
    if (value === undefined) return true;
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      io.err(`[espresso-notify] \`${flag}\` is not a valid address.\n`);
      return false;
    }
    if (!(url.protocol === 'https:' || (url.protocol === 'http:' && isLoopback(url.hostname)) || (url.protocol === 'https:' && isLoopback(url.hostname)))) {
      io.err(`[espresso-notify] \`${flag}\` must be an https address (or http on localhost).\n`);
      return false;
    }
    if (url.username || url.password) {
      io.err(`[espresso-notify] \`${flag}\` must not carry a user name or a password.\n`);
      return false;
    }
    resolved[field] = url.origin;
    if (url.origin !== new URL(base[field] || value).origin) io.out(`Note: ${url.origin} is not the official ${field === 'api' ? 'API' : 'dashboard'} address.\n`);
    return true;
  };
  if (!take('--panel-url', options.panelUrl, 'panel') || !take('--api-url', options.apiUrl, 'api')) return null;
  if (!resolved.api) resolved.api = OFFICIAL_API;
  return resolved;
}

export const stop = (io: Pick<Io, 'err'>, code: 1 | 2, message: string): KeyOutcome => {
  io.err(`[espresso-notify] ${message}\n`);
  return { ok: false, code };
};

interface Approved {
  key: string;
  organization?: string;
  project?: string;
  credentials?: Credentials;
  billing?: 'ok' | 'past_due';
  webPush?: boolean;
  originsAdded?: string[];
}

/** The sites of `origins_added`: strings only, as many as a project may hold; anything else in the field is ignored. */
function readOrigins(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.filter((entry): entry is string => typeof entry === 'string' && entry.length > 0 && entry.length <= 255).slice(0, 50);
}

function readApproved(body: unknown): Approved | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  if (typeof b.public_key !== 'string') return null;
  const name = (value: unknown): string | undefined =>
    value && typeof value === 'object' && typeof (value as { name?: unknown }).name === 'string' ? ((value as { name: string }).name) : undefined;
  const c = b.credentials as Record<string, unknown> | undefined;
  return {
    key: b.public_key,
    organization: name(b.organization),
    project: name(b.project),
    credentials: c && typeof c === 'object' ? { fcm: c.fcm === true, apns: c.apns === true, expo: c.expo === true } : undefined,
    billing: b.billing === 'past_due' ? 'past_due' : b.billing === 'ok' ? 'ok' : undefined,
    webPush: typeof b.web_push === 'boolean' ? b.web_push : undefined,
    originsAdded: readOrigins(b.origins_added),
  };
}

/** A failure worth trying again: nothing answered, or the service had a problem or asked to wait. */
const isTransient = (reply: Reply): boolean => reply.kind === 'failure' || reply.status >= 500;

export type BrowserEnd = 'denied' | 'expired' | 'cancelled' | 'used' | 'invalid_verifier' | 'busy' | 'rate_limited' | 'start_failed' | 'network' | 'bad_key' | 'unexpected';

export type BrowserOutcome = { ok: true; result: KeyResult } | { ok: false; end: BrowserEnd; code: 1 | 2; retryAfterMs?: number };

/** Whether the wizard may open a browser: a person is at a terminal on this machine (not over SSH) and this is not a CI job. */
export const canOpenBrowser = (io: Pick<Io, 'isTTY' | 'env'>): boolean => io.isTTY && !isCi(io.env.CI) && !io.env.SSH_CONNECTION && !io.env.SSH_TTY;

/** One login: start a session, show the address and the code, wait for the approval, receive the key. */
export async function browserLogin(io: LoginIo, endpoints: Endpoints, state: LoginState, config: LoginConfig = {}): Promise<BrowserOutcome> {
  const verifier = newVerifier(io.randomBytes);
  const startBody = {
    challenge: challengeOf(verifier),
    client: { name: CLIENT_NAME, version: WIZARD_VERSION, os: osFamily(io.platform) },
    // The web flow adds these two fields and nothing else (SWW-04.4): no folder, package, file name or framework.
    ...(config.web ? { integration: 'web', origins: [...config.web.origins] } : {}),
  };
  let start: Reply = await postJson(io, `${endpoints.api}/api/cli-auth/sessions`, startBody, config);
  for (let attempt = 1; attempt < START_ATTEMPTS && isTransient(start); attempt += 1) {
    const wait = Math.max(POLL_INTERVAL_MS * 2 ** (attempt - 1), start.kind === 'reply' ? (start.retryAfterMs ?? 0) : 0);
    io.err(`[espresso-notify] ${start.kind === 'failure' ? `Could not reach the Espresso Notify API: ${describeFailure(start.failure)}` : `The login service answered ${start.status}`}. Trying again in ${Math.round(wait / 1000)} s.\n`);
    await io.sleep(wait);
    start = await postJson(io, `${endpoints.api}/api/cli-auth/sessions`, startBody, config);
  }
  if (start.kind === 'failure') {
    io.err(`[espresso-notify] There is no connection to the Espresso Notify API (${describeFailure(start.failure)}), so the browser login cannot start. Give the public key yourself with \`--key <pk>\` or ${KEY_ENV}.\n`);
    if (config.canAsk ?? (io.isTTY && !isCi(io.env.CI))) {
      const pasted = (await io.ask('Paste the public key of the project to go on without the login, or press Enter to stop: ')).trim();
      if (pasted) {
        const problem = keyProblem(pasted);
        if (problem) io.err(`[espresso-notify] ${problem}\n`);
        else return { ok: true, result: { key: pasted, source: 'prompt' } };
      }
    }
    return { ok: false, end: 'start_failed', code: 2 };
  }
  if (start.status !== 201 || !start.body || typeof start.body !== 'object') {
    const code = codeOf(start.body);
    if (start.status === 429 || start.status === 503 || code === 'busy' || code === 'rate_limited') {
      io.err(`[espresso-notify] The login service is busy right now.${start.retryAfterMs ? ` Try again in ${Math.ceil(start.retryAfterMs / 1000)} s.` : ' Try again in a moment.'}\n`);
      return { ok: false, end: start.status === 503 ? 'busy' : 'rate_limited', code: 2, retryAfterMs: start.retryAfterMs ?? undefined };
    }
    io.err(`[espresso-notify] The login could not be started (the server answered ${start.status}).\n`);
    return { ok: false, end: 'start_failed', code: 2 };
  }
  const session = start.body as { session_id?: unknown; user_code?: unknown; interval?: unknown };
  if (typeof session.session_id !== 'string' || !SESSION_ID.test(session.session_id) || typeof session.user_code !== 'string' || session.user_code.length > 16) {
    io.err('[espresso-notify] The login service answered in a form the wizard does not understand.\n');
    return { ok: false, end: 'unexpected', code: 2 };
  }
  state.session = { id: session.session_id, verifier, api: endpoints.api };

  // The address is built here from the dashboard address of the build; no address from an answer is ever opened.
  const address = `${endpoints.panel}/cli-auth#s=${session.session_id}`;
  let opened = false;
  try {
    checkBrowserUrl(address, endpoints.panel);
    if (canOpenBrowser(io)) opened = await io.openBrowser(address, endpoints.panel);
  } catch {
    opened = false;
  }
  io.out(opened ? 'Opened your browser to sign in and pick the project.\n' : 'Open this address in a browser to sign in and pick the project:\n');
  io.out(`  ${address}\n`);
  io.out(`Check that the page shows this code before you approve: ${session.user_code}\n`);
  io.out('Waiting for the approval (up to 10 minutes)...\n');

  const outcome = await poll(io, endpoints, state, session.session_id, verifier, typeof session.interval === 'number' ? session.interval * 1000 : POLL_INTERVAL_MS, config);
  if (!outcome.ok && !state.interrupted) state.session = null;
  return outcome;
}

async function poll(io: LoginIo, endpoints: Endpoints, state: LoginState, sessionId: string, verifier: string, serverInterval: number, config: LoginConfig): Promise<BrowserOutcome> {
  const began = io.now();
  let interval = Math.max(POLL_INTERVAL_MS, serverInterval);
  let failures = 0;
  let wait = interval;
  /** The next wait: the back-off up to 30 s, but never less than the `Retry-After` of the server, and never past the end of the 10 minutes. */
  const waitOf = (base: number, retryAfter: number | null): number =>
    Math.min(Math.max(Math.min(base, MAX_INTERVAL_MS), retryAfter ?? 0), Math.max(0, POLL_BUDGET_MS - (io.now() - began)));
  for (;;) {
    await io.sleep(wait);
    if (state.interrupted) return { ok: false, end: 'cancelled', code: 1 };
    if (io.now() - began >= POLL_BUDGET_MS) {
      io.err('[espresso-notify] The login was not approved in 10 minutes.\n');
      return { ok: false, end: 'expired', code: 2 };
    }
    const reply: Reply = await postJson(io, `${endpoints.api}/api/cli-auth/token`, { session_id: sessionId, verifier }, config);
    if (state.interrupted) return { ok: false, end: 'cancelled', code: 1 };
    if (reply.kind === 'failure') {
      failures += 1;
      wait = waitOf(interval * 2 ** failures, null);
      io.err(`[espresso-notify] The login is still pending, but ${describeFailure(reply.failure)}. Trying again in ${Math.round(wait / 1000)} s.\n`);
      if (failures >= 5 && (config.canAsk ?? (io.isTTY && !isCi(io.env.CI)))) {
        const pasted = (await io.ask('Paste the public key of the project to go on without the login, or press Enter to keep waiting: ')).trim();
        if (pasted) {
          const problem = keyProblem(pasted);
          if (problem) io.err(`[espresso-notify] ${problem}\n`);
          else return { ok: true, result: { key: pasted, source: 'prompt' } };
        }
        failures = 0;
      }
      continue;
    }
    failures = 0;
    wait = interval;
    const code = codeOf(reply.body);
    if (reply.status === 200) {
      const status = (reply.body as { status?: unknown } | null)?.status;
      if (status === 'pending') continue;
      if (status === 'approved') {
        const approved = readApproved(reply.body);
        const problem = approved ? keyProblem(approved.key) : 'no key';
        if (!approved || problem) {
          io.err('[espresso-notify] The server returned a key the wizard cannot use, so nothing was written. Use `--key` to give the public key yourself.\n');
          return { ok: false, end: 'bad_key', code: 2 };
        }
        if (state.session) state.session.consumed = true;
        return { ok: true, result: { ...approved, source: 'browser' } };
      }
      io.err('[espresso-notify] The login service answered in a form the wizard does not understand.\n');
      return { ok: false, end: 'unexpected', code: 2 };
    }
    if (reply.status === 429) {
      if (code === 'slow_down') interval = Math.min(MAX_INTERVAL_MS, interval + SLOW_DOWN_EXTRA_MS);
      wait = waitOf(interval, reply.retryAfterMs);
      continue;
    }
    if (reply.status >= 500) {
      failures += 1;
      wait = waitOf(interval * 2 ** failures, reply.retryAfterMs);
      io.err(`[espresso-notify] The login service had a problem (${reply.status}). Trying again in ${Math.round(wait / 1000)} s.\n`);
      continue;
    }
    switch (code) {
      case 'session_denied':
        io.err('[espresso-notify] The access was denied in the browser. Nothing was changed.\n');
        return { ok: false, end: 'denied', code: 1 };
      case 'session_cancelled':
        io.err('[espresso-notify] The login was cancelled. Nothing was changed.\n');
        return { ok: false, end: 'cancelled', code: 1 };
      case 'session_expired':
        io.err('[espresso-notify] The login link expired before it was approved.\n');
        return { ok: false, end: 'expired', code: 2 };
      case 'session_used':
        io.err('[espresso-notify] This login was already used. Run the wizard again.\n');
        return { ok: false, end: 'used', code: 2 };
      case 'invalid_verifier':
        io.err('[espresso-notify] The server did not accept this terminal for the login. Run the wizard again.\n');
        return { ok: false, end: 'invalid_verifier', code: 2 };
      default:
        io.err(`[espresso-notify] The login service answered with an error the wizard does not know (${reply.status}).\n`);
        return { ok: false, end: 'unexpected', code: 2 };
    }
  }
}
