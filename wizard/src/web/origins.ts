/**
 * The sites that may use the public key (SWW-04): normalized the way the server normalizes them, so the list the wizard offers
 * is one the server accepts, and the question that asks for the site in production. The wizard only suggests: the dashboard page
 * records what the person ticks, with the person's account.
 */
import { domainToASCII } from 'node:url';
import type { Options } from '../args';
import type { Io } from '../spawn';
import { isInteractive } from '../spawn';
import type { ManualStep } from '../plan';
import type { WebDetection } from './detect';

export const MAX_SUGGESTED_ORIGINS = 10;
const MAX_LENGTH = 255;
const EXAMPLE = 'https://www.example.com';

export type OriginResult = { ok: true; origin: string } | { ok: false; why: string };

const bad = (why: string): OriginResult => ({ ok: false, why });
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

/**
 * `scheme://host[:port]`, with no path, query, credentials or wildcard; `http` only for `localhost`, `127.0.0.1` and `::1`;
 * a host with letters outside ASCII in punycode; the default port dropped. The rules of `NormalizeWebOrigin` of the server
 * (the table of `__tests__/web/origin-cases.json` was produced by running that function), so what passes here passes there.
 */
export function normalizeOrigin(raw: string): OriginResult {
  const text = String(raw).trim();
  if (text === '') return bad('it is empty');
  if (text.length > MAX_LENGTH) return bad(`it is longer than ${MAX_LENGTH} characters`);
  if (text.includes('*')) return bad('a wildcard (*) is not allowed; list each site');
  if (/[\\ \t\r\n]/.test(text)) return bad('it has a space or a backslash');
  const head = /^([A-Za-z][A-Za-z0-9+.-]*):(.*)$/s.exec(text);
  if (!head || !head[2].startsWith('//')) return bad(`it must start with https:// (for example ${EXAMPLE})`);
  const scheme = head[1].toLowerCase();
  if (text.includes('?')) return bad('it has a query');
  const hash = text.indexOf('#');
  if (hash >= 0 && text.slice(hash + 1) !== '') return bad('it has a fragment');
  const rest = head[2].slice(2).split('#')[0];
  const slash = rest.indexOf('/');
  const authority = slash < 0 ? rest : rest.slice(0, slash);
  const path = slash < 0 ? '' : rest.slice(slash);
  if (path !== '' && path !== '/') return bad(`it has a path (${path}); an origin is the scheme, the host and the port only, such as ${EXAMPLE}`);
  if (authority.includes('@')) return bad('it has a user name or a password');
  let host: string;
  let port = '';
  if (authority.startsWith('[')) {
    const close = authority.indexOf(']');
    if (close < 0) return bad('it is not a valid address');
    host = authority.slice(1, close);
    const after = authority.slice(close + 1);
    if (after !== '') {
      if (!after.startsWith(':') || !/^:\d*$/.test(after)) return bad('it is not a valid address');
      port = after.slice(1);
    }
  } else {
    const colon = authority.lastIndexOf(':');
    host = colon < 0 ? authority : authority.slice(0, colon);
    if (colon >= 0) {
      const after = authority.slice(colon + 1);
      if (!/^\d*$/.test(after)) return bad('it is not a valid address');
      port = after;
    }
  }
  if (host === '') return bad('it has no host');
  if (host.includes('%')) return bad('it is not a valid address');
  if (/[^\x00-\x7f]/.test(host)) {
    const ascii = domainToASCII(host);
    if (ascii === '') return bad('the host is not a valid name');
    host = ascii;
  }
  host = host.toLowerCase();
  if (scheme !== 'https' && scheme !== 'http') return bad(`it must start with https:// (for example ${EXAMPLE})`);
  if (scheme === 'http' && !LOCAL_HOSTS.has(host)) return bad('http is only allowed for localhost; use https://');
  if ((scheme === 'https' && port === '443') || (scheme === 'http' && port === '80')) port = '';
  const shown = host.includes(':') ? `[${host}]` : host;
  return { ok: true, origin: `${scheme}://${shown}${port !== '' ? `:${port}` : ''}` };
}

export type OriginIo = Pick<Io, 'out' | 'err' | 'ask' | 'isTTY' | 'env'>;

export type Suggested = { ok: true; origins: string[] } | { ok: false; code: 1 };

/** The origin of the development server: `http://localhost:<port>`. */
export const devOrigin = (web: Pick<WebDetection, 'devPort'>): string => `http://localhost:${web.devPort}`;

const REPLACE_ATTEMPTS = 3;

/**
 * The list the wizard offers: the development origin, each `--origin` and, with a person at the terminal and none given, the
 * site in production. An origin that is not valid is said (which one and why) and asked again, or, without a terminal, ends
 * the run with 1. Never more than ten.
 */
export async function suggestOrigins(io: OriginIo, options: Pick<Options, 'origins' | 'yes'>, web: Pick<WebDetection, 'devPort'>): Promise<Suggested> {
  const interactive = isInteractive(io) && !options.yes;
  const origins: string[] = [devOrigin(web)];
  const add = (origin: string): void => {
    if (!origins.includes(origin)) origins.push(origin);
  };
  const reject = (typed: string, why: string): void => io.err(`[espresso-notify] "${typed.slice(0, 80)}" cannot be used as a site: ${why}.\n`);

  for (const typed of options.origins) {
    let result = normalizeOrigin(typed);
    if (!result.ok) {
      reject(typed, result.why);
      if (!interactive) return { ok: false, code: 1 };
      for (let attempt = 0; attempt < REPLACE_ATTEMPTS && !result.ok; attempt += 1) {
        const answer = (await io.ask('Address of your site (https://...), or press Enter to skip it: ')).trim();
        if (answer === '') break;
        result = normalizeOrigin(answer);
        if (!result.ok) reject(answer, result.why);
      }
    }
    if (result.ok) add(result.origin);
  }

  if (interactive && options.origins.length === 0) {
    for (let attempt = 0; attempt < REPLACE_ATTEMPTS; attempt += 1) {
      const answer = (await io.ask('Address of your site (https://...), or press Enter to skip it: ')).trim();
      if (answer === '') break;
      const result = normalizeOrigin(answer);
      if (result.ok) {
        add(result.origin);
        break;
      }
      reject(answer, result.why);
    }
  }

  if (origins.length > MAX_SUGGESTED_ORIGINS) {
    io.err(`[espresso-notify] At most ${MAX_SUGGESTED_ORIGINS} sites can be offered in one run; ${origins.length} were given. Run again with fewer \`--origin\` values.\n`);
    return { ok: false, code: 1 };
  }
  return { ok: true, origins };
}

/** The line a dry run prints in place of the call to the dashboard. */
export const dryRunLine = (origins: readonly string[]): string => `These origins would be offered to the dashboard: ${origins.join(', ')}`;

export const ORIGINS_STEP_ID = 'web-origins';
const WHERE = 'Add them under Allowed web origins in the Web Push tab of your project';

/** What the dashboard recorded and what is left to the person, from the origins offered and the `origins_added` of the exchange. */
export function originsLeft(offered: readonly string[], added: readonly string[] | undefined): string[] {
  if (added === undefined) return [...offered];
  const recorded = new Set(added);
  return offered.filter((origin) => !recorded.has(origin));
}

/** The manual step for the origins nobody recorded; `null` when every offered origin was recorded. The step is listed even when the project still accepts any site. */
export function originsStep(offered: readonly string[], added: readonly string[] | undefined): ManualStep | null {
  const left = originsLeft(offered, added);
  if (left.length === 0 && offered.length > 0) return null;
  return { id: ORIGINS_STEP_ID, label: 'Allowed web origins', line: left.length > 0 ? `${left.join(', ')}. ${WHERE}.` : `${WHERE}, with the address of every site that uses the key.` };
}
