import { EventEmitter } from 'events';
import {
  BrowserUrlRefused,
  invoke,
  nodeIo,
  openBrowserInvocation,
  packageSpec,
  reportChildFailure,
  runChild,
  TAIL_LINES,
  UnsafeArgument,
  type ChildLike,
  type SpawnFn,
} from '../src/spawn';

const SESSION = 'A'.repeat(43);
const PANEL = 'https://espressonotify.com';
const URL_OK = `${PANEL}/cli-auth#s=${SESSION}`;

describe('invoke (SW2-07.5, .6)', () => {
  it('on Windows goes through cmd.exe /d /s /c with the absolute ComSpec, constant arguments and NoDefaultCurrentDirectoryInExePath', () => {
    const run = invoke('npx', ['expo', 'install', 'expo-notifications'], 'win32', { ComSpec: 'D:\\Win\\System32\\cmd.exe', Path: 'x' });
    expect(run.file).toBe('D:\\Win\\System32\\cmd.exe');
    expect(run.args).toEqual(['/d', '/s', '/c', 'npx', 'expo', 'install', 'expo-notifications']);
    expect(run.env).toMatchObject({ NoDefaultCurrentDirectoryInExePath: '1', Path: 'x' });
  });

  it('on Windows falls back to the System32 interpreter when ComSpec is missing or relative', () => {
    expect(invoke('yarn', ['add', 'x'], 'win32', {}).file).toBe('C:\\Windows\\System32\\cmd.exe');
    expect(invoke('yarn', ['add', 'x'], 'win32', { ComSpec: 'cmd.exe' }).file).toBe('C:\\Windows\\System32\\cmd.exe');
  });

  it('replaces a NoDefaultCurrentDirectoryInExePath written with other capitals and does not change the caller environment', () => {
    const env = { NODEFAULTCURRENTDIRECTORYINEXEPATH: '0' };
    const run = invoke('pnpm', ['add', 'x'], 'win32', env);
    expect(run.env).toEqual({ NoDefaultCurrentDirectoryInExePath: '1' });
    expect(env).toEqual({ NODEFAULTCURRENTDIRECTORYINEXEPATH: '0' });
  });

  it.each(['darwin', 'linux'])('on %s starts the tool directly, with no extra environment', (platform) => {
    expect(invoke('npx', ['expo', 'install'], platform, {})).toEqual({ file: 'npx', args: ['expo', 'install'] });
    for (const tool of ['yarn', 'pnpm', 'bun', 'eas', 'pod'] as const) expect(invoke(tool, ['x'], platform, {}).file).toBe(tool);
  });

  it('never asks for a shell and refuses a tool or an argument outside the closed list', () => {
    expect(() => invoke('rm' as never, ['-rf'], 'linux')).toThrow(UnsafeArgument);
    for (const bad of ['a b', 'a&b', '%PATH%', 'a;b', '$(x)', '"x"', 'a|b', '']) {
      expect(() => invoke('npx', [bad], 'win32', {})).toThrow(UnsafeArgument);
    }
  });
});

describe('packageSpec', () => {
  it.each(['expo-notifications', '@espresso-notify/react-native', 'react-native-firebase@21', '@react-native-firebase/app@21.14.0', 'x@latest'])('accepts %s', (name) => {
    expect(packageSpec(name)).toBe(name);
  });
  it.each(['my pkg', 'a&b', '100%', 'a;b', '../x', 'a b@1', 'x@1 && calc', '@scope', ''])('refuses "%s" before any process', (name) => {
    expect(() => packageSpec(name)).toThrow(UnsafeArgument);
  });
});

describe('openBrowserInvocation (SW2-01.18)', () => {
  it('uses open on macOS, xdg-open on Linux, wslview under WSL and rundll32 on Windows, the address one argument', () => {
    expect(openBrowserInvocation(URL_OK, 'darwin', PANEL, {})).toEqual({ file: 'open', args: [URL_OK] });
    expect(openBrowserInvocation(URL_OK, 'linux', PANEL, {})).toEqual({ file: 'xdg-open', args: [URL_OK] });
    expect(openBrowserInvocation(URL_OK, 'linux', PANEL, { WSL_DISTRO_NAME: 'Ubuntu' })).toEqual({ file: 'wslview', args: [URL_OK] });
    expect(openBrowserInvocation(URL_OK, 'win32', PANEL, {})).toMatchObject({ file: 'C:\\Windows\\System32\\rundll32.exe', args: ['url.dll,FileProtocolHandler', URL_OK] });
  });

  // SWS-08: a rundll32.exe planted in the project must never be the program that runs.
  describe('on Windows (SWS-08)', () => {
    const SYSTEM = 'C:\\Windows\\System32';
    it('names the program by its full path under a valid SystemRoot, and starts it in the system folder', () => {
      expect(openBrowserInvocation(URL_OK, 'win32', PANEL, { SystemRoot: 'D:\\WinNT' })).toMatchObject({ file: 'D:\\WinNT\\System32\\rundll32.exe', cwd: 'D:\\WinNT\\System32' });
      expect(openBrowserInvocation(URL_OK, 'win32', PANEL, { SYSTEMROOT: 'C:\\Windows\\' })).toMatchObject({ file: `${SYSTEM}\\rundll32.exe`, cwd: SYSTEM });
    });

    it.each([['missing', {}], ['relative', { SystemRoot: 'Windows' }], ['UNC', { SystemRoot: '\\\\evil\\share' }], ['empty', { SystemRoot: '' }], ['with ..', { SystemRoot: 'C:\\Windows\\..\\Evil' }], ['with a quote', { SystemRoot: 'C:\\Win"dows' }]])('a SystemRoot that is %s gives C:\\Windows', (_name, env) => {
      expect(openBrowserInvocation(URL_OK, 'win32', PANEL, env)).toMatchObject({ file: `${SYSTEM}\\rundll32.exe`, cwd: SYSTEM });
    });

    it('is always an absolute path, never the bare name, whatever the environment says', () => {
      for (const env of [{}, { SystemRoot: 'E:\\Windows' }, { SystemRoot: '..\\x' }, { Path: '.;C:\\Windows' }]) {
        expect(openBrowserInvocation(URL_OK, 'win32', PANEL, env).file).toMatch(/^[A-Za-z]:\\.*\\System32\\rundll32\.exe$/);
      }
    });

    it('takes the current folder out of the search for programs, and keeps the rest of the environment', () => {
      const call = openBrowserInvocation(URL_OK, 'win32', PANEL, { Path: 'x', NODEFAULTCURRENTDIRECTORYINEXEPATH: '0' });
      expect(call.env).toEqual({ Path: 'x', NoDefaultCurrentDirectoryInExePath: '1' });
    });

    it('nodeIo passes the environment and the system folder as the working directory to the spawn, not the folder of the app', async () => {
      const seen: { file: string; env?: unknown; cwd?: string }[] = [];
      const spawn: SpawnFn = (file, _args, options) => {
        seen.push({ file, env: options.env, cwd: options.cwd });
        const child = new EventEmitter() as EventEmitter & ChildLike;
        setImmediate(() => child.emit('close', 0));
        return child;
      };
      const io = nodeIo({ platform: 'win32', env: { SystemRoot: 'C:\\Windows' }, cwd: 'C:\\work\\app', spawn });
      expect(await io.openBrowser(URL_OK, PANEL)).toBe(true);
      expect(seen).toEqual([{ file: `${SYSTEM}\\rundll32.exe`, env: { SystemRoot: 'C:\\Windows', NoDefaultCurrentDirectoryInExePath: '1' }, cwd: SYSTEM }]);
    });

    it('does not change the invocation on darwin and linux: no environment and no working directory', () => {
      expect(openBrowserInvocation(URL_OK, 'darwin', PANEL, { SystemRoot: 'C:\\Windows' })).toEqual({ file: 'open', args: [URL_OK] });
      expect(openBrowserInvocation(URL_OK, 'linux', PANEL, {})).toEqual({ file: 'xdg-open', args: [URL_OK] });
    });
  });

  it('accepts a loopback address of the dashboard in development', () => {
    const local = `http://localhost:5173/cli-auth#s=${SESSION}`;
    expect(openBrowserInvocation(local, 'darwin', PANEL, {}).args).toEqual([local]);
  });

  it.each([
    ['http on the dashboard', `http://espressonotify.com/cli-auth#s=${SESSION}`],
    ['another host', `https://evil.example/cli-auth#s=${SESSION}`],
    ['a look-alike host', `https://espressonotify.com.evil.example/cli-auth#s=${SESSION}`],
    ['credentials', `https://user:pw@espressonotify.com/cli-auth#s=${SESSION}`],
    ['a query', `${PANEL}/cli-auth?next=x#s=${SESSION}`],
    ['another path', `${PANEL}/login#s=${SESSION}`],
    ['a short session', `${PANEL}/cli-auth#s=${'A'.repeat(42)}`],
    ['a long session', `${PANEL}/cli-auth#s=${'A'.repeat(44)}`],
    ['a session with a bad character', `${PANEL}/cli-auth#s=${'A'.repeat(42)}&`],
    ['no fragment', `${PANEL}/cli-auth`],
    ['not a URL', 'not a url'],
    ['a file URL', `file:///cli-auth#s=${SESSION}`],
  ])('refuses %s', (_why, url) => {
    expect(() => openBrowserInvocation(url, 'darwin', PANEL, {})).toThrow(BrowserUrlRefused);
  });
});

function fakeChild(output: { stdout?: string[]; stderr?: string[]; code?: number; error?: Error }): ChildLike {
  const child = new EventEmitter() as EventEmitter & ChildLike;
  const stdout = new EventEmitter();
  const stderr = new EventEmitter();
  (child as { stdout: unknown }).stdout = stdout;
  (child as { stderr: unknown }).stderr = stderr;
  setImmediate(() => {
    for (const chunk of output.stdout ?? []) stdout.emit('data', Buffer.from(chunk));
    for (const chunk of output.stderr ?? []) stderr.emit('data', Buffer.from(chunk));
    if (output.error) child.emit('error', output.error);
    else child.emit('close', output.code ?? 0);
  });
  return child;
}

describe('runChild (SW2-09.6)', () => {
  const calls: { file: string; args: string[]; options: Record<string, unknown> }[] = [];
  const io = (child: ChildLike, platform = 'linux') => ({
    platform,
    env: { SECRET_TOKEN: 'do-not-print' },
    spawn: ((file, args, options) => {
      calls.push({ file, args, options: options as unknown as Record<string, unknown> });
      return child;
    }) as SpawnFn,
  });
  beforeEach(() => (calls.length = 0));

  it('starts the process without a shell and with the folder only as cwd, even with spaces and accents', async () => {
    const cwd = '/tmp/meu app/ação';
    await runChild(io(fakeChild({ code: 0 })), 'npx', ['expo', 'install'], cwd);
    expect(calls[0].file).toBe('npx');
    expect(calls[0].args).toEqual(['expo', 'install']);
    expect(calls[0].options).toMatchObject({ cwd, shell: false });
    expect(JSON.stringify(calls[0].args)).not.toContain('meu app');
  });

  it('keeps the last 20 lines and the exit code of a process that fails, and prints no environment', async () => {
    const lines = Array.from({ length: 50 }, (_, i) => `line ${i + 1}\n`);
    const result = await runChild(io(fakeChild({ stdout: lines.slice(0, 25), stderr: lines.slice(25), code: 3 })), 'npx', ['x'], '/p');
    expect(result.code).toBe(3);
    expect(result.tail).toHaveLength(TAIL_LINES);
    expect(result.tail[TAIL_LINES - 1]).toBe('line 50');
    expect(result.tail[0]).toBe('line 31');
    const printed: string[] = [];
    reportChildFailure({ err: (t) => void printed.push(t) }, 'npx expo install', result);
    const text = printed.join('');
    expect(text).toContain('exit code 3');
    expect(text).toContain('line 50');
    expect(text).not.toContain('do-not-print');
  });

  it('reports a program that cannot start and refuses an unsafe argument before spawning', async () => {
    const started = await runChild(io(fakeChild({ error: new Error('spawn pod ENOENT') })), 'pod', ['install'], '/p');
    expect(started.startError).toContain('ENOENT');
    const unsafe = await runChild(io(fakeChild({ code: 0 }), 'win32'), 'npx', ['a&b'], '/p');
    expect(unsafe.startError).toContain('not an argument');
    expect(calls).toHaveLength(1);
  });
});

describe('nodeIo', () => {
  it('has a default for every field and lets a test replace one', () => {
    const io = nodeIo({ platform: 'win32', now: () => 7 });
    expect(io.platform).toBe('win32');
    expect(io.now()).toBe(7);
    expect(io.randomBytes(32)).toHaveLength(32);
    for (const field of ['fs', 'path', 'spawn', 'fetch', 'sleep', 'openBrowser', 'ask', 'confirm', 'env', 'cwd', 'out', 'err'] as const) {
      expect(io[field]).toBeDefined();
    }
  });
});
