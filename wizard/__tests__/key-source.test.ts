import { HELP_TEXT, parseArgs } from '../src/args';
import { PLACEHOLDER_KEY } from '../src/login';
import { KEY_ENV, obtainKey } from '../src/login/key-source';
import { rig, type Rig } from './helpers/io';

const ENDPOINTS = { api: 'https://api.example.test', panel: 'https://panel.example.test' };
const ENV_KEY = 'pk_live_fromenv1234';
const FLAG_KEY = 'pk_live_fromflag1234';
const SESSION_ID = 'S'.repeat(43);

/** A rig whose server answers a login that is approved at once, so the browser case ends. */
function withServer(r: Rig): Rig {
  r.io.fetch = (async (url: string) => {
    r.trace.push('fetch');
    const body = url.endsWith('/sessions')
      ? { session_id: SESSION_ID, user_code: 'BCDF-GHJK', expires_in: 600, interval: 3 }
      : { status: 'approved', public_key: 'pk_live_frombrowser1234', project: { name: 'P' }, organization: { name: 'O' }, credentials: { fcm: false, apns: false, expo: false }, billing: 'ok' };
    return new Response(JSON.stringify(body), { status: url.endsWith('/sessions') ? 201 : 200 });
  }) as unknown as typeof fetch;
  return r;
}

const go = (r: Rig, argv: string[]) => obtainKey(r.io, parseArgs(argv), ENDPOINTS);

describe('order of the sources (SW2-01.16, .17, .23, .28)', () => {
  type Row = { name: string; env: Record<string, string>; tty: boolean; argv: string[]; answer?: string; source: string | null; key?: string; code?: 1 };
  const rows: Row[] = [
    { name: 'dry run first, even with the variable and --key', env: { [KEY_ENV]: ENV_KEY }, tty: true, argv: ['--dry-run', '--key', FLAG_KEY], source: 'dry-run', key: PLACEHOLDER_KEY },
    { name: 'the variable wins over --key', env: { [KEY_ENV]: ENV_KEY }, tty: true, argv: ['--key', FLAG_KEY], source: 'env', key: ENV_KEY },
    { name: 'the variable alone', env: { [KEY_ENV]: ENV_KEY }, tty: false, argv: [], source: 'env', key: ENV_KEY },
    { name: '--key alone', env: {}, tty: false, argv: ['--key', FLAG_KEY], source: 'flag', key: FLAG_KEY },
    { name: '--skip-connect with the variable', env: { [KEY_ENV]: ENV_KEY }, tty: true, argv: ['--skip-connect'], source: 'env', key: ENV_KEY },
    { name: '--skip-connect with --key', env: {}, tty: true, argv: ['--skip-connect', '--key', FLAG_KEY], source: 'flag', key: FLAG_KEY },
    { name: '--skip-connect on a terminal pastes', env: {}, tty: true, argv: ['--skip-connect'], answer: 'pk_test_pasted1234', source: 'prompt', key: 'pk_test_pasted1234' },
    { name: '--skip-connect without a terminal', env: {}, tty: false, argv: ['--skip-connect'], source: null, code: 1 },
    { name: 'an empty variable is not set', env: { [KEY_ENV]: '  ' }, tty: false, argv: ['--key', FLAG_KEY], source: 'flag', key: FLAG_KEY },
    { name: 'no key, no terminal', env: {}, tty: false, argv: [], source: null, code: 1 },
    { name: 'no key, a terminal but CI', env: { CI: 'true' }, tty: true, argv: [], source: null, code: 1 },
  ];

  it.each(rows)('$name', async (row) => {
    const r = withServer(rig({ tty: row.tty, env: row.env }));
    if (row.answer) r.answers.push(row.answer);
    const out = await go(r, row.argv);
    if (row.source === null) {
      expect(out).toEqual({ ok: false, code: row.code });
      expect(r.err.join('')).toContain(KEY_ENV);
      expect(r.err.join('')).toContain('`--key <pk>`');
    } else {
      expect(out).toMatchObject({ ok: true, result: { source: row.source, key: row.key } });
    }
    // none of the first four sources, and no refusal, reaches the server or opens a browser
    expect(r.trace.filter((t) => t === 'fetch' || t === 'browser')).toEqual([]);
  });

  it('with no terminal or CI nothing is asked and no browser opens', async () => {
    for (const [tty, env] of [[false, {}], [true, { CI: '1' }]] as const) {
      const r = withServer(rig({ tty, env }));
      expect(await go(r, [])).toEqual({ ok: false, code: 1 });
      expect(r.trace).toEqual([]);
    }
  });

  it('says the variable was used when both are set', async () => {
    const r = rig({ env: { [KEY_ENV]: ENV_KEY } });
    await go(r, ['--key', FLAG_KEY]);
    expect(r.out.join('')).toContain(`Both ${KEY_ENV} and \`--key\` are set; using ${KEY_ENV}.`);
  });
});

describe('a secret key or a bad shape (SW2-01.28)', () => {
  it.each([
    ['the variable', { [KEY_ENV]: 'sk_live_SECRETINENV123' }, [] as string[], 'ESPRESSO_PUBLIC_KEY: ', 'SECRETINENV123'],
    ['--key', {}, ['--key', 'sk_live_SECRETINFLAG123'], '`--key`: ', 'SECRETINFLAG123'],
    ['the variable with a bad shape', { [KEY_ENV]: 'hello-world' }, [], 'ESPRESSO_PUBLIC_KEY: ', 'hello-world'],
    ['--key even when the variable is valid', { [KEY_ENV]: ENV_KEY }, ['--key', 'sk_live_SECRETINFLAG123'], '`--key`: ', 'SECRETINFLAG123'],
  ])('refuses it in %s with exit 1, names the origin and never repeats the key', async (_name, env, argv, origin, secret) => {
    const r = withServer(rig({ tty: true, env }));
    expect(await go(r, argv)).toEqual({ ok: false, code: 1 });
    expect(r.err.join('')).toContain(origin);
    expect(r.out.join('') + r.err.join('')).not.toContain(secret);
    expect(r.trace.filter((t) => t === 'fetch' || t === 'browser')).toEqual([]);
  });
});

describe('a remote machine with a person (SW2-01.28)', () => {
  it('over SSH the browser is not opened: the address and the code are printed and the wait goes on', async () => {
    const r = withServer(rig({ tty: true, env: { SSH_CONNECTION: '1.2.3.4 22 5.6.7.8 22' } }));
    const out = await go(r, []);
    expect(out).toMatchObject({ ok: true, result: { source: 'browser', key: 'pk_live_frombrowser1234' } });
    expect(r.trace).not.toContain('browser');
    expect(r.out.join('')).toContain(`${ENDPOINTS.panel}/cli-auth#s=${SESSION_ID}`);
    expect(r.out.join('')).toContain('BCDF-GHJK');
  });

  it('on a terminal of this machine the browser opens', async () => {
    const r = withServer(rig({ tty: true }));
    await go(r, []);
    expect(r.trace).toContain('browser');
  });
});

describe('--help', () => {
  it('lists the variable', () => {
    expect(HELP_TEXT('0.2.0')).toContain('ESPRESSO_PUBLIC_KEY');
  });
});
