import { parseArgs } from '../src/args';
import { obtainKey } from '../src/login/key-source';
import { challengeOf } from '../src/login/pkce';
import { REPEAT_COMMAND } from '../src/login/regenerate';
import { rig, type Rig } from './helpers/io';

const ENDPOINTS = { api: 'https://api.example.test', panel: 'https://panel.example.test' };
const id = (n: number) => String.fromCharCode(64 + n).repeat(43);

interface Call {
  path: 'start' | 'token';
  body: Record<string, unknown>;
}

/** A server whose sessions are numbered A, B, C...; `script[n]` is what session n answers to a poll. */
function server(r: Rig, script: Record<number, { status: number; body: unknown; headers?: Record<string, string> }>, startAnswers: Record<number, { status: number; body: unknown; headers?: Record<string, string> }> = {}) {
  const calls: Call[] = [];
  let started = 0;
  let seed = 0;
  r.io.randomBytes = (n) => Buffer.alloc(n, (seed += 1));
  r.io.fetch = (async (url: string, init: { body: string }) => {
    const body = JSON.parse(init.body) as Record<string, unknown>;
    if (url.endsWith('/sessions')) {
      started += 1;
      calls.push({ path: 'start', body });
      const custom = startAnswers[started];
      if (custom) return new Response(JSON.stringify(custom.body), { status: custom.status, headers: custom.headers });
      return new Response(JSON.stringify({ session_id: id(started), user_code: `CODE-${started}XXX`.slice(0, 9), expires_in: 600, interval: 3 }), { status: 201 });
    }
    calls.push({ path: 'token', body });
    const n = String(body.session_id).charCodeAt(0) - 64;
    const answer = script[n];
    return new Response(JSON.stringify(answer.body), { status: answer.status });
  }) as unknown as typeof fetch;
  return calls;
}

const expired = { status: 410, body: { code: 'session_expired' } };
const approved = { status: 200, body: { status: 'approved', public_key: 'pk_live_second1234', project: { name: 'P' }, organization: { name: 'O' }, credentials: { fcm: true, apns: false, expo: false }, billing: 'ok' } };

describe('a link that expired (SW2-01.9, .31)', () => {
  it.each(['', 'y', 'Y', 'yes'])('on a terminal, asks "Generate a new link? (Y/n)" and "%s" starts a new session with a new verifier, identifier and code', async (answer) => {
    const r = rig({ tty: true });
    r.answers.push(answer);
    const calls = server(r, { 1: expired, 2: approved });
    const out = await obtainKey(r.io, parseArgs([]), ENDPOINTS);
    expect(out).toMatchObject({ ok: true, result: { key: 'pk_live_second1234', source: 'browser' } });
    expect(r.asked).toEqual(['Generate a new link? (Y/n) ']);
    const starts = calls.filter((c) => c.path === 'start');
    expect(starts).toHaveLength(2);
    expect(starts[1].body.challenge).not.toBe(starts[0].body.challenge);
    const polls = calls.filter((c) => c.path === 'token');
    const first = polls.filter((c) => c.body.session_id === id(1));
    const second = polls.filter((c) => c.body.session_id === id(2));
    expect(first).toHaveLength(1);
    expect(second).toHaveLength(1);
    expect(second[0].body.verifier).not.toBe(first[0].body.verifier);
    expect(challengeOf(String(second[0].body.verifier))).toBe(starts[1].body.challenge);
    expect(challengeOf(String(first[0].body.verifier))).toBe(starts[0].body.challenge);
    expect(r.out.join('')).toContain(`#s=${id(2)}`);
    expect(r.out.join('')).toContain('CODE-2XXX');
  });

  it('"n" ends with exit code 2 and no second session', async () => {
    const r = rig({ tty: true });
    r.answers.push('n');
    const calls = server(r, { 1: expired });
    expect(await obtainKey(r.io, parseArgs([]), ENDPOINTS)).toEqual({ ok: false, code: 2 });
    expect(calls.filter((c) => c.path === 'start')).toHaveLength(1);
  });

  it('with --yes it does not ask: exit 2 saying the command to repeat', async () => {
    const r = rig({ tty: true });
    const calls = server(r, { 1: expired });
    expect(await obtainKey(r.io, parseArgs(['--yes']), ENDPOINTS)).toEqual({ ok: false, code: 2 });
    expect(r.asked).toEqual([]);
    expect(r.err.join('')).toContain(`Run \`${REPEAT_COMMAND}\` again`);
    expect(calls.filter((c) => c.path === 'start')).toHaveLength(1);
  });

  it('a 429 at the start of the new session shows its Retry-After and exits 2 without looping', async () => {
    const r = rig({ tty: true });
    r.answers.push('', '', '');
    const calls = server(r, { 1: expired }, { 2: { status: 429, body: { code: 'rate_limited' }, headers: { 'Retry-After': '20' } } });
    expect(await obtainKey(r.io, parseArgs([]), ENDPOINTS)).toEqual({ ok: false, code: 2 });
    expect(r.err.join('')).toContain('Try again in 20 s');
    expect(calls.filter((c) => c.path === 'start')).toHaveLength(2);
    expect(r.asked).toHaveLength(1);
  });

  it('the old session is not kept open after it expired (nothing to cancel)', async () => {
    const r = rig({ tty: true });
    r.answers.push('n');
    server(r, { 1: expired });
    const state = { session: null as unknown };
    await obtainKey(r.io, parseArgs([]), ENDPOINTS, state as never);
    expect(state.session).toBeNull();
  });
});
