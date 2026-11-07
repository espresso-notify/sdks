import { readdirSync, readFileSync } from 'fs';
import path from 'path';
import { run } from '../../src/run';
import { newVerifier } from '../../src/login/pkce';
import { rig, type Rig } from '../helpers/io';

// feature: setup-wizard-v2 (SW2-09.1 to SW2-09.6)

const ENDPOINTS = { api: 'https://api.example.test', panel: 'https://panel.example.test' };
const GOLD = path.join(__dirname, '..', 'fixtures', 'cli-auth');
const gold = (name: string): Record<string, unknown> => JSON.parse(readFileSync(path.join(GOLD, `${name}.json`), 'utf8'));

// Sentinels: values that must appear nowhere they do not belong.
const SESSION_ID = 'ZsessionSENTINELZsessionSENTINELZsession1ab';
const USER_CODE = 'QRST-VWXY';
const KEY = 'pk_live_SENTINELKEY0123456789';
const VERIFIER = newVerifier(() => Buffer.alloc(32, 9)); // the rig's randomBytes
const PASTED = 'pk_test_PASTEDKEY0123456789';

const EXPO_APP = {
  '/work/app/package.json': JSON.stringify({ name: 'a', dependencies: { expo: '~53.0.0', 'react-native': '0.79.0' } }),
  '/work/app/app.json': JSON.stringify({ expo: { name: 'A', slug: 'a', ios: { bundleIdentifier: 'com.example.app' }, android: { package: 'com.example.app' }, extra: { eas: { projectId: 'p' } } } }, null, 2),
  '/work/app/App.tsx': 'export default function App() {\n  return null;\n}\n',
};
const RN_APP = {
  '/work/app/package.json': JSON.stringify({ name: 'a', dependencies: { 'react-native': '0.80.0' } }),
  '/work/app/index.js': "import { AppRegistry } from 'react-native';\nimport App from './App';\n\nAppRegistry.registerComponent('a', () => App);\n",
  '/work/app/App.tsx': 'export default function App() {\n  return null;\n}\n',
};
const APPS = { expo: EXPO_APP, 'react-native': RN_APP } as const;

interface Wired {
  r: Rig;
  fetched: string[];
  opened: string[];
  texts: () => string;
}

function wire(files: Record<string, string>, tty: boolean, env: Record<string, string> = {}): Wired {
  const r = rig({ files, tty, git: '', env });
  const fetched: string[] = [];
  const opened: string[] = [];
  r.io.fetch = (async (url: string) => {
    fetched.push(String(url));
    if (String(url).endsWith('/sessions')) return new Response(JSON.stringify({ ...gold('start_201'), session_id: SESSION_ID, user_code: USER_CODE }), { status: 201 });
    return new Response(JSON.stringify({ ...gold('token_200_approved'), public_key: KEY }), { status: 200 });
  }) as unknown as typeof fetch;
  r.io.openBrowser = async (url) => {
    opened.push(url);
    return true;
  };
  return { r, fetched, opened, texts: () => r.out.join('') + r.err.join('') };
}

const go = (w: Wired, argv: string[]) => run(argv, w.r.io, { endpoints: ENDPOINTS });

/** Every process the run started, as `file arg arg`. */
const processes = (w: Wired): string[] => w.r.spawned.map((call) => [call.file, ...call.args].join(' '));

const ALLOWED_PROCESS = [
  /^git --no-optional-locks (?:status|rev-parse|ls-files|check-ignore)\b/, // the read-only look at the work tree before the first change
  /^npx expo install\b/,
  /^npx eas-cli@latest init$/,
  /^(?:npm|yarn|pnpm|bun) (?:install|add|i)\b/,
  /^pod install$/,
  /^bundle exec pod install$/,
];

interface Flow { name: string; kind: 'expo' | 'react-native'; argv: string[]; tty: boolean; env: Record<string, string>; network: boolean }
const FLOWS: Flow[] = (['expo', 'react-native'] as const).flatMap((kind): Flow[] => [
  { name: `${kind}: browser login`, kind, argv: ['--allow-other-push'], tty: true, env: {}, network: true },
  { name: `${kind}: --key`, kind, argv: ['--key', PASTED, '--allow-other-push'], tty: true, env: {}, network: false },
  { name: `${kind}: ESPRESSO_PUBLIC_KEY`, kind, argv: ['--allow-other-push'], tty: true, env: { ESPRESSO_PUBLIC_KEY: PASTED }, network: false },
  { name: `${kind}: --skip-connect`, kind, argv: ['--skip-connect', '--allow-other-push'], tty: true, env: {}, network: false },
  { name: `${kind}: --dry-run`, kind, argv: ['--dry-run', '--allow-other-push'], tty: true, env: {}, network: false },
  { name: `${kind}: --yes with --key`, kind, argv: ['--yes', '--key', PASTED, '--allow-other-push'], tty: false, env: {}, network: false },
]);

describe('the only network destination is the API of the build, and only the browser login calls it (SW2-09.1, .2, .4)', () => {
  it.each(FLOWS)('$name', async ({ kind, argv, tty, env, network }) => {
    const w = wire(APPS[kind], tty, env);
    w.r.answers.push(PASTED, 'y', 'y');
    await go(w, argv);
    expect(w.fetched.every((url) => url.startsWith(`${ENDPOINTS.api}/`))).toBe(true);
    if (network) {
      expect(w.fetched.length).toBeGreaterThan(0);
      expect(w.opened).toEqual([`${ENDPOINTS.panel}/cli-auth#s=${SESSION_ID}`]);
    } else {
      expect(w.fetched).toEqual([]);
      expect(w.opened).toEqual([]);
    }
  });

  it('the start sends the challenge and the client only: no folder, project name, file or package list', async () => {
    const w = wire(EXPO_APP, true);
    const bodies: string[] = [];
    const inner = w.r.io.fetch;
    w.r.io.fetch = (async (url: string, init: { body?: string }) => {
      bodies.push(String(init.body ?? ''));
      return inner(url as never, init as never);
    }) as unknown as typeof fetch;
    w.r.answers.push('y');
    await go(w, ['--allow-other-push']);
    const start = JSON.parse(bodies[0]) as Record<string, unknown>;
    expect(Object.keys(start).sort()).toEqual(['challenge', 'client']);
    expect(bodies.join('')).not.toMatch(/\/work\/app|"a"|expo|react-native|package\.json|App\.tsx|bundleIdentifier/);
  });
});

describe('the only processes are the install, eas init and pod install, never a shell (SW2-09.1)', () => {
  it.each(FLOWS)('$name', async ({ kind, argv, tty, env }) => {
    const w = wire(APPS[kind], tty, env);
    w.r.answers.push(PASTED, 'y', 'y');
    await go(w, argv);
    for (const call of processes(w)) expect(ALLOWED_PROCESS.some((pattern) => pattern.test(call))).toBe(true);
    for (const call of w.r.spawned) expect(call.file).not.toMatch(/^(?:sh|bash|zsh|cmd|cmd\.exe|powershell|curl|wget)$/);
  });

  it.each(['expo', 'react-native'] as const)('%s: --dry-run starts no install, no eas init and no pod install', async (kind) => {
    const w = wire(APPS[kind], true);
    await go(w, ['--dry-run', '--allow-other-push']);
    expect(processes(w).filter((call) => !call.startsWith('git '))).toEqual([]);
  });

  it('the install of the Expo flow is a confirmed `npx expo install` on the packages of the flow', async () => {
    const w = wire(EXPO_APP, true);
    w.r.answers.push('y');
    await go(w, ['--key', PASTED, '--allow-other-push']);
    expect(processes(w).filter((call) => call.startsWith('npx '))).toEqual([expect.stringMatching(/^npx expo install @espresso-notify\/react-native expo-notifications /)]);
  });
});

describe('eas init runs only when the person confirms it (SW2-09.1)', () => {
  const noEas = { ...EXPO_APP, '/work/app/app.json': JSON.stringify({ expo: { name: 'A', slug: 'a', ios: { bundleIdentifier: 'com.example.app' }, android: { package: 'com.example.app' } } }, null, 2) };

  it('confirmed: the process is `npx eas-cli@latest init` and nothing else besides the install', async () => {
    const w = wire(noEas, true);
    w.r.confirms.push('yes');
    w.r.answers.push('y');
    await go(w, ['--key', PASTED, '--allow-other-push']);
    expect(processes(w).filter((call) => !call.startsWith('git '))).toEqual([expect.stringMatching(/^npx expo install /), 'npx eas-cli@latest init']);
  });

  it('declined: it is not started', async () => {
    const w = wire(noEas, true);
    w.r.confirms.push('no');
    w.r.answers.push('y');
    await go(w, ['--key', PASTED, '--allow-other-push']);
    expect(processes(w).some((call) => call.includes('eas-cli'))).toBe(false);
  });
});

describe('no sentinel value in the output, no log file (SW2-09.5)', () => {
  const written = (w: Wired): string[] => w.r.fs.writes.filter((entry) => !entry.includes('/sys/tmp'));

  it.each([[[]], [['--debug']]])('browser login with %j: the verifier, the session id and the code stay out of everything but the sign-in block; the key only in the code the wizard shows', async (extra) => {
    for (const kind of ['expo', 'react-native'] as const) {
      const w = wire(APPS[kind], true);
      w.r.answers.push('y');
      await go(w, [...extra, '--allow-other-push']);
      const all = w.texts();
      expect(all).not.toContain(VERIFIER);
      // The address and the code are printed once so the person can compare them with the page (SW2-01); nowhere else.
      const rest = all
        .split('\n')
        .filter((line) => !line.includes(`#s=${SESSION_ID}`) && !line.startsWith('Check that the page shows this code'))
        .join('\n');
      expect(rest).not.toContain(SESSION_ID);
      expect(rest).not.toContain(USER_CODE);
      // The key may appear only on the lines of a diff or of a snippet (they start with +, a space or the indentation of code).
      const leaks = all.split('\n').filter((line) => line.includes(KEY) && !/^[+ ]/.test(line));
      expect(leaks).toEqual([]);
    }
  });

  it.each(['expo', 'react-native'] as const)('%s: the process writes the files of the plan and the lock in the temp folder, and no log, report or hidden folder', async (kind) => {
    const w = wire(APPS[kind], true);
    w.r.answers.push('y');
    await go(w, ['--debug', '--allow-other-push']);
    for (const entry of written(w)) {
      expect(entry).not.toMatch(/\.log\b|\blog\/|debug|telemetry|report|crash|\.espresso-notify|\.jsonl?\b.*events/i);
    }
    expect(w.r.fs.writes.some((entry) => /\.log\b/.test(entry))).toBe(false);
  });

  it('a failing child shows the last lines of its output and its code, and never the environment', async () => {
    const w = wire(EXPO_APP, true, { SECRET_ENV_SENTINEL: 'do-not-print-me' });
    w.r.answers.push('y');
    await go(w, ['--key', PASTED, '--allow-other-push']);
    expect(w.texts()).not.toContain('do-not-print-me');
    expect(w.texts()).not.toContain('SECRET_ENV_SENTINEL');
  });
});

describe('static checks of the source and of the bundle (SW2-09.1)', () => {
  const root = path.join(__dirname, '..', '..');
  const sources = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? sources(path.join(dir, entry.name)) : entry.name.endsWith('.ts') ? [path.join(dir, entry.name)] : []));
  const own = sources(path.join(root, 'src')).map((file) => ({ file: path.relative(root, file), text: readFileSync(file, 'utf8') }));
  const dist = readFileSync(path.join(root, 'dist', 'wizard.js'), 'utf8');

  const TELEMETRY = /sentry\.io|@sentry\/|bugsnag\.com|@bugsnag\/|segment\.(?:com|io)|mixpanel\.com|amplitude\.com|posthog\.com|datadoghq|google-analytics\.com|googletagmanager|newrelic\.com|rollbar\.com|honeybadger\.io|logrocket|fullstory\.com|hotjar|plausible\.io|statsig\.com|launchdarkly|appcenter\.ms|crashlytics/i;

  it('no telemetry host or client in the source or in dist/wizard.js', () => {
    expect(own.filter((entry) => TELEMETRY.test(entry.text)).map((entry) => entry.file)).toEqual([]);
    expect(dist.match(TELEMETRY)).toBeNull();
  });

  it('the hosts in the bundle are the API and dashboard of the build, the docs it prints and the plist DTD', () => {
    const hosts = [...new Set([...dist.matchAll(/https?:\/\/([a-zA-Z0-9.-]+)/g)].map((m) => m[1]))].sort();
    // The web flow adds the development address (`localhost`), the example of a site address and the text "(https://...)" of its question.
    expect(hosts).toEqual(['...', 'api.espressonotify.com', 'console.firebase.google.com', 'docs.espressonotify.com', 'docs.expo.dev', 'espressonotify.com', 'localhost', 'reactnative.dev', 'www.apple.com', 'www.example.com']);
  });

  it('no shell: true, no exec, and only spawn.ts imports child_process', () => {
    for (const entry of own) {
      expect(entry.text).not.toMatch(/shell:\s*true/);
      expect(entry.text).not.toMatch(/(?<![.\w])(?:exec|execSync|execFile|execFileSync|spawnSync)\s*\(/);
    }
    expect(own.filter((entry) => /from\s+'(?:node:)?child_process'/.test(entry.text)).map((entry) => entry.file)).toEqual([path.join('src', 'spawn.ts')]);
    expect(dist).not.toMatch(/shell:\s*(?:true|!0)/);
  });

  it('every spawn call passes shell: false, and its first argument is the file of an invocation or git, never a built string', () => {
    const calls = own.flatMap((entry) => [...entry.text.matchAll(/\.spawn\(/g)].map((match) => ({ file: entry.file, from: match.index!, window: entry.text.slice(match.index!, match.index! + 320), text: entry.text })));
    expect(calls.length).toBeGreaterThan(0);
    for (const call of calls) {
      expect(call.window).toMatch(/shell:\s*false/);
      expect(call.window).toMatch(/^\.spawn\(\s*(?:invocation\.file|'git'|file)\s*,/);
    }
  });
});
