// feature: platform.installer
// SWW-05.5, .6, .9 and SWW-04.6, .7, .8: the closing of the web flow, and the sentence the Expo closing gets for the web build.
import path from 'node:path';
import type { Step } from '../../src/args';
import { closing, webChecks, type Facts } from '../../src/credentials/closing';
import { expoHasWeb, inspectExpo } from '../../src/expo/closing-facts';
import type { KeyResult } from '../../src/login';
import { run, type RunDeps } from '../../src/run';
import { inspectWeb } from '../../src/web/closing-facts';
import { rig } from '../helpers/io';
import { memfs } from '../helpers/memfs';
import { FAKE_WORKER, webApp, type WebTemplate } from '../helpers/web';

const ROOT = '/work/app';
const KEY = 'pk_live_abcdefghijkl';
const done: Step = { id: 'a', label: 'src/main.tsx', status: 'done' };
const manual: Step = { id: 'b', label: 'src/main.tsx', status: 'manual', line: 'add the import by hand' };
const web = (over: Partial<NonNullable<Facts['web']>> = {}): Facts => ({ android: null, ios: null, eas: null, web: { button: '<button onClick={() => enableNotifications()}>Enable notifications</button>', devPort: 5173, rewrites: false, ...over } });
const text = (lines: string[]): string => lines.join('\n');
const facts = (template: WebTemplate, extra: Record<string, string> = {}): Facts => inspectWeb({ fs: memfs(webApp(template, ROOT, extra)), path: path.posix }, ROOT);

describe('the items "check" of the closing (SWW-05.6)', () => {
  it('HTTPS, iPhone and iPad and how to check are always there; none changes the exit code', () => {
    const r = closing({ kind: 'web', steps: [done], facts: web(), webPush: true });
    expect(r.code).toBe(0);
    expect(r.lines[0]).toBe('Done.');
    const out = text(r.lines);
    expect(out).toContain('over HTTPS, or from http://localhost over plain http');
    expect(out).toContain('An address of the local network over http is not a secure context');
    expect(out).toContain('iPhone and iPad');
    expect(out).toContain('Home Screen');
    expect(out).toContain('manifest');
    expect(out).toContain('enableNotifications() from a click');
    expect(out).toContain('<button onClick={() => enableNotifications()}>');
    expect(out).toContain('subscription under the Web Push tab');
  });

  it('the keys item is there when web_push is false or unknown, and not when it is true', () => {
    expect(text(closing({ kind: 'web', steps: [done], facts: web(), webPush: false }).lines)).toContain('the project has none yet');
    expect(text(closing({ kind: 'web', steps: [done], facts: web() }).lines)).toContain('This run did not ask the dashboard');
    expect(text(closing({ kind: 'web', steps: [done], facts: web(), webPush: true }).lines)).not.toMatch(/Web Push keys/);
  });

  it('the rewrite item is there for a single-page host and not for a framework that serves its own routes', () => {
    expect(text(webChecks({ facts: web({ rewrites: true }), webPush: true }))).toContain('/push/espressonotify/');
    expect(text(webChecks({ facts: web({ rewrites: false }), webPush: true }))).not.toContain('/push/espressonotify/');
    expect(text(webChecks({ facts: facts('vite-react-ts'), webPush: true }))).toContain('/push/espressonotify/');
    expect(text(webChecks({ facts: facts('next-app'), webPush: true }))).not.toContain('/push/espressonotify/');
    expect(text(webChecks({ facts: facts('next-app', { 'vercel.json': '{ "rewrites": [] }' }), webPush: true }))).toContain('/push/espressonotify/');
    expect(text(webChecks({ facts: facts('angular'), webPush: true }))).toContain('/push/espressonotify/');
  });

  it('another port is another site', () => {
    expect(text(webChecks({ facts: facts('vite-react-ts'), webPush: true }))).toContain('http://localhost:5173. Another port is another site');
    expect(text(webChecks({ facts: facts('next-app'), webPush: true }))).toContain('http://localhost:3000. Another port is another site');
  });

  it('a manual step ends with "N manual step(s) left" and never with Done or "all set"', () => {
    for (const webPush of [true, false, undefined]) {
      const r = closing({ kind: 'web', steps: [done, manual], facts: web(), webPush });
      expect(r.code).toBe(2);
      const out = text(r.lines);
      expect(out).toContain('1 manual step(s) left');
      expect(out).not.toMatch(/Done\.|all set|tudo pronto/i);
    }
  });

  it('the exit code is the same with and without the items', () => {
    const with_ = closing({ kind: 'web', steps: [done], facts: web({ rewrites: true }), webPush: false });
    const without = closing({ kind: 'web', steps: [done], facts: { android: null, ios: null, eas: null }, webPush: true });
    expect(with_.code).toBe(without.code);
    expect(closing({ kind: 'web', steps: [], facts: web() }).lines[0]).toBe('Nothing to change.');
  });

  it('the text names no server variable, repository path or internal route', () => {
    const out = text(closing({ kind: 'web', steps: [done], facts: web({ rewrites: true }), webPush: false }).lines);
    expect(out).not.toMatch(/\/api\/|backend|frontend|scripts\/|\.specs|docs-site|docker|compose|\/opt|\/etc|start\.sh|update\.sh|DATABASE|SECRET_KEY|JWT/i);
  });
});

describe('the step of the sites in the closing (SWW-04.6, .7, .8)', () => {
  const STEP = 'Add them under Allowed web origins in the Web Push tab of your project';
  const world = (result: KeyResult | undefined, env: Record<string, string> = {}) => {
    const r = rig({
      files: {
        ...webApp('vite-react-ts', ROOT),
        [`${ROOT}/node_modules/@espresso-notify/web/package.json`]: JSON.stringify({ name: '@espresso-notify/web', version: '0.2.0', exports: { './sw.js': './dist/sw.js' } }),
        [`${ROOT}/node_modules/@espresso-notify/web/dist/sw.js`]: FAKE_WORKER,
      },
      git: '',
      env,
    });
    const deps: RunDeps = { endpoints: { api: 'https://api.example.test', panel: 'https://panel.example.test' }, ...(result ? { login: async () => ({ ok: true as const, result }) } : {}) };
    return { r, deps };
  };

  it.each([
    ['--key', ['--key', KEY], {}],
    ['--skip-connect', ['--skip-connect', '--key', KEY], {}],
    ['the variable ESPRESSO_PUBLIC_KEY', [], { ESPRESSO_PUBLIC_KEY: KEY }],
  ])('%s: the sites that were offered are listed with the words of the dashboard', async (_name, argv, env) => {
    const { r, deps } = world(undefined, env);
    const code = await run(['-i', 'web', '--yes', '--origin', 'https://example.com', ...argv], r.io, deps);
    expect(code).toBe(2);
    const out = r.out.join('');
    expect(out).toContain(`http://localhost:5173, https://example.com. ${STEP}`);
    expect(out).toContain('Allowed web origins');
    expect(out).not.toMatch(/Done\.|all set/);
    expect(r.trace.filter((t) => t === 'fetch' || t === 'browser')).toEqual([]);
  });

  it('the page recorded none: the same step, and the exit is 2, not 1', async () => {
    const { r, deps } = world({ key: KEY, source: 'browser', organization: 'Acme', project: 'Site', webPush: true, originsAdded: [] });
    expect(await run(['-i', 'web', '--yes'], r.io, deps)).toBe(2);
    expect(r.out.join('')).toContain(`http://localhost:5173. ${STEP}`);
  });

  it('the page recorded all: no step, the keys are there, and the checks follow Done', async () => {
    const { r, deps } = world({ key: KEY, source: 'browser', organization: 'Acme', project: 'Site', webPush: true, originsAdded: ['http://localhost:5173'] });
    expect(await run(['-i', 'web', '--yes'], r.io, deps)).toBe(0);
    const out = r.out.join('');
    expect(out).toMatch(/^Done\.$/m);
    expect(out).not.toContain(STEP);
    expect(out).toContain('To check:');
    expect(out).not.toMatch(/Web Push keys/);
  });

  it('the project has no Web Push keys: the item says so, and the exit stays 0', async () => {
    const { r, deps } = world({ key: KEY, source: 'browser', organization: 'Acme', project: 'Site', webPush: false, originsAdded: ['http://localhost:5173'] });
    expect(await run(['-i', 'web', '--yes'], r.io, deps)).toBe(0);
    expect(r.out.join('')).toContain('the project has none yet');
  });

  it('nothing printed names a server variable, a repository path or an internal route', async () => {
    const { r, deps } = world({ key: KEY, source: 'browser', organization: 'Acme', project: 'Site', webPush: false, originsAdded: [] });
    await run(['-i', 'web', '--yes'], r.io, deps);
    expect(r.out.join('') + r.err.join('')).not.toMatch(/\/api\/|backend\/|frontend\/|scripts\/|\.specs|docker|\/opt\/|\/etc\/|DATABASE_URL|JWT_SECRET/i);
  });
});

describe('the Expo closing points to the web build (SWW-05.9)', () => {
  const EXPO = { android: null, ios: null, eas: 'found' as const };
  const SENTENCE = 'for the web build, run npx @espresso-notify/wizard -i web';

  it('says it when the app has the web platform and does not when it has not', () => {
    expect(text(closing({ kind: 'expo', steps: [done], facts: { ...EXPO, expoWeb: true } }).lines)).toContain(SENTENCE);
    expect(text(closing({ kind: 'expo', steps: [done], facts: EXPO }).lines)).not.toContain(SENTENCE);
    expect(text(closing({ kind: 'expo', steps: [done], facts: { ...EXPO, expoWeb: false } }).lines)).not.toContain('-i web');
    expect(text(closing({ kind: 'bare', steps: [done], facts: { ...EXPO, expoWeb: true } }).lines)).not.toContain('-i web');
  });

  it('the app has the web platform in app.json, in app.config, or react-native-web as a dependency', () => {
    const io = (files: Record<string, string>) => ({ fs: memfs(files), path: path.posix });
    const base = { [`${ROOT}/package.json`]: JSON.stringify({ dependencies: { expo: '~53.0.0' } }) };
    expect(expoHasWeb(io({ ...base, [`${ROOT}/app.json`]: JSON.stringify({ expo: { platforms: ['ios', 'web'] } }) }), ROOT)).toBe(true);
    expect(expoHasWeb(io({ ...base, [`${ROOT}/app.json`]: JSON.stringify({ expo: { platforms: ['ios', 'android'] } }) }), ROOT)).toBe(false);
    expect(expoHasWeb(io({ ...base, [`${ROOT}/app.config.ts`]: "export default { platforms: ['android', 'web'] };\n" }), ROOT)).toBe(true);
    expect(expoHasWeb(io({ [`${ROOT}/package.json`]: JSON.stringify({ dependencies: { expo: '~53.0.0', 'react-native-web': '^0.19.0' } }) }), ROOT)).toBe(true);
    expect(expoHasWeb(io({ ...base, [`${ROOT}/app.json`]: JSON.stringify({ expo: { name: 'a' } }) }), ROOT)).toBe(false);
    expect(inspectExpo(io({ ...base, [`${ROOT}/app.json`]: JSON.stringify({ expo: { platforms: ['web'] } }) }), ROOT).expoWeb).toBe(true);
    expect(inspectExpo(io({ ...base, [`${ROOT}/app.json`]: JSON.stringify({ expo: {} }) }), ROOT).expoWeb).toBeUndefined();
  });
});
