import { insertionAt } from '../src/engine/splice';
import { cancelSession } from '../src/login/cancel';
import { challengeOf } from '../src/login/pkce';
import { run } from '../src/run';
import { APP_FILES, rig, type Rig } from './helpers/io';

const ENDPOINTS = { api: 'https://api.example.test', panel: 'https://panel.example.test' };
const SESSION_ID = 'C'.repeat(43);

interface Call {
  path: string;
  body: Record<string, unknown>;
}

type TokenAnswer = { status: number; body: unknown };

/** A server with one session. `cancel` decides what the cancel call does. */
function server(r: Rig, token: TokenAnswer, cancel: 'ok' | 'hang' | 'down' = 'ok') {
  const calls: Call[] = [];
  r.io.fetch = (async (url: string, init: { body: string; signal: AbortSignal }) => {
    const path = new URL(url).pathname;
    calls.push({ path, body: JSON.parse(init.body) });
    if (path.endsWith('/sessions')) {
      return new Response(JSON.stringify({ session_id: SESSION_ID, user_code: 'BCDF-GHJK', expires_in: 600, interval: 3 }), { status: 201 });
    }
    if (path.endsWith('/cancel')) {
      if (cancel === 'down') throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } });
      if (cancel === 'hang') return new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
      return new Response(JSON.stringify({ cancelled: true }), { status: 200 });
    }
    return new Response(JSON.stringify(token.body), { status: token.status });
  }) as unknown as typeof fetch;
  return calls;
}

const pending = { status: 200, body: { status: 'pending' } };
const planner = (r: Rig) => async () => {
  const text = r.fs.files.get('/work/app/App.tsx')!.toString();
  return { items: [{ id: 'a', file: '/work/app/App.tsx', result: { kind: 'edit' as const, splices: [insertionAt(text, text.length, '// x', 'x')] } }], manual: [] };
};

/** Presses Ctrl+C at the n-th wait (and again `again` times right after). */
function pressAt(r: Rig, n: number, again = 0): void {
  let count = 0;
  const original = r.io.sleep;
  r.io.sleep = async (ms) => {
    await original(ms);
    count += 1;
    if (count === n) for (let i = 0; i <= again; i += 1) [...r.interrupts].forEach((h) => h());
  };
}

const go = (r: Rig, argv: string[], extra: { cancelDeadlineMs?: number } = {}) =>
  run(['--allow-other-push', ...argv], r.io, { endpoints: ENDPOINTS, planner: planner(r), ...extra });
const tty = () => rig({ files: APP_FILES, tty: true, git: '' });

describe('Ctrl+C during the wait for the browser (SW2-01.33)', () => {
  it('sends cancel with the session identifier and the verifier, says nothing changed and that --undo undoes, and exits 1', async () => {
    const r = tty();
    const calls = server(r, pending);
    pressAt(r, 2);
    expect(await go(r, [])).toBe(1);
    const cancel = calls.filter((c) => c.path.endsWith('/cancel'));
    expect(cancel).toHaveLength(1);
    expect(cancel[0].path).toBe('/api/cli-auth/cancel');
    expect(Object.keys(cancel[0].body).sort()).toEqual(['session_id', 'verifier']);
    expect(cancel[0].body.session_id).toBe(SESSION_ID);
    const start = calls.find((c) => c.path.endsWith('/sessions'))!;
    expect(challengeOf(String(cancel[0].body.verifier))).toBe(start.body.challenge);
    const text = r.out.join('');
    expect(text).toContain('No file was changed.');
    expect(text).toContain('`--undo`');
    expect(r.projectWrites()).toEqual([]);
  });

  it('stops polling after the interruption', async () => {
    const r = tty();
    const calls = server(r, pending);
    pressAt(r, 3);
    await go(r, []);
    expect(calls.filter((c) => c.path.endsWith('/token')).length).toBeLessThanOrEqual(3);
  });

  it('a server that does not answer is cut at the deadline and the exit stays 1', async () => {
    const r = tty();
    const calls = server(r, pending, 'hang');
    pressAt(r, 2);
    const began = Date.now();
    expect(await go(r, [], { cancelDeadlineMs: 40 })).toBe(1);
    expect(Date.now() - began).toBeLessThan(1500);
    expect(calls.filter((c) => c.path.endsWith('/cancel'))).toHaveLength(1);
  });

  it('a server that is down does not change the code or print an error about it', async () => {
    const r = tty();
    server(r, pending, 'down');
    pressAt(r, 2);
    expect(await go(r, [])).toBe(1);
    expect(r.err.join('')).not.toMatch(/cancel/i);
  });

  it('a second Ctrl+C does not send a second cancel', async () => {
    const r = tty();
    const calls = server(r, pending);
    pressAt(r, 2, 2);
    expect(await go(r, [])).toBe(1);
    expect(calls.filter((c) => c.path.endsWith('/cancel'))).toHaveLength(1);
    expect(r.out.join('').match(/Interrupted\./g)).toHaveLength(1);
  });
});

describe('no cancel when there is nothing to cancel', () => {
  it('with --key or the variable no session exists: Ctrl+C while writing sends nothing', async () => {
    for (const [argv, env] of [[['--key', 'pk_live_abcd1234'], {}], [[], { ESPRESSO_PUBLIC_KEY: 'pk_live_abcd1234' }]] as const) {
      const r = rig({ files: APP_FILES, tty: true, git: '', env });
      const calls = server(r, pending);
      const original = r.fs.renameSync.bind(r.fs);
      r.fs.renameSync = (from, to) => {
        original(from, to);
        [...r.interrupts].forEach((h) => h());
      };
      expect(await go(r, [...argv, '--yes'])).toBe(1);
      expect(calls).toEqual([]);
      expect(r.out.join('')).toContain('Changed: App.tsx');
    }
  });

  it.each([
    ['denied', { status: 410, body: { code: 'session_denied' } }],
    ['expired', { status: 410, body: { code: 'session_expired' } }],
    ['used', { status: 410, body: { code: 'session_used' } }],
  ])('a session that ended %s is not cancelled by a later Ctrl+C', async (_name, answer) => {
    const r = tty();
    r.io.ask = async (q) => (q.includes('new link') ? 'n' : '');
    const calls = server(r, answer);
    expect(await go(r, [])).toBe(answer.body.code === 'session_denied' ? 1 : 2);
    [...r.interrupts].forEach((h) => h());
    expect(calls.filter((c) => c.path.endsWith('/cancel'))).toEqual([]);
  });

  it('a session whose key was handed over is not cancelled', async () => {
    const r = tty();
    const calls = server(r, {
      status: 200,
      body: { status: 'approved', public_key: 'pk_live_abcd1234', project: { name: 'P' }, organization: { name: 'O' }, credentials: { fcm: false, apns: false, expo: false }, billing: 'ok' },
    });
    r.answers.push('y');
    const original = r.fs.renameSync.bind(r.fs);
    r.fs.renameSync = (from, to) => {
      original(from, to);
      [...r.interrupts].forEach((h) => h());
    };
    expect(await go(r, [])).toBe(1);
    expect(calls.filter((c) => c.path.endsWith('/cancel'))).toEqual([]);
  });
});

describe('cancelSession', () => {
  it('skips when there is no session, sends once, and reports a failure without throwing', async () => {
    const r = rig({ tty: false });
    const calls = server(r, pending, 'down');
    const state = { session: null as null | { id: string; verifier: string; api: string } };
    expect(await cancelSession(r.io, state)).toBe('skipped');
    state.session = { id: SESSION_ID, verifier: 'v'.repeat(43), api: ENDPOINTS.api };
    expect(await cancelSession(r.io, state)).toBe('failed');
    expect(await cancelSession(r.io, state)).toBe('skipped');
    expect(calls).toHaveLength(1);
  });
});
