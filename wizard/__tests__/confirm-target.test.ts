import { insertionAt } from '../src/engine/splice';
import type { KeyResult } from '../src/login';
import { cleanName, confirmTarget } from '../src/login/confirm-target';
import { run, type RunDeps } from '../src/run';
import { APP_FILES, rig, type Rig } from './helpers/io';

const ENDPOINTS = { api: 'https://api.example.test', panel: 'https://panel.example.test' };

const browserKey = (patch: Partial<KeyResult> = {}): KeyResult => ({ key: 'pk_live_abcd1234', source: 'browser', organization: 'Example Org', project: 'Example App', billing: 'ok', ...patch });

function setup(result: KeyResult, argv: string[], opts: { tty?: boolean; env?: Record<string, string> } = {}) {
  const r = rig({ files: APP_FILES, tty: opts.tty ?? true, git: '', env: opts.env });
  const deps: RunDeps = {
    endpoints: ENDPOINTS,
    login: async () => ({ ok: true, result }),
    planner: async () => {
      const text = r.fs.files.get('/work/app/App.tsx')!.toString();
      return { items: [{ id: 'a', file: '/work/app/App.tsx', result: { kind: 'edit', splices: [insertionAt(text, text.length, '// x', 'x')] } }], manual: [] };
    },
  };
  return { r, deps, run: () => run(['--allow-other-push', ...argv], r.io, deps) };
}
const wroteApp = (r: Rig) => r.fs.files.get('/work/app/App.tsx')!.toString().includes('// x');

describe('confirm the organization and project before writing (SW2-01.29, .32)', () => {
  it('on a terminal prints "Organization · Project" and asks, Yes by default, before the plan is built', async () => {
    const { r, run: go } = setup(browserKey(), []);
    r.answers.push('y');
    r.confirms.push('yes');
    expect(await go()).toBe(0);
    expect(r.out.join('')).toContain('This will connect: Example Org · Example App');
    expect(r.asked[0]).toBe('Write the configuration for this project?');
    expect(r.out.join('').indexOf('This will connect')).toBeLessThan(r.out.join('').indexOf('Change App.tsx'));
    expect(wroteApp(r)).toBe(true);
  });

  it('a no exits 1 and writes nothing in the project', async () => {
    const { r, run: go } = setup(browserKey(), []);
    r.confirms.push('no');
    expect(await go()).toBe(1);
    expect(r.projectWrites()).toEqual([]);
    expect(r.err.join('')).toContain('Cancelled. Nothing was changed.');
  });

  it('--yes and CI print the names and ask nothing', async () => {
    for (const [argv, env] of [[['--yes'], {}], [[], { CI: 'true' }]] as const) {
      const { r, run: go } = setup(browserKey(), [...argv, '--allow-dirty'], { env });
      expect(await go()).toBe(0);
      expect(r.out.join('')).toContain('Example Org · Example App');
      expect(r.asked.filter((q) => q.startsWith('Write the configuration'))).toEqual([]);
      expect(wroteApp(r)).toBe(true);
    }
  });

  it('a key from --key or the variable names no organization and asks nothing about it', async () => {
    for (const source of ['flag', 'env'] as const) {
      const { r, run: go } = setup({ key: 'pk_live_abcd1234', source }, ['--yes', '--allow-dirty']);
      expect(await go()).toBe(0);
      expect(r.out.join('')).not.toContain('This will connect');
      expect(r.asked).toEqual([]);
    }
  });
});

describe('billing past_due (SW2-01.29)', () => {
  it('prints the warning and the billing link before the question, goes on, and repeats the warning at the closing', async () => {
    const { r, run: go } = setup(browserKey({ billing: 'past_due' }), []);
    r.answers.push('y');
    r.confirms.push('yes');
    expect(await go()).toBe(0);
    const text = r.out.join('');
    const link = `${ENDPOINTS.panel}/organization/billing`;
    expect(text.indexOf(link)).toBeGreaterThan(-1);
    expect(text.indexOf(link)).toBeLessThan(text.indexOf('Change App.tsx'));
    expect(text.split(link)).toHaveLength(3); // before the question and again at the closing
    expect(text.lastIndexOf(link)).toBeGreaterThan(text.indexOf('Done.'));
    expect(wroteApp(r)).toBe(true);
  });

  it('billing ok prints no warning', async () => {
    const { r, run: go } = setup(browserKey({ billing: 'ok' }), ['--yes', '--allow-dirty']);
    await go();
    expect(r.out.join('')).not.toContain('Billing:');
  });
});

describe('names from the server are cleaned before they are printed', () => {
  it.each([
    ['\u001b[31mRed\u001b[0m Org', 'Red Org'],
    ['Evil\u001b]0;pwned\u0007 Org', 'Evil Org'],
    ['Line\nBreak\rOrg', 'Line Break Org'],
    ['Bell\u0007Org', 'Bell Org'],
    ['A‮B', 'A B'],
    ['   ', '(unnamed)'],
    [undefined, '(unnamed)'],
    ['x'.repeat(200), `${'x'.repeat(79)}…`],
  ])('%j becomes %j', (input, expected) => {
    expect(cleanName(input)).toBe(expected);
  });

  it('what reaches the terminal has no escape character', async () => {
    const out: string[] = [];
    await confirmTarget({ out: (t) => void out.push(t), err: () => undefined, confirm: async () => 'yes' }, { yes: false }, ENDPOINTS, browserKey({ organization: '\u001b[2JOrg\u001b[0m', project: 'P\u001b]8;;http://evil\u0007x' }), true);
    expect(out.join('')).not.toContain('\u001b');
    expect(out.join('')).toContain('Org · Px');
  });
});
