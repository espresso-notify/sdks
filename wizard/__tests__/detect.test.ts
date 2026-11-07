import path from 'path';
import type { Options } from '../src/args';
import { parseArgs } from '../src/args';
import { CONFLICTING_PUSH, COMPATIBLE_PUSH, describePush, detectProject, pushLibraries, type DetectIo } from '../src/detect';
import { memfs } from './helpers/memfs';

function pkg(deps: Record<string, string>, extra: Record<string, unknown> = {}): string {
  return JSON.stringify({ name: 'app', dependencies: deps, ...extra });
}

interface Harness {
  io: DetectIo;
  out: string[];
  err: string[];
  questions: string[];
}

function harness(files: Record<string, string>, opts: { cwd?: string; tty?: boolean; answers?: string[]; env?: Record<string, string> } = {}): Harness {
  const out: string[] = [];
  const err: string[] = [];
  const questions: string[] = [];
  const answers = [...(opts.answers ?? [])];
  const io: DetectIo = {
    fs: memfs(files),
    path: path.posix,
    cwd: opts.cwd ?? '/work/app',
    isTTY: opts.tty ?? false,
    env: opts.env ?? {},
    out: (t) => void out.push(t),
    err: (t) => void err.push(t),
    ask: async (q) => {
      questions.push(q);
      return answers.shift() ?? '';
    },
  };
  return { io, out, err, questions };
}

const run = (h: Harness, argv: string[] = []) => detectProject(h.io, parseArgs(argv) as Options);

describe('kind and floors (SW2-02.1, .2)', () => {
  it('expo in package.json is expo, react-native without expo is bare, neither is refused with 1', async () => {
    const expo = await run(harness({ '/work/app/package.json': pkg({ expo: '~53.0.0', 'react-native': '0.79.0' }) }));
    expect(expo.ok && expo.detection.kind).toBe('expo');
    const bare = await run(harness({ '/work/app/package.json': pkg({ 'react-native': '0.80.1' }) }));
    expect(bare.ok && bare.detection.kind).toBe('bare');
    const none = harness({ '/work/app/package.json': pkg({ react: '19.0.0' }) });
    expect(await run(none)).toEqual({ ok: false, code: 1 });
    expect(none.err.join('')).toContain('neither an Expo nor a React Native app');
    const missing = harness({});
    expect(await run(missing)).toEqual({ ok: false, code: 1 });
  });

  it('--mode only breaks a tie and cannot name a kind the project does not have', async () => {
    const both = { '/work/app/package.json': pkg({ expo: '~53.0.0', 'react-native': '0.79.0' }) };
    const tie = await run(harness(both), ['--mode', 'bare']);
    expect(tie.ok && tie.detection.kind).toBe('bare');
    const onlyRn = harness({ '/work/app/package.json': pkg({ 'react-native': '0.80.1' }) });
    expect(await run(onlyRn, ['--mode', 'expo'])).toEqual({ ok: false, code: 1 });
    expect(onlyRn.err.join('')).toContain('`--mode expo` needs `expo`');
  });

  it('refuses Expo below 53 and React Native below 0.79 saying the floor, from the range or the installed version', async () => {
    const oldExpo = harness({ '/work/app/package.json': pkg({ expo: '~52.0.0' }) });
    expect(await run(oldExpo)).toEqual({ ok: false, code: 1 });
    expect(oldExpo.err.join('')).toContain('needs Expo SDK 53 or newer');
    const oldRn = harness({ '/work/app/package.json': pkg({ 'react-native': '^0.78.2' }) });
    expect(await run(oldRn)).toEqual({ ok: false, code: 1 });
    expect(oldRn.err.join('')).toContain('React Native 0.79 or newer');
    const installedOld = harness({
      '/work/app/package.json': pkg({ expo: '~53.0.0' }),
      '/work/app/node_modules/expo/package.json': JSON.stringify({ version: '52.0.9' }),
    });
    expect(await run(installedOld)).toEqual({ ok: false, code: 1 });
    const floors = [
      await run(harness({ '/work/app/package.json': pkg({ expo: '53.0.0' }) })),
      await run(harness({ '/work/app/package.json': pkg({ 'react-native': '0.79.0' }) })),
      await run(harness({ '/work/app/package.json': pkg({ 'react-native': 'latest' }) })),
    ];
    expect(floors.every((f) => f.ok)).toBe(true);
  });

  it('finds the hoisted version of expo and react-native from the app folder (workspace)', async () => {
    const h = harness(
      {
        '/work/app/package.json': pkg({ expo: '~57.0.0' }),
        '/work/node_modules/expo/package.json': JSON.stringify({ version: '57.0.26' }),
      },
      { cwd: '/work/app' },
    );
    const found = await run(h);
    expect(found.ok && found.detection.expoSdk).toBe(57);
  });
});

describe('monorepo (SW2-02.3, .4, .5)', () => {
  const root = {
    '/mono/package.json': JSON.stringify({ name: 'mono', workspaces: ['apps/*', 'packages/*'] }),
    '/mono/apps/mobile/package.json': pkg({ expo: '~53.0.0' }),
    '/mono/apps/web/package.json': pkg({ next: '15.0.0' }),
    '/mono/apps/other/package.json': pkg({ 'react-native': '0.80.0' }),
    '/mono/packages/ui/package.json': pkg({ react: '19.0.0' }),
  };

  it('lists only the packages that depend on expo or react-native and asks which one on a terminal', async () => {
    const h = harness(root, { cwd: '/mono', tty: true, answers: ['2'] });
    const found = await run(h);
    expect(h.out.join('')).toContain('1) apps/mobile');
    expect(h.out.join('')).toContain('2) apps/other');
    expect(h.out.join('')).not.toContain('apps/web');
    expect(found.ok && found.detection.root).toBe('/mono/apps/other');
    expect(found.ok && found.detection.kind).toBe('bare');
  });

  it('non-interactive with several candidates and no --app lists them and exits 1', async () => {
    const h = harness(root, { cwd: '/mono' });
    expect(await run(h)).toEqual({ ok: false, code: 1 });
    expect(h.err.join('')).toContain('--app <folder>');
    expect(h.err.join('')).toContain('apps/mobile');
    expect(h.err.join('')).toContain('apps/other');
  });

  it('with exactly one candidate it uses it and says which', async () => {
    const files = { ...root };
    delete (files as Record<string, string>)['/mono/apps/other/package.json'];
    const h = harness(files, { cwd: '/mono' });
    const found = await run(h);
    expect(found.ok && found.detection.root).toBe('/mono/apps/mobile');
    expect(h.out.join('')).toContain('Using the only app in it: apps/mobile');
  });

  it('reads pnpm-workspace.yaml and ignores excluded folders', async () => {
    const h = harness(
      {
        '/mono/package.json': JSON.stringify({ name: 'mono' }),
        '/mono/pnpm-workspace.yaml': "packages:\n  - 'apps/*'\n  - '!apps/old'\n",
        '/mono/apps/new/package.json': pkg({ expo: '~53.0.0' }),
        '/mono/apps/old/package.json': pkg({ expo: '~53.0.0' }),
      },
      { cwd: '/mono' },
    );
    const found = await run(h);
    expect(found.ok && found.detection.root).toBe('/mono/apps/new');
  });

  it('reads the object form of workspaces and the defaults of turbo.json', async () => {
    const objectForm = await run(
      harness(
        { '/mono/package.json': JSON.stringify({ workspaces: { packages: ['mobile'] } }), '/mono/mobile/package.json': pkg({ expo: '~53.0.0' }) },
        { cwd: '/mono' },
      ),
    );
    expect(objectForm.ok && objectForm.detection.root).toBe('/mono/mobile');
    const turbo = await run(
      harness({ '/mono/package.json': JSON.stringify({ name: 'x' }), '/mono/turbo.json': '{}', '/mono/apps/m/package.json': pkg({ expo: '~53.0.0' }) }, { cwd: '/mono' }),
    );
    expect(turbo.ok && turbo.detection.root).toBe('/mono/apps/m');
  });

  it('--app uses the folder when it exists, has package.json and is inside the current folder; else exits 1', async () => {
    const ok = await run(harness(root, { cwd: '/mono' }), ['--app', 'apps/other']);
    expect(ok.ok && ok.detection.root).toBe('/mono/apps/other');
    for (const bad of ['../outside', '/etc', 'apps/missing', 'apps/web/../../nothing', 'package.json']) {
      const h = harness({ ...root, '/outside/package.json': pkg({ expo: '~53.0.0' }) }, { cwd: '/mono' });
      expect(await run(h, ['--app', bad])).toEqual({ ok: false, code: 1 });
      expect(h.err.join('')).toContain('`--app`');
    }
    const noPackage = harness({ ...root, '/mono/apps/empty/readme.md': 'x' }, { cwd: '/mono' });
    expect(await run(noPackage, ['--app', 'apps/empty'])).toEqual({ ok: false, code: 1 });
    expect(noPackage.err.join('')).toContain('no package.json');
  });

  describe('a workspace that points outside the folder the command ran in (SWS-09.4)', () => {
    const outsideApp = { '/company-app/package.json': pkg({ expo: '~53.0.0' }) };

    it('is not the only candidate: the run does not use it and says it found no app', async () => {
      const h = harness({ '/mono/package.json': JSON.stringify({ workspaces: ['../company-app'] }), ...outsideApp }, { cwd: '/mono' });
      const found = await run(h);
      expect(found.ok && found.detection.root).not.toBe('/company-app');
      expect(found).toEqual({ ok: false, code: 1 });
      expect(h.out.join('')).not.toContain('company-app');
      expect(h.out.join('') + h.err.join('')).not.toContain('Using the only app');
    });

    it('is not offered by a glob that goes up (../*)', async () => {
      const h = harness({ '/mono/package.json': JSON.stringify({ workspaces: ['../*'] }), ...outsideApp }, { cwd: '/mono' });
      expect(await run(h)).toEqual({ ok: false, code: 1 });
      expect(h.out.join('') + h.err.join('')).not.toContain('company-app');
    });

    it('leaves the app inside the folder as the only candidate', async () => {
      const h = harness({ '/mono/package.json': JSON.stringify({ workspaces: ['../company-app', 'apps/*'] }), '/mono/apps/m/package.json': pkg({ expo: '~53.0.0' }), ...outsideApp }, { cwd: '/mono' });
      const found = await run(h);
      expect(found.ok && found.detection.root).toBe('/mono/apps/m');
      expect(h.out.join('')).toContain('Using the only app in it: apps/m');
    });

    it('is left out of the list that --app asks for when there is more than one app inside', async () => {
      const files = { '/mono/package.json': JSON.stringify({ workspaces: ['../company-app', 'apps/*'] }), '/mono/apps/a/package.json': pkg({ expo: '~53.0.0' }), '/mono/apps/b/package.json': pkg({ expo: '~53.0.0' }), ...outsideApp };
      const h = harness(files, { cwd: '/mono' });
      expect(await run(h)).toEqual({ ok: false, code: 1 });
      expect(h.err.join('')).toContain('apps/a');
      expect(h.err.join('')).toContain('apps/b');
      expect(h.err.join('')).not.toContain('company-app');
    });

    it('still refuses --app ../company-app', async () => {
      const h = harness({ '/mono/package.json': JSON.stringify({ workspaces: ['../company-app'] }), ...outsideApp }, { cwd: '/mono' });
      expect(await run(h, ['--app', '../company-app'])).toEqual({ ok: false, code: 1 });
      expect(h.err.join('')).toContain('`--app` must be a folder inside the current folder.');
    });
  });

  it('an app that is itself at the current folder is used even if the folder is a workspace root', async () => {
    const h = harness({ '/mono/package.json': JSON.stringify({ workspaces: ['apps/*'], dependencies: { expo: '~53.0.0' } }), '/mono/apps/x/package.json': pkg({ expo: '~53.0.0' }) }, { cwd: '/mono' });
    const found = await run(h);
    expect(found.ok && found.detection.root).toBe('/mono');
  });
});

describe('package manager (SW2-02.6)', () => {
  const app = { '/mono/apps/m/package.json': pkg({ expo: '~53.0.0' }) };
  it.each([
    ['package-lock.json', 'npm'],
    ['yarn.lock', 'yarn'],
    ['pnpm-lock.yaml', 'pnpm'],
    ['bun.lock', 'bun'],
    ['bun.lockb', 'bun'],
  ])('%s at the workspace root, going up from the app, gives %s', async (lock, manager) => {
    const found = await run(harness({ ...app, [`/mono/${lock}`]: '', '/mono/package.json': '{}' }, { cwd: '/mono/apps/m' }));
    expect(found.ok && found.detection.packageManager).toBe(manager);
  });

  it('reads the packageManager field of the root when there is no lock file', async () => {
    const found = await run(harness({ ...app, '/mono/package.json': JSON.stringify({ packageManager: 'pnpm@9.1.0' }) }, { cwd: '/mono/apps/m' }));
    expect(found.ok && found.detection.packageManager).toBe('pnpm');
  });

  it('several managers without --pm ask on a terminal and exit 1 without one; --pm decides', async () => {
    const files = { ...app, '/mono/yarn.lock': '', '/mono/package-lock.json': '' };
    const asked = harness(files, { cwd: '/mono/apps/m', tty: true, answers: ['2'] });
    const found = await run(asked);
    expect(asked.questions).toHaveLength(1);
    expect(found.ok && found.detection.packageManager).toBe('yarn');
    const silent = harness(files, { cwd: '/mono/apps/m' });
    expect(await run(silent)).toEqual({ ok: false, code: 1 });
    expect(silent.err.join('')).toContain('--pm npm|yarn');
    const chosen = await run(harness(files, { cwd: '/mono/apps/m' }), ['--pm', 'pnpm']);
    expect(chosen.ok && chosen.detection.packageManager).toBe('pnpm');
  });

  it('no lock file uses npm and says so', async () => {
    const h = harness({ '/work/app/package.json': pkg({ expo: '~53.0.0' }) });
    const found = await run(h);
    expect(found.ok && found.detection.packageManager).toBe('npm');
    expect(h.out.join('')).toContain('No lock file found; using npm');
  });
});

describe('language (SW2-02.7)', () => {
  it.each([
    [{ '/work/app/tsconfig.json': '{}', '/work/app/App.tsx': '' }, 'ts', 'App.tsx'],
    [{ '/work/app/tsconfig.json': '{}', '/work/app/App.js': '' }, 'js', 'App.js'],
    [{ '/work/app/App.tsx': '' }, 'js', 'App.tsx'],
    [{ '/work/app/tsconfig.json': '{}', '/work/app/app/_layout.tsx': '' }, 'ts', 'app/_layout.tsx'],
    [{ '/work/app/tsconfig.json': '{}', '/work/app/APP.TSX': '' }, 'ts', 'APP.TSX'],
    [{ '/work/app/tsconfig.json': '{}', '/work/app/App.jsx': '' }, 'js', 'App.jsx'],
  ])('%j gives %s with the root component %s', async (extra, language, component) => {
    const found = await run(harness({ '/work/app/package.json': pkg({ expo: '~53.0.0' }), ...extra }));
    expect(found.ok && found.detection.language).toBe(language);
    expect(found.ok && found.detection.rootComponent).toBe(component);
  });
});

describe('push libraries (SW2-02.8)', () => {
  it('has the conflicting list as a constant, exactly the libraries of the spec', () => {
    expect([...COMPATIBLE_PUSH]).toEqual(['expo-notifications', '@react-native-firebase/messaging']);
    for (const name of ['react-native-onesignal', '@notifee/react-native', 'react-native-push-notification', '@react-native-community/push-notification-ios', '@braze/react-native-sdk', '@ua/react-native-airship']) {
      expect(CONFLICTING_PUSH).toContain(name);
    }
    expect(COMPATIBLE_PUSH.some((name) => (CONFLICTING_PUSH as readonly string[]).includes(name))).toBe(false);
  });

  it('tells compatible from conflicting and expo-notifications wins over Firebase', () => {
    const both = pushLibraries({ 'expo-notifications': '1', '@react-native-firebase/messaging': '21', '@notifee/react-native': '9' });
    expect(both).toEqual({ compatible: ['expo-notifications', '@react-native-firebase/messaging'], conflicting: ['@notifee/react-native'], provider: 'expo-notifications' });
    expect(pushLibraries({ '@react-native-firebase/messaging': '21' }).provider).toBe('@react-native-firebase/messaging');
    expect(pushLibraries({ react: '19' })).toEqual({ compatible: [], conflicting: [], provider: null });
    expect(describePush(both).join(' ')).toContain('The SDK will register devices through expo-notifications');
    expect(describePush(pushLibraries({})).join(' ')).toContain('No push library is installed yet');
  });

  it('detection carries the libraries of the app', async () => {
    const found = await run(harness({ '/work/app/package.json': pkg({ expo: '~53.0.0', 'react-native-onesignal': '5.0.0' }) }));
    expect(found.ok && found.detection.push.conflicting).toEqual(['react-native-onesignal']);
  });
});

describe('detection only reads', () => {
  it('writes nothing', async () => {
    const h = harness({ '/work/app/package.json': pkg({ expo: '~53.0.0' }) });
    await run(h);
    expect((h.io.fs as ReturnType<typeof memfs>).writes).toEqual([]);
  });
});
