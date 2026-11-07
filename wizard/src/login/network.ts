import type { Io } from '../spawn';

export type TransportFailure = 'dns' | 'tls' | 'refused' | 'timeout' | 'other';

export type Reply =
  | { kind: 'reply'; status: number; body: unknown; retryAfterMs: number | null }
  | { kind: 'failure'; failure: TransportFailure };

export const REQUEST_TIMEOUT_MS = 10_000;

const DNS = new Set(['ENOTFOUND', 'EAI_AGAIN', 'EAI_NODATA', 'EAI_FAIL']);
const REFUSED = new Set(['ECONNREFUSED', 'ECONNRESET', 'ENETUNREACH', 'EHOSTUNREACH', 'ENETDOWN', 'EPIPE', 'UND_ERR_SOCKET', 'ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT']);

/** Why a request did not get an answer, from the error `fetch` threw (the code sits in `cause`). */
export function classifyFailure(error: unknown): TransportFailure {
  const seen: unknown[] = [];
  for (let current: unknown = error; current && typeof current === 'object' && !seen.includes(current); current = (current as { cause?: unknown }).cause) {
    seen.push(current);
    const { code, name } = current as { code?: unknown; name?: unknown };
    if (name === 'AbortError' || name === 'TimeoutError') return 'timeout';
    if (typeof code === 'string') {
      if (DNS.has(code)) return 'dns';
      if (REFUSED.has(code)) return 'refused';
      if (/CERT|TLS|SSL|SELF_SIGNED|UNABLE_TO_VERIFY/.test(code)) return 'tls';
    }
  }
  return 'other';
}

/** The wait a `Retry-After` header asks for, in milliseconds: seconds, or an HTTP date. */
export function retryAfterMs(value: string | null, now: number): number | null {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.round(seconds * 1000);
  const date = Date.parse(value);
  return Number.isNaN(date) ? null : Math.max(0, date - now);
}

export interface PostConfig {
  timeoutMs?: number;
}

/**
 * One POST with a JSON body, with a limit of 10 s for the answer. Never throws: a failure is a value. The body of the answer
 * is parsed when it is JSON. `Accept-Language: en` is always sent and the wizard decides only by the `code` of the answer.
 */
export async function postJson(io: Pick<Io, 'fetch' | 'now'>, url: string, body: unknown, config: PostConfig = {}): Promise<Reply> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs ?? REQUEST_TIMEOUT_MS);
  try {
    const response = await io.fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'Accept-Language': 'en' },
      body: JSON.stringify(body),
      signal: controller.signal,
      redirect: 'error',
    });
    let parsed: unknown = null;
    try {
      parsed = await response.json();
    } catch {
      parsed = null;
    }
    return { kind: 'reply', status: response.status, body: parsed, retryAfterMs: retryAfterMs(response.headers.get('retry-after'), io.now()) };
  } catch (error) {
    return { kind: 'failure', failure: controller.signal.aborted ? 'timeout' : classifyFailure(error) };
  } finally {
    clearTimeout(timer);
  }
}

/** The stable `code` of an error answer, or `null`. */
export function codeOf(body: unknown): string | null {
  const code = body && typeof body === 'object' ? (body as { code?: unknown }).code : undefined;
  return typeof code === 'string' ? code : null;
}

export function describeFailure(failure: TransportFailure): string {
  switch (failure) {
    case 'dns':
      return 'the address of the Espresso Notify API could not be found (DNS)';
    case 'tls':
      return 'the secure connection to the Espresso Notify API failed (certificate)';
    case 'timeout':
      return 'the Espresso Notify API did not answer in time';
    case 'refused':
      return 'the connection to the Espresso Notify API was refused or dropped';
    default:
      return 'the Espresso Notify API could not be reached';
  }
}

