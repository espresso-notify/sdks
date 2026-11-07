import { browserLogin, POLL_BUDGET_MS, type LoginIo, type LoginState } from '../src/login';
import { describeFailure } from '../src/login/network';
import { insertionAt } from '../src/engine/splice';
import { run } from '../src/run';
import { APP_FILES, rig, type Rig } from './helpers/io';

const ENDPOINTS = { api: 'https://api.example.test', panel: 'https://panel.example.test' };
const SESSION_ID = 'N'.repeat(43);
const PHRASE = 'A SENTENCE THE SERVER WROTE';

type Step = { status: number; body?: unknown; headers?: Record<string, string> } | { fail: string };

/** A server that answers `start` and then the steps of `token` in order (the last one repeats). */
function server(r: Rig, token: Step[], start: Step[] = [{ status: 201, body: { session_id: SESSION_ID, user_code: 'BCDF-GHJK', expires_in: 600, interval: 3 } }]) {
  const queues = { start: [...start], token: [...token] };
  const used = { start: 0, token: 0 };
  r.io.fetch = (async (url: string) => {
    const which = url.endsWith('/sessions') ? 'start' : 'token';
    r.trace.push('fetch');
    used[which] += 1;
    const queue = queues[which];
    const step = queue.length > 1 ? queue.shift()! : queue[0];
    if ('fail' in step) throw Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error('x'), { code: step.fail }) });
    return new Response(JSON.stringify(step.body ?? {}), { status: step.status, headers: step.headers });
  }) as unknown as typeof fetch;
  return used;
}

const login = (r: Rig) => {
  const state: LoginState = { session: null };
  return browserLogin(r.io as LoginIo, ENDPOINTS, state);
};
const approved: Step = { status: 200, body: { status: 'approved', public_key: 'pk_live_abcd1234', project: { name: 'P' }, organization: { name: 'O' }, credentials: { fcm: false, apns: false, expo: false }, billing: 'ok' } };

describe('the message of each failure (SW2-01.34)', () => {
  it.each([
    ['ENOTFOUND', 'could not be found (DNS)'],
    ['UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'certificate'],
    ['ECONNREFUSED', 'refused or dropped'],
  ])('a transport failure %s says "%s" and the login goes on', async (code, text) => {
    const r = rig({ tty: false });
    server(r, [{ fail: code }, approved]);
    expect((await login(r)).ok).toBe(true);
    expect(r.err.join('')).toContain(text);
    expect(r.err.join('')).toContain('The login is still pending');
  });

  it('a 5xx says the service had a problem with the status; a timeout says it did not answer in time', async () => {
    const r = rig({ tty: false });
    server(r, [{ status: 502 }, approved]);
    await login(r);
    expect(r.err.join('')).toContain('The login service had a problem (502)');
    expect(describeFailure('timeout')).toContain('did not answer in time');
  });

  it('every failure message is different', () => {
    const texts = (['dns', 'tls', 'refused', 'timeout', 'other'] as const).map(describeFailure);
    expect(new Set(texts).size).toBe(5);
  });
});

describe('back-off and Retry-After on the fake clock (SW2-01.10, .34)', () => {
  it('grows 6, 12, 24 and stops at 30 s while the failures last', async () => {
    const r = rig({ tty: false });
    server(r, [{ fail: 'ECONNREFUSED' }, { fail: 'ECONNREFUSED' }, { fail: 'ECONNREFUSED' }, { fail: 'ECONNREFUSED' }, { fail: 'ECONNREFUSED' }, { fail: 'ECONNREFUSED' }, approved]);
    await login(r);
    expect(r.sleeps.slice(0, 7)).toEqual([3000, 6000, 12000, 24000, 30000, 30000, 30000]);
    expect(Math.max(...r.sleeps)).toBe(30_000);
  });

  it('honors a Retry-After of 429 and of 503 even above 30 s', async () => {
    const r = rig({ tty: false });
    server(r, [{ status: 429, body: { code: 'rate_limited' }, headers: { 'Retry-After': '45' } }, { status: 503, body: { code: 'busy' }, headers: { 'Retry-After': '60' } }, approved]);
    await login(r);
    expect(r.sleeps).toEqual([3000, 45_000, 60_000]);
  });

  it('gives up after 10 minutes of failures with exit code 2', async () => {
    const r = rig({ tty: false });
    server(r, [{ fail: 'ENOTFOUND' }]);
    const outcome = await login(r);
    expect(outcome).toMatchObject({ ok: false, code: 2 });
    expect(r.clock.now - 1_000_000).toBeGreaterThanOrEqual(POLL_BUDGET_MS);
    expect(r.clock.now - 1_000_000).toBeLessThan(POLL_BUDGET_MS + 60_000);
  });
});

describe('no connection at the start (SW2-01.34, SW2-09.3)', () => {
  it('tries three times, says there is no connection, cites --key and ESPRESSO_PUBLIC_KEY, exits 2 and opens no browser', async () => {
    const r = rig({ tty: false });
    const used = server(r, [{ status: 200 }], [{ fail: 'ENOTFOUND' }]);
    const outcome = await login(r);
    expect(outcome).toMatchObject({ ok: false, code: 2 });
    expect(used.start).toBe(3);
    expect(used.token).toBe(0);
    expect(r.sleeps).toEqual([3000, 6000]);
    const text = r.err.join('');
    expect(text).toContain('There is no connection to the Espresso Notify API');
    expect(text).toContain('`--key <pk>`');
    expect(text).toContain('ESPRESSO_PUBLIC_KEY');
    expect(r.trace).not.toContain('browser');
  });

  it('on a terminal it offers to paste the key and goes on with it', async () => {
    const r = rig({ tty: true });
    server(r, [{ status: 200 }], [{ fail: 'ECONNREFUSED' }]);
    r.answers.push('pk_test_pasted1234');
    expect(await login(r)).toMatchObject({ ok: true, result: { key: 'pk_test_pasted1234', source: 'prompt' } });
  });

  it('a secret key pasted there is refused without repeating it', async () => {
    const r = rig({ tty: true });
    server(r, [{ status: 200 }], [{ fail: 'ECONNREFUSED' }]);
    r.answers.push('sk_live_PASTEDSECRET99');
    expect(await login(r)).toMatchObject({ ok: false, code: 2 });
    expect(r.err.join('')).not.toContain('PASTEDSECRET99');
  });

  it('the start is retried when the service answers 5xx and succeeds the second time', async () => {
    const r = rig({ tty: false });
    server(r, [approved], [{ status: 503, body: {} }, { status: 201, body: { session_id: SESSION_ID, user_code: 'BCDF-GHJK', interval: 3 } }]);
    expect((await login(r)).ok).toBe(true);
  });
});

describe('nothing is written in the project before the key arrives (SW2-09.3)', () => {
  it.each([
    ['no network', [{ fail: 'ENOTFOUND' }] as Step[], [{ fail: 'ENOTFOUND' }] as Step[]],
    ['a service that never answers well', [{ status: 502 }] as Step[], undefined],
    ['a login that is never approved', [{ status: 200, body: { status: 'pending' } }] as Step[], undefined],
  ])('%s: exit 2 and the spy of the file system sees no write in the project', async (_name, token, start) => {
    const r = rig({ files: APP_FILES, tty: true, git: '' });
    server(r, token, start);
    const planner = async () => {
      const text = r.fs.files.get('/work/app/App.tsx')!.toString();
      return { items: [{ id: 'a', file: '/work/app/App.tsx', result: { kind: 'edit' as const, splices: [insertionAt(text, text.length, '// x', 'x')] } }], manual: [] };
    };
    // Enter at the offer to paste a key; no at the offer of a new link when the ten minutes end
    r.io.ask = async (question) => (question.includes('new link') ? 'n' : '');
    const code = await run(['--allow-other-push'], r.io, { endpoints: ENDPOINTS, planner });
    expect(code).toBe(2);
    expect(r.projectWrites()).toEqual([]);
    expect(r.fs.files.get('/work/app/App.tsx')!.toString()).toBe('export default function App() {}\n');
  });
});

describe('the phrase of the server is never printed (SW2-01.24)', () => {
  it('in 4xx, 5xx and unknown codes, whatever the text', async () => {
    for (const step of [{ status: 410, body: { code: 'session_expired', error: PHRASE } }, { status: 403, body: { code: 'invalid_verifier', error: PHRASE } }, { status: 418, body: { code: 'teapot', error: PHRASE } }] as Step[]) {
      const r = rig({ tty: false });
      server(r, [step]);
      await login(r);
      expect(r.out.join('') + r.err.join('')).not.toContain(PHRASE);
    }
    const down = rig({ tty: false });
    server(down, [{ status: 200 }], [{ status: 500, body: { error: PHRASE, code: 'internal' } }]);
    await login(down);
    expect(down.out.join('') + down.err.join('')).not.toContain(PHRASE);
  });

  it('decides by code: the same code with two phrases ends the same way', async () => {
    const ends: unknown[] = [];
    for (const phrase of ['one', 'two']) {
      const r = rig({ tty: false });
      server(r, [{ status: 410, body: { code: 'session_denied', error: phrase } }]);
      ends.push(await login(r));
    }
    expect(ends[0]).toEqual(ends[1]);
  });
});

