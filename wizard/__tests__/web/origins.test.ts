// feature: platform.installer
// SWW-04.2, .3, .9: the sites offered to the dashboard, normalized as the server does.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from '../../src/args';
import { devOrigin, dryRunLine, normalizeOrigin, originsLeft, originsStep, suggestOrigins, type OriginIo } from '../../src/web/origins';

// The answers of NormalizeWebOrigin of the server for each input (`<invalid>` when it refuses), taken by running that function.
const SERVER = JSON.parse(readFileSync(path.join(__dirname, 'origin-cases.json'), 'utf8')) as Record<string, string>;

describe('normalizeOrigin against the server (SWW-04.2)', () => {
  it.each(Object.entries(SERVER))('%j', (input, expected) => {
    const result = normalizeOrigin(input);
    if (expected === '<invalid>') expect(result.ok).toBe(false);
    else expect(result).toEqual({ ok: true, origin: expected });
  });

  it('an origin with a path is refused saying the origin has no path (SWW-04.3)', () => {
    const result = normalizeOrigin('https://example.com/app');
    expect(result).toEqual({ ok: false, why: 'it has a path (/app); an origin is the scheme, the host and the port only, such as https://www.example.com' });
  });

  it.each([
    ['https://*.example.com', 'wildcard'],
    ['http://example.com', 'http is only allowed for localhost'],
    ['https://user:pw@example.com', 'user name'],
    ['https://example.com?x=1', 'query'],
    ['https://example.com#top', 'fragment'],
    ['example.com', 'must start with https://'],
    ['', 'empty'],
  ])('%j says why: %s', (input, part) => {
    const result = normalizeOrigin(input);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.why).toContain(part);
  });

  it('the reason never repeats the credentials of the typed value', () => {
    const result = normalizeOrigin('https://user:secret-pw@example.com');
    expect(JSON.stringify(result)).not.toContain('secret-pw');
  });
});

function terminal(opts: { tty?: boolean; answers?: string[]; env?: Record<string, string> } = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const questions: string[] = [];
  const answers = [...(opts.answers ?? [])];
  const io: OriginIo = { out: (t) => void out.push(t), err: (t) => void err.push(t), ask: async (q) => (questions.push(q), answers.shift() ?? ''), isTTY: opts.tty ?? false, env: opts.env ?? {} };
  return { io, out, err, questions };
}
const opts = (argv: string[] = []) => parseArgs(argv);
const web = { devPort: 5173 };

describe('suggestOrigins (SWW-04.2, .3)', () => {
  it('the development origin comes from the detected port', async () => {
    const t = terminal();
    expect(devOrigin({ devPort: 4200 })).toBe('http://localhost:4200');
    expect(await suggestOrigins(t.io, opts(), web)).toEqual({ ok: true, origins: ['http://localhost:5173'] });
  });

  it('adds each --origin normalized and without repeats, after the development origin', async () => {
    const t = terminal();
    const result = await suggestOrigins(t.io, opts(['--origin', 'HTTPS://WWW.Example.com/', '--origin', 'https://www.example.com', '--origin', 'http://localhost:5173']), web);
    expect(result).toEqual({ ok: true, origins: ['http://localhost:5173', 'https://www.example.com'] });
    expect(t.questions).toEqual([]);
  });

  it('with a terminal and no --origin it asks for the site in production once, and an empty answer is allowed', async () => {
    const typed = terminal({ tty: true, answers: ['https://www.example.com'] });
    expect(await suggestOrigins(typed.io, opts(), web)).toEqual({ ok: true, origins: ['http://localhost:5173', 'https://www.example.com'] });
    expect(typed.questions).toHaveLength(1);
    expect(typed.questions[0]).toContain('Address of your site (https://...)');
    const blank = terminal({ tty: true, answers: [''] });
    expect(await suggestOrigins(blank.io, opts(), web)).toEqual({ ok: true, origins: ['http://localhost:5173'] });
  });

  it('does not ask when --origin was given, with --yes, or without a terminal or in CI', async () => {
    const given = terminal({ tty: true });
    await suggestOrigins(given.io, opts(['--origin', 'https://a.example.com']), web);
    const yes = terminal({ tty: true });
    await suggestOrigins(yes.io, opts(['--yes']), web);
    const ci = terminal({ tty: true, env: { CI: 'true' } });
    await suggestOrigins(ci.io, opts(), web);
    const none = terminal();
    await suggestOrigins(none.io, opts(), web);
    expect([given.questions, yes.questions, ci.questions, none.questions]).toEqual([[], [], [], []]);
  });

  it('an invalid --origin without a terminal exits 1 saying which and why, and sends nothing', async () => {
    const t = terminal();
    expect(await suggestOrigins(t.io, opts(['--origin', 'https://example.com/app']), web)).toEqual({ ok: false, code: 1 });
    expect(t.err.join('')).toContain('"https://example.com/app" cannot be used as a site: it has a path (/app)');
  });

  it('an invalid --origin at a terminal says why and asks again; an invalid answer is said and asked again', async () => {
    const t = terminal({ tty: true, answers: ['http://example.com', 'https://good.example.com'] });
    const result = await suggestOrigins(t.io, opts(['--origin', 'example.com']), web);
    expect(result).toEqual({ ok: true, origins: ['http://localhost:5173', 'https://good.example.com'] });
    expect(t.err.join('')).toContain('"example.com" cannot be used as a site: it must start with https://');
    expect(t.err.join('')).toContain('"http://example.com" cannot be used as a site: http is only allowed for localhost');
    expect(t.questions).toHaveLength(2);
  });

  it('more than ten origins is refused with 1', async () => {
    const t = terminal();
    const many = Array.from({ length: 10 }, (_, i) => ['--origin', `https://s${i}.example.com`]).flat();
    expect(await suggestOrigins(t.io, opts(many), web)).toEqual({ ok: false, code: 1 });
    expect(t.err.join('')).toContain('At most 10 sites');
  });
});

describe('the dry run and the origins left to the person (SWW-04.6, .7, .9)', () => {
  it('the dry-run line lists the origins', () => {
    expect(dryRunLine(['http://localhost:5173', 'https://www.example.com'])).toBe('These origins would be offered to the dashboard: http://localhost:5173, https://www.example.com');
  });

  it('every offered origin is left when nothing was recorded (--key, the variable, --skip-connect, an old server), and the step says where to add them', () => {
    const offered = ['http://localhost:5173', 'https://www.example.com'];
    expect(originsLeft(offered, undefined)).toEqual(offered);
    expect(originsStep(offered, undefined)).toEqual({
      id: 'web-origins',
      label: 'Allowed web origins',
      line: 'http://localhost:5173, https://www.example.com. Add them under Allowed web origins in the Web Push tab of your project.',
    });
  });

  it('only what the page did not record is left; nothing left means no step', () => {
    const offered = ['http://localhost:5173', 'https://www.example.com'];
    expect(originsLeft(offered, ['http://localhost:5173'])).toEqual(['https://www.example.com']);
    expect(originsStep(offered, ['http://localhost:5173'])?.line).toBe('https://www.example.com. Add them under Allowed web origins in the Web Push tab of your project.');
    expect(originsStep(offered, offered)).toBeNull();
  });

  it('an empty answer from the page leaves them all', () => {
    expect(originsLeft(['https://a.example.com'], [])).toEqual(['https://a.example.com']);
  });
});
