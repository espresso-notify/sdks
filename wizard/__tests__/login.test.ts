import { readFileSync } from 'fs';
import path from 'path';
import { parseArgs } from '../src/args';
import { browserLogin, PLACEHOLDER_KEY, resolveEndpoints, type LoginIo, type LoginState } from '../src/login';
import { obtainKey } from '../src/login/key-source';
import { classifyFailure } from '../src/login/network';
import { challengeOf, newVerifier, osFamily } from '../src/login/pkce';

const GOLD = path.join(__dirname, 'fixtures', 'cli-auth');
const gold = (name: string): Record<string, unknown> => JSON.parse(readFileSync(path.join(GOLD, `${name}.json`), 'utf8'));
const ENDPOINTS = { api: 'https://api.example.test', panel: 'https://panel.example.test' };
const SESSION_ID = 'S'.repeat(43);

type Handler = (body: Record<string, unknown>, headers: Record<string, string>) => { status: number; body: unknown; headers?: Record<string, string> } | 'throw' | 'hang' | Error;

interface Rig {
  io: LoginIo;
  out: string[];
  err: string[];
  calls: { url: string; body: Record<string, unknown>; headers: Record<string, string> }[];
  sleeps: number[];
  opened: string[];
  clock: { now: number };
  handlers: { start?: Handler; token?: Handler };
  answers: string[];
}

function rig(opts: { tty?: boolean; env?: Record<string, string>; canOpen?: boolean } = {}): Rig {
  const clock = { now: 1_000_000 };
  const r: Rig = { out: [], err: [], calls: [], sleeps: [], opened: [], clock, handlers: {}, answers: [], io: undefined as never };
  const fetchFake = (async (url: string, init: { body: string; headers: Record<string, string>; signal: AbortSignal }) => {
    const body = JSON.parse(init.body) as Record<string, unknown>;
    r.calls.push({ url, body, headers: init.headers });
    const which = url.endsWith('/sessions') ? 'start' : 'token';
    const handler = r.handlers[which];
    if (!handler) throw new Error(`no handler for ${which}`);
    const out = handler(body, init.headers);
    if (out === 'hang') {
      return new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
    }
    if (out === 'throw') throw Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error('boom'), { code: 'ECONNREFUSED' }) });
    if (out instanceof Error) throw out;
    return new Response(JSON.stringify(out.body), { status: out.status, headers: out.headers });
  }) as unknown as typeof fetch;
  r.io = {
    fetch: fetchFake,
    now: () => clock.now,
    sleep: async (ms) => {
      r.sleeps.push(ms);
      clock.now += ms;
    },
    randomBytes: (n) => Buffer.alloc(n, 7),
    platform: 'darwin',
    env: opts.env ?? {},
    isTTY: opts.tty ?? true,
    out: (t) => void r.out.push(t),
    err: (t) => void r.err.push(t),
    ask: async () => r.answers.shift() ?? '',
    openBrowser: async (url) => {
      r.opened.push(url);
      return opts.canOpen ?? true;
    },
  };
  return r;
}

const startOk = (): ReturnType<Handler> => ({ status: 201, body: { ...gold('start_201'), session_id: SESSION_ID, user_code: 'BCDF-GHJK' } });
const pending = (): ReturnType<Handler> => ({ status: 200, body: gold('token_200_pending') });
const approved = (patch: Record<string, unknown> = {}): ReturnType<Handler> => ({ status: 200, body: { ...gold('token_200_approved'), ...patch } });
const fail = (name: string, status: number, headers?: Record<string, string>): ReturnType<Handler> => ({ status, body: gold(name), headers });

const login = (r: Rig, config = {}) => {
  const state: LoginState = { session: null };
  return browserLogin(r.io, ENDPOINTS, state, config).then((outcome) => ({ outcome, state }));
};

describe('PKCE (SW2-01.1)', () => {
  it('the challenge is base64url(sha256(verifier)): the vector of RFC 7636', () => {
    expect(challengeOf('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  });
  it('the verifier is 32 random bytes as 43 base64url characters, and a different one each time', () => {
    let seed = 0;
    const random = (n: number) => Buffer.alloc(n, (seed += 1));
    const a = newVerifier(random);
    const b = newVerifier(random);
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(a, 'base64url')).toHaveLength(32);
    expect(a).not.toBe(b);
  });
  it('the OS family is one of the four the server accepts', () => {
    expect(['darwin', 'linux', 'win32', 'freebsd', 'sunos'].map(osFamily)).toEqual(['darwin', 'linux', 'win32', 'other', 'other']);
  });
});

describe('start and address (SW2-01.1, .2, .22, SW2-09.2)', () => {
  it('sends only the challenge and the client name, version and OS family', async () => {
    const r = rig();
    r.handlers.start = startOk;
    r.handlers.token = () => approved();
    await login(r);
    const body = r.calls[0].body;
    expect(Object.keys(body).sort()).toEqual(['challenge', 'client']);
    expect(Object.keys(body.client as object).sort()).toEqual(['name', 'os', 'version']);
    expect(body.client).toEqual({ name: '@espresso-notify/wizard', version: '0.2.1', os: 'darwin' });
    expect(body.challenge).toBe(challengeOf(newVerifier(() => Buffer.alloc(32, 7))));
    expect(JSON.stringify(body)).not.toMatch(/\/(Users|home|work)|node_modules|package/);
  });

  it('builds the address from the dashboard constant and the session id, prints it with the code, and opens only that', async () => {
    const r = rig();
    r.handlers.start = () => ({ status: 201, body: { ...gold('start_201'), session_id: SESSION_ID, user_code: 'BCDF-GHJK', url: 'https://evil.example/steal', verification_uri: 'https://evil.example' } });
    r.handlers.token = () => approved();
    await login(r);
    const address = `${ENDPOINTS.panel}/cli-auth#s=${SESSION_ID}`;
    expect(r.opened).toEqual([address]);
    expect(r.out.join('')).toContain(address);
    expect(r.out.join('')).toContain('BCDF-GHJK');
    expect(r.out.join('') + r.err.join('')).not.toContain('evil.example');
  });

  it('prints the address and the code and keeps waiting when the browser cannot be opened', async () => {
    const r = rig({ canOpen: false });
    r.handlers.start = startOk;
    r.handlers.token = () => approved();
    const { outcome } = await login(r);
    expect(outcome.ok).toBe(true);
    expect(r.out.join('')).toContain('Open this address in a browser');
  });

  it('does not try to open a browser in CI', async () => {
    const r = rig({ env: { CI: 'true' } });
    r.handlers.start = startOk;
    r.handlers.token = () => approved();
    await login(r);
    expect(r.opened).toEqual([]);
    expect(r.out.join('')).toContain(`${ENDPOINTS.panel}/cli-auth#s=${SESSION_ID}`);
  });

  it('--panel-url and --api-url take https or loopback and say the address is not the official one', () => {
    const base = { api: 'https://api.espressonotify.com', panel: 'https://espressonotify.com' };
    const out: string[] = [];
    const io = { out: (t: string) => void out.push(t), err: (t: string) => void out.push(t) };
    expect(resolveEndpoints(io, parseArgs(['--panel-url', 'https://staging.example.test']), base)).toEqual({ ...base, panel: 'https://staging.example.test' });
    expect(out.join('')).toContain('is not the official dashboard address');
    expect(resolveEndpoints(io, parseArgs(['--api-url', 'http://localhost:8080']), base)).toEqual({ ...base, api: 'http://localhost:8080' });
    expect(resolveEndpoints(io, parseArgs([]), base)).toEqual(base);
    for (const bad of ['http://evil.example', 'ftp://x.example', 'not a url', 'https://user:pw@x.example']) {
      expect(resolveEndpoints(io, parseArgs(['--panel-url', bad]), base)).toBeNull();
    }
  });
});

describe('polling (SW2-01.10, .20, SW2-09.3), with the golden answers of the server', () => {
  it('polls every 3 s until approved and returns the key, the names and the credentials', async () => {
    const r = rig();
    r.handlers.start = startOk;
    let n = 0;
    r.handlers.token = () => (++n < 3 ? pending() : approved());
    const { outcome, state } = await login(r);
    expect(r.sleeps).toEqual([3000, 3000, 3000]);
    expect(outcome).toEqual({
      ok: true,
      result: {
        key: gold('token_200_approved').public_key,
        source: 'browser',
        organization: 'Example Org',
        project: 'Example App',
        credentials: { fcm: false, apns: false, expo: false },
        billing: 'ok',
      },
    });
    expect(state.session).not.toBeNull();
    expect(r.calls[1].body).toEqual({ session_id: SESSION_ID, verifier: newVerifier(() => Buffer.alloc(32, 7)) });
  });

  it('adds 5 s after a 429 slow_down and keeps that interval', async () => {
    const r = rig();
    r.handlers.start = startOk;
    const answers = [fail('token_429_slow_down', 429), pending(), approved()];
    r.handlers.token = () => answers.shift()!;
    await login(r);
    expect(r.sleeps).toEqual([3000, 8000, 8000]);
  });

  it('sends Accept-Language: en on every call and decides only by the code, never printing the phrase of the server', async () => {
    const r = rig();
    r.handlers.start = startOk;
    r.handlers.token = () => fail('token_410_session_denied', 410);
    const { outcome } = await login(r);
    expect(outcome).toMatchObject({ ok: false, end: 'denied', code: 1 });
    expect(r.calls.every((c) => c.headers['Accept-Language'] === 'en')).toBe(true);
    expect(r.err.join('')).not.toContain(String(gold('token_410_session_denied').error));
    // the same code with another phrase decides the same
    const other = rig();
    other.handlers.start = startOk;
    other.handlers.token = () => ({ status: 410, body: { code: 'session_denied', error: 'Acesso negado no navegador.' } });
    expect((await login(other)).outcome).toMatchObject({ end: 'denied', code: 1 });
    expect(other.err.join('')).not.toContain('Acesso negado');
  });

  it.each([
    ['token_410_session_denied', 'denied', 1],
    ['token_410_session_cancelled', 'cancelled', 1],
    ['token_410_session_expired', 'expired', 2],
    ['token_410_session_used', 'used', 2],
  ] as const)('%s ends the wait with %s and exit code %i', async (file, end, code) => {
    const r = rig();
    r.handlers.start = startOk;
    r.handlers.token = () => fail(file, 410);
    const { outcome, state } = await login(r);
    expect(outcome).toMatchObject({ ok: false, end, code });
    expect(state.session).toBeNull();
  });

  it('403 invalid_verifier ends with 2 and the same message whatever the phrase', async () => {
    const r = rig();
    r.handlers.start = startOk;
    r.handlers.token = () => fail('token_403_invalid_verifier', 403);
    expect((await login(r)).outcome).toMatchObject({ ok: false, end: 'invalid_verifier', code: 2 });
  });

  it('gives up after 600 s in total with exit code 2', async () => {
    const r = rig();
    r.handlers.start = startOk;
    r.handlers.token = pending;
    const { outcome } = await login(r);
    expect(outcome).toMatchObject({ ok: false, end: 'expired', code: 2 });
    expect(r.sleeps.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(600_000);
    expect(r.calls.length).toBeLessThanOrEqual(1 + 200);
  });

  it('a request that does not answer is cut after the limit and the message tells "pending" from "cannot reach the API"', async () => {
    const r = rig();
    r.handlers.start = startOk;
    const answers: ReturnType<Handler>[] = ['hang', approved()];
    r.handlers.token = () => answers.shift()!;
    const { outcome } = await login(r, { timeoutMs: 15 });
    expect(outcome.ok).toBe(true);
    expect(r.err.join('')).toContain('The login is still pending, but the Espresso Notify API did not answer in time');
  });

  it('a transport failure backs off (3 s, then longer, up to 30 s) and goes on; a 5xx is retried', async () => {
    const r = rig();
    r.handlers.start = startOk;
    const answers: ReturnType<Handler>[] = ['throw', 'throw', { status: 503, body: {} }, approved()];
    r.handlers.token = () => answers.shift()!;
    const { outcome } = await login(r);
    expect(outcome.ok).toBe(true);
    const waits = r.sleeps.slice(1);
    expect(waits[0]).toBeGreaterThan(3000);
    expect(waits[1]).toBeGreaterThan(waits[0]);
    expect(Math.max(...r.sleeps)).toBeLessThanOrEqual(30_000);
    expect(r.err.join('')).toContain('connection to the Espresso Notify API was refused');
  });

  it('start failures: unreachable API and busy service exit with 2 and never open the browser', async () => {
    const down = rig();
    down.handlers.start = () => 'throw';
    expect((await login(down)).outcome).toMatchObject({ ok: false, code: 2 });
    expect(down.err.join('')).toContain('--key');
    expect(down.opened).toEqual([]);
    const busy = rig();
    busy.handlers.start = () => fail('start_503_busy', 503, { 'Retry-After': '30' });
    const result = await login(busy);
    expect(result.outcome).toMatchObject({ ok: false, end: 'busy', code: 2, retryAfterMs: 30_000 });
    expect(busy.err.join('')).toContain('30 s');
  });
});

describe('the key the server returns (SW2-01.16, SW2-07.7)', () => {
  it.each([
    ['a secret key', 'sk_live_SUPERSECRET0123456789'],
    ['a key of another shape', 'not-a-key-1234'],
    ['an empty key', ''],
  ])('refuses %s, never prints it and exits 2', async (_why, key) => {
    const r = rig();
    r.handlers.start = startOk;
    r.handlers.token = () => approved({ public_key: key });
    const { outcome } = await login(r);
    expect(outcome).toMatchObject({ ok: false, end: 'bad_key', code: 2 });
    expect(r.out.join('') + r.err.join('')).not.toContain(key || '\u0000');
  });
});

describe('obtainKey without the server (SW2-01.16, .17, .23)', () => {
  const never = (r: Rig) => {
    r.handlers.start = () => {
      throw new Error('the server must not be called');
    };
    r.handlers.token = r.handlers.start;
  };

  it('--key makes no call and does not open the browser', async () => {
    const r = rig();
    never(r);
    const out = await obtainKey(r.io, parseArgs(['--key', 'pk_live_abcd1234']), ENDPOINTS);
    expect(out).toEqual({ ok: true, result: { key: 'pk_live_abcd1234', source: 'flag' } });
    expect(r.calls).toEqual([]);
    expect(r.opened).toEqual([]);
  });

  it('--key with a secret key or a bad shape exits 1 without repeating it', async () => {
    for (const key of ['sk_live_THESECRETVALUE', 'zzz_12345']) {
      const r = rig();
      const out = await obtainKey(r.io, parseArgs(['--key', key]), ENDPOINTS);
      expect(out).toEqual({ ok: false, code: 1 });
      expect(r.err.join('')).not.toContain(key);
    }
  });

  it('--dry-run uses the sample key, says the real key would come from the login, and calls nothing', async () => {
    const r = rig();
    never(r);
    const out = await obtainKey(r.io, parseArgs(['--dry-run']), ENDPOINTS);
    expect(out).toEqual({ ok: true, result: { key: PLACEHOLDER_KEY, source: 'dry-run' } });
    expect(r.out.join('')).toContain('real key would come from the browser login');
    expect(r.calls).toEqual([]);
    expect(r.opened).toEqual([]);
  });

  it('--skip-connect takes --key, or on a terminal a pasted key, and calls nothing', async () => {
    const withKey = rig();
    never(withKey);
    expect(await obtainKey(withKey.io, parseArgs(['--skip-connect', '--key', 'pk_test_abcd1234']), ENDPOINTS)).toMatchObject({ ok: true, result: { key: 'pk_test_abcd1234' } });
    const pasted = rig();
    never(pasted);
    pasted.answers.push('pk_live_pasted1234');
    expect(await obtainKey(pasted.io, parseArgs(['--skip-connect']), ENDPOINTS)).toEqual({ ok: true, result: { key: 'pk_live_pasted1234', source: 'prompt' } });
    expect(pasted.calls).toEqual([]);
    expect(pasted.opened).toEqual([]);
    const secret = rig();
    secret.answers.push('sk_live_PASTEDSECRET');
    expect(await obtainKey(secret.io, parseArgs(['--skip-connect']), ENDPOINTS)).toEqual({ ok: false, code: 1 });
    expect(secret.err.join('')).not.toContain('PASTEDSECRET');
  });

  it('without a terminal and without --key exits 1 and names the option', async () => {
    const r = rig({ tty: false });
    never(r);
    expect(await obtainKey(r.io, parseArgs([]), ENDPOINTS)).toEqual({ ok: false, code: 1 });
    expect(r.err.join('')).toContain('`--key <pk>`');
    expect(r.calls).toEqual([]);
    const skip = rig({ tty: false });
    expect(await obtainKey(skip.io, parseArgs(['--skip-connect']), ENDPOINTS)).toEqual({ ok: false, code: 1 });
    expect(skip.err.join('')).toContain('`--key <pk>`');
  });

  it('on a terminal without a key it runs the browser login', async () => {
    const r = rig();
    r.handlers.start = startOk;
    r.handlers.token = () => approved();
    const out = await obtainKey(r.io, parseArgs([]), ENDPOINTS);
    expect(out).toMatchObject({ ok: true, result: { source: 'browser', project: 'Example App' } });
  });
});

describe('classifyFailure', () => {
  it('reads the code in the cause chain of a fetch error', () => {
    const wrap = (code: string) => Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error('x'), { code }) });
    expect(classifyFailure(wrap('ENOTFOUND'))).toBe('dns');
    expect(classifyFailure(wrap('UNABLE_TO_VERIFY_LEAF_SIGNATURE'))).toBe('tls');
    expect(classifyFailure(wrap('ECONNREFUSED'))).toBe('refused');
    expect(classifyFailure(Object.assign(new Error('t'), { name: 'TimeoutError' }))).toBe('timeout');
    expect(classifyFailure(new Error('?'))).toBe('other');
  });
});
