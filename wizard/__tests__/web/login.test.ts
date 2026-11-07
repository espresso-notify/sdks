// feature: platform.installer
// SWW-04.1, .4 to .7, .10: the start of the login in the web flow, the two fields of the exchange, and the paths with no server.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from '../../src/args';
import { browserLogin, PLACEHOLDER_KEY, type LoginIo, type LoginState } from '../../src/login';
import { obtainKey } from '../../src/login/key-source';
import { challengeOf, newVerifier } from '../../src/login/pkce';
import { originsStep } from '../../src/web/origins';

const GOLD = path.join(__dirname, '..', 'fixtures', 'cli-auth');
const gold = (name: string): Record<string, unknown> => JSON.parse(readFileSync(path.join(GOLD, `${name}.json`), 'utf8'));
const ENDPOINTS = { api: 'https://api.example.test', panel: 'https://panel.example.test' };
const SESSION_ID = 'S'.repeat(43);
const VERIFIER = newVerifier(() => Buffer.alloc(32, 7));
const ORIGINS = ['http://localhost:5173', 'https://www.example.com'];

type Reply = { status: number; body: unknown };

function rig(opts: { env?: Record<string, string>; tty?: boolean; token?: () => Reply; answers?: string[] } = {}) {
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  const out: string[] = [];
  const err: string[] = [];
  const answers = [...(opts.answers ?? [])];
  const clock = { now: 1_000_000 };
  const fetchFake = (async (url: string, init: { body: string }) => {
    const body = JSON.parse(init.body) as Record<string, unknown>;
    calls.push({ url, body });
    const reply: Reply = url.endsWith('/sessions') ? { status: 201, body: { ...gold('start_201'), session_id: SESSION_ID, user_code: 'BCDF-GHJK' } } : (opts.token ?? (() => ({ status: 200, body: gold('token_200_approved') })))();
    return new Response(JSON.stringify(reply.body), { status: reply.status });
  }) as unknown as typeof fetch;
  const io: LoginIo = {
    fetch: fetchFake,
    now: () => clock.now,
    sleep: async (ms) => void (clock.now += ms),
    randomBytes: (n) => Buffer.alloc(n, 7),
    platform: 'darwin',
    env: opts.env ?? {},
    isTTY: opts.tty ?? true,
    out: (t) => void out.push(t),
    err: (t) => void err.push(t),
    ask: async () => answers.shift() ?? '',
    openBrowser: async () => true,
  };
  return { io, calls, out, err };
}

const state = (): LoginState => ({ session: null });
const approved = (extra: Record<string, unknown> = {}): Reply => ({ status: 200, body: { ...gold('token_200_approved'), ...extra } });

describe('the start of the session in the web flow (SWW-04.1, .4)', () => {
  it('carries integration web and the origins offered, and nothing besides the challenge and the client of the base handshake', async () => {
    const r = rig();
    await browserLogin(r.io, ENDPOINTS, state(), { web: { origins: ORIGINS } });
    const body = r.calls[0].body;
    expect(Object.keys(body).sort()).toEqual(['challenge', 'client', 'integration', 'origins']);
    expect(body.integration).toBe('web');
    expect(body.origins).toEqual(ORIGINS);
    expect(body.challenge).toBe(challengeOf(VERIFIER));
    expect(Object.keys(body.client as object).sort()).toEqual(['name', 'os', 'version']);
    expect(JSON.stringify(body)).not.toMatch(/\/(Users|home|work)|node_modules|package|next|vite|angular|react/i);
  });

  it('the mobile flow sends the start it always sent, with no new field', async () => {
    const r = rig();
    await browserLogin(r.io, ENDPOINTS, state(), {});
    expect(Object.keys(r.calls[0].body).sort()).toEqual(['challenge', 'client']);
  });

  it('keeps the PKCE handshake of the base flow: the exchange carries the session id and the verifier and nothing about the sites', async () => {
    const r = rig();
    await browserLogin(r.io, ENDPOINTS, state(), { web: { origins: ORIGINS } });
    const exchange = r.calls.find((c) => c.url.endsWith('/token'));
    expect(exchange?.body).toEqual({ session_id: SESSION_ID, verifier: VERIFIER });
  });
});

describe('the two fields of the exchange (SWW-04.5)', () => {
  it('reads web_push and origins_added into the result', async () => {
    const r = rig({ token: () => approved({ web_push: true, origins_added: ['http://localhost:5173'] }) });
    const outcome = await browserLogin(r.io, ENDPOINTS, state(), { web: { origins: ORIGINS } });
    expect(outcome.ok && outcome.result).toMatchObject({ source: 'browser', organization: 'Example Org', project: 'Example App', webPush: true, originsAdded: ['http://localhost:5173'] });
  });

  it('a no from the server is a no, and a server that sends neither leaves both undefined', async () => {
    const no = rig({ token: () => approved({ web_push: false, origins_added: [] }) });
    const first = await browserLogin(no.io, ENDPOINTS, state(), { web: { origins: ORIGINS } });
    expect(first.ok && first.result.webPush).toBe(false);
    expect(first.ok && first.result.originsAdded).toEqual([]);
    const old = rig();
    const second = await browserLogin(old.io, ENDPOINTS, state(), { web: { origins: ORIGINS } });
    expect(second.ok && second.result.webPush).toBeUndefined();
    expect(second.ok && second.result.originsAdded).toBeUndefined();
  });

  it('values of the wrong type are ignored, and only strings are kept from the list', async () => {
    const r = rig({ token: () => approved({ web_push: 'yes', origins_added: ['https://a.example.com', 7, null, '', 'https://b.example.com'] }) });
    const outcome = await browserLogin(r.io, ENDPOINTS, state(), { web: { origins: ORIGINS } });
    expect(outcome.ok && outcome.result.webPush).toBeUndefined();
    expect(outcome.ok && outcome.result.originsAdded).toEqual(['https://a.example.com', 'https://b.example.com']);
    const notAList = rig({ token: () => approved({ origins_added: 'https://a.example.com' }) });
    const second = await browserLogin(notAList.io, ENDPOINTS, state(), { web: { origins: ORIGINS } });
    expect(second.ok && second.result.originsAdded).toBeUndefined();
  });

  it('the result of the exchange never needs the fields to be usable: the key is read as before', async () => {
    const r = rig({ token: () => approved({ web_push: true }) });
    const outcome = await browserLogin(r.io, ENDPOINTS, state(), { web: { origins: ORIGINS } });
    expect(outcome.ok && outcome.result.key).toBe(gold('token_200_approved').public_key);
  });
});

describe('no call to the server, and the origins as a manual step (SWW-04.6, .7)', () => {
  const fetchNever = (r: ReturnType<typeof rig>): void => {
    expect(r.calls).toEqual([]);
  };
  const KEY = 'pk_live_0123456789abcdef';
  const config = { web: { origins: ORIGINS } };

  it('--key, ESPRESSO_PUBLIC_KEY and a pasted key (--skip-connect) call no server, and leave every offered origin to the person', async () => {
    const flag = rig();
    const byFlag = await obtainKey(flag.io, parseArgs(['--key', KEY]), ENDPOINTS, state(), config);
    const env = rig({ env: { ESPRESSO_PUBLIC_KEY: KEY } });
    const byEnv = await obtainKey(env.io, parseArgs([]), ENDPOINTS, state(), config);
    const pasted = rig({ answers: [KEY] });
    const byPaste = await obtainKey(pasted.io, parseArgs(['--skip-connect']), ENDPOINTS, state(), config);
    for (const [r, outcome, source] of [[flag, byFlag, 'flag'], [env, byEnv, 'env'], [pasted, byPaste, 'prompt']] as const) {
      fetchNever(r);
      expect(outcome.ok && outcome.result).toMatchObject({ key: KEY, source });
      expect(outcome.ok && outcome.result.originsAdded).toBeUndefined();
      const step = originsStep(ORIGINS, outcome.ok ? outcome.result.originsAdded : undefined);
      expect(step?.line).toBe('http://localhost:5173, https://www.example.com. Add them under Allowed web origins in the Web Push tab of your project.');
    }
  });

  it('the dry run uses the sample key and calls no server', async () => {
    const r = rig();
    const outcome = await obtainKey(r.io, parseArgs(['--dry-run']), ENDPOINTS, state(), config);
    fetchNever(r);
    expect(outcome.ok && outcome.result.key).toBe(PLACEHOLDER_KEY);
  });

  it('an answer with no origins_added, or with an empty one, is the same manual step', async () => {
    const r = rig();
    const outcome = await browserLogin(r.io, ENDPOINTS, state(), config);
    expect(originsStep(ORIGINS, outcome.ok ? outcome.result.originsAdded : undefined)?.label).toBe('Allowed web origins');
    expect(originsStep(ORIGINS, [])?.line).toContain('Add them under Allowed web origins in the Web Push tab of your project');
  });
});

describe('what the login prints (SWW-04.10, SWW-09.5)', () => {
  it('prints no key, verifier or origin, and the session id only in the address the person opens', async () => {
    const r = rig({ token: () => approved({ web_push: true, origins_added: ORIGINS }) });
    const outcome = await browserLogin(r.io, ENDPOINTS, state(), { web: { origins: ORIGINS } });
    expect(outcome.ok).toBe(true);
    const text = [...r.out, ...r.err].join('');
    const withoutAddress = text.split('\n').filter((line) => !line.includes('/cli-auth#s=')).join('\n');
    for (const secret of [VERIFIER, SESSION_ID, String(gold('token_200_approved').public_key), 'pk_live_', 'sk_', ...ORIGINS, 'localhost', 'example.com']) {
      expect(withoutAddress).not.toContain(secret);
    }
    expect(text).not.toContain(VERIFIER);
    expect(text).not.toContain(String(gold('token_200_approved').public_key));
  });

  it('a refused start (400 invalid_origin) is reported without repeating an origin', async () => {
    const calls: string[] = [];
    const base = rig();
    const io: LoginIo = {
      ...base.io,
      fetch: (async (url: string) => {
        calls.push(url);
        return new Response(JSON.stringify({ error: 'invalid origin', code: 'invalid_origin' }), { status: 400 });
      }) as unknown as typeof fetch,
    };
    const outcome = await browserLogin(io, ENDPOINTS, state(), { web: { origins: ORIGINS } });
    expect(outcome.ok).toBe(false);
    const text = [...base.out, ...base.err].join('');
    for (const origin of ORIGINS) expect(text).not.toContain(origin);
    expect(text).toContain('The login could not be started (the server answered 400)');
  });
});
