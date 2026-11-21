/**
 * The world the wizard runs in (`Io`) and the two things it starts outside itself: package-manager commands and the
 * browser. Neither goes through a shell: a command is a file and a list of arguments, the folder of the project is only
 * ever the `cwd`, and on Windows `.cmd` shims are started by `cmd.exe` with arguments from a closed list.
 */
import { spawn as nodeSpawn } from 'node:child_process';
import { randomBytes as nodeRandomBytes } from 'node:crypto';
import { homedir, tmpdir } from 'node:os';
import type { EngineIo } from './engine/io';
import { nodeEngineIo } from './engine/io';
import { createPrompter, type KeyChoice } from './keypress';
import type { UndoIo } from './engine/undo';

export type Env = Record<string, string | undefined>;

/** The part of a child process the wizard reads. `child_process.spawn` satisfies it. */
export interface ChildLike {
  stdout?: { on(event: 'data', cb: (chunk: Buffer | string) => void): unknown } | null;
  stderr?: { on(event: 'data', cb: (chunk: Buffer | string) => void): unknown } | null;
  on(event: 'close', cb: (code: number | null) => void): unknown;
  on(event: 'error', cb: (error: Error) => void): unknown;
}

export interface SpawnOptions {
  cwd?: string;
  env?: Env;
  shell: false;
  windowsHide: true;
  /** The output is collected, or the process shares the terminal of the person (`expo install`, `eas init`). */
  stdio: ['ignore', 'pipe', 'pipe'] | 'inherit';
}

export type SpawnFn = (file: string, args: string[], options: SpawnOptions) => ChildLike;

/** Everything the wizard touches: files, processes, the network, the clock, randomness, the terminal and the browser. */
export interface Io extends UndoIo {
  env: Env;
  spawn: SpawnFn;
  /** Milliseconds since the epoch. */
  now(): number;
  fetch: typeof fetch;
  randomBytes(size: number): Buffer;
  /** Opens the address in the browser after checking it against `panel`; false when it could not (or was refused). */
  openBrowser(url: string, panel: string): Promise<boolean>;
  /** The temporary folder of the system (the lock of a run lives there, never in the project). */
  tmpdir(): string;
  /** The home folder of the user: the last place a lock can live when the shared temporary folder is held by another user. */
  homedir?(): string;
  /** The process id of this run. */
  pid: number;
  /** Whether a process with this id is running. */
  isAlive(pid: number): boolean;
  /** Calls `handler` on Ctrl+C or SIGTERM; returns a function that stops listening. */
  onInterrupt(handler: () => void): () => void;
  /** Calls `handler` synchronously when the process is about to exit; returns a function that stops listening. */
  onExit(handler: () => void): () => void;
  /** Reads one key for a `choice` in a terminal, else one line (`''` for Enter on a default or a closed input). Only called when a person can answer. */
  ask(question: string, choice?: KeyChoice): Promise<string>;
}

/** The fields a caller (a test) may leave out. */
export type IoOverrides = Partial<Io>;

/** The command interpreter of Windows when `ComSpec` is missing or is not an absolute path. */
const WINDOWS_CMD = 'C:\\Windows\\System32\\cmd.exe';

export type Tool = 'npm' | 'npx' | 'yarn' | 'pnpm' | 'bun' | 'eas' | 'pod' | 'bundle';
const TOOLS: readonly string[] = ['npm', 'npx', 'yarn', 'pnpm', 'bun', 'eas', 'pod', 'bundle'];

export class UnsafeArgument extends Error {
  constructor(what: string) {
    super(what);
    this.name = 'UnsafeArgument';
  }
}

/**
 * A package name with an optional version or tag (`@scope/name`, `name@1.2.3`, `expo-notifications@latest`). A closed shape:
 * a space, `&`, `%`, `"`, a quote or any other character a command interpreter reads is refused.
 */
const PACKAGE_SPEC = /^(?:@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*(?:@[A-Za-z0-9._~^*+-]+)?$/;

export function packageSpec(spec: string): string {
  if (typeof spec !== 'string' || spec.length > 214 || !PACKAGE_SPEC.test(spec)) {
    throw new UnsafeArgument(`"${String(spec).slice(0, 60)}" is not a package name the wizard will pass to a command.`);
  }
  return spec;
}

/** Arguments that are not package names (`install`, `--legacy-peer-deps`, `expo`). */
const SAFE_ARGUMENT = /^[A-Za-z0-9@/._:=~^+,-]+$/;

export interface Invocation {
  file: string;
  args: string[];
  /** Extra environment for the process (Windows only). */
  env?: Env;
  /** The folder the process starts in (Windows browser only: the system folder, never the folder of the app). */
  cwd?: string;
}

/**
 * The file and the arguments that run `tool` on `platform`. Off Windows the tool is started directly. On Windows the
 * `.cmd` shims of npm, yarn and the others cannot be started without a shell (Node refuses them since CVE-2024-27980), so
 * they go through `cmd.exe /d /s /c` with the interpreter named by `ComSpec` (an absolute path) or the System32 one, a
 * bare `cmd.exe` being looked up in the current folder first. Every argument is checked against a closed list there.
 */
export function invoke(tool: Tool, args: readonly string[], platform: string, env: Env = process.env): Invocation {
  if (!TOOLS.includes(tool)) throw new UnsafeArgument(`"${String(tool)}" is not a command the wizard starts.`);
  for (const arg of args) {
    if (typeof arg !== 'string' || !SAFE_ARGUMENT.test(arg)) {
      throw new UnsafeArgument(`"${String(arg).slice(0, 60)}" is not an argument the wizard will pass to ${tool}.`);
    }
  }
  if (platform !== 'win32') return { file: tool, args: [...args] };
  const comspec = typeof env.ComSpec === 'string' ? env.ComSpec.trim() : '';
  const shell = comspec && /^[A-Za-z]:[\\/]|^\\\\/.test(comspec) ? comspec : WINDOWS_CMD;
  const kept = Object.fromEntries(Object.entries(env).filter(([name]) => name.toLowerCase() !== 'nodefaultcurrentdirectoryinexepath'));
  return { file: shell, args: ['/d', '/s', '/c', tool, ...args], env: { ...kept, NoDefaultCurrentDirectoryInExePath: '1' } };
}

export interface ChildResult {
  code: number;
  /** The last lines of the output of the process, stdout and stderr together. */
  tail: string[];
  /** The process could not be started (the program is not installed). */
  startError?: string;
}

export const TAIL_LINES = 20;

/** Starts `tool` in `cwd`, collects its output and answers when it ends. Never rejects. */
export function runChild(io: Pick<Io, 'spawn' | 'platform' | 'env'>, tool: Tool, args: readonly string[], cwd: string): Promise<ChildResult> {
  let invocation: Invocation;
  try {
    invocation = invoke(tool, args, io.platform, io.env);
  } catch (error) {
    return Promise.resolve({ code: 1, tail: [], startError: (error as Error).message });
  }
  return new Promise((resolve) => {
    const lines: string[] = [];
    let pending = '';
    const keep = (chunk: Buffer | string): void => {
      pending += chunk.toString();
      const parts = pending.split(/\r?\n/);
      pending = parts.pop() ?? '';
      for (const part of parts) lines.push(part);
      if (lines.length > TAIL_LINES * 4) lines.splice(0, lines.length - TAIL_LINES * 2);
    };
    let done = false;
    const finish = (result: Omit<ChildResult, 'tail'>): void => {
      if (done) return;
      done = true;
      if (pending) lines.push(pending);
      resolve({ ...result, tail: lines.filter((line) => line.trim() !== '').slice(-TAIL_LINES) });
    };
    let child: ChildLike;
    try {
      child = io.spawn(invocation.file, invocation.args, {
        cwd,
        ...(invocation.env ? { env: invocation.env } : {}),
        shell: false,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (error) {
      finish({ code: 1, startError: (error as Error).message });
      return;
    }
    child.stdout?.on('data', keep);
    child.stderr?.on('data', keep);
    child.on('error', (error) => finish({ code: 1, startError: error.message }));
    child.on('close', (code) => finish({ code: code ?? 1 }));
  });
}

/** Prints what a failed process said: its code and its last lines, never the environment. */
export function reportChildFailure(io: Pick<Io, 'err'>, what: string, result: ChildResult): void {
  if (result.startError) {
    io.err(`${what} could not start: ${result.startError}\n`);
    return;
  }
  io.err(`${what} failed with exit code ${result.code}.\n`);
  if (result.tail.length > 0) {
    io.err('Last lines of its output:\n');
    for (const line of result.tail) io.err(`  ${line}\n`);
  }
}

export class BrowserUrlRefused extends Error {
  constructor(why: string) {
    super(why);
    this.name = 'BrowserUrlRefused';
  }
}

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);
const SESSION_FRAGMENT = /^#s=[A-Za-z0-9_-]{43}$/;

/**
 * Checks that `url` is the page of this wizard and nothing else: `https` on the expected dashboard (or a loopback address),
 * the path `/cli-auth`, no query and no credentials, and a fragment `#s=<43 base64url characters>`. Throws otherwise.
 */
export function checkBrowserUrl(url: string, panel: string): URL {
  let parsed: URL;
  let expected: URL;
  try {
    parsed = new URL(url);
    expected = new URL(panel);
  } catch {
    throw new BrowserUrlRefused('The address to open is not a valid URL.');
  }
  const loopback = LOOPBACK.has(parsed.hostname);
  const same = parsed.origin === expected.origin && parsed.protocol === 'https:';
  if (!same && !(loopback && (parsed.protocol === 'https:' || parsed.protocol === 'http:'))) {
    throw new BrowserUrlRefused('The wizard only opens https addresses of the Espresso Notify dashboard.');
  }
  if (parsed.username || parsed.password || parsed.search || parsed.pathname !== '/cli-auth' || !SESSION_FRAGMENT.test(parsed.hash)) {
    throw new BrowserUrlRefused('The address to open does not have the form <dashboard>/cli-auth#s=<session>.');
  }
  return parsed;
}

/** The folder of Windows from `SystemRoot` (any capitals) when it is a drive path such as `C:\\Windows`; else `C:\\Windows`. */
function windowsRoot(env: Env): string {
  const name = Object.keys(env).find((key) => key.toLowerCase() === 'systemroot');
  const value = name === undefined ? '' : String(env[name] ?? '').trim().replace(/\\+$/, '');
  return /^[A-Za-z]:\\/.test(value) && !/\.\.|["<>|*?\u0000-\u001f]/.test(value) ? value : 'C:\\Windows';
}

/**
 * The command that opens `url` in the browser of `platform`: `open` on macOS, `xdg-open` (`wslview` under WSL) on Linux,
 * `rundll32 url.dll,FileProtocolHandler` on Windows. The address is always one argument of the list. On Windows the program
 * is `<SystemRoot>\\System32\\rundll32.exe` by its full path, started in the system folder with the current folder left out of
 * the search for programs, so a `rundll32.exe` planted in the project is never the one that runs.
 */
export function openBrowserInvocation(url: string, platform: string, panel: string, env: Env = process.env): Invocation {
  const checked = checkBrowserUrl(url, panel).href;
  if (platform === 'darwin') return { file: 'open', args: [checked] };
  if (platform === 'win32') {
    const system = `${windowsRoot(env)}\\System32`;
    const kept = Object.fromEntries(Object.entries(env).filter(([name]) => name.toLowerCase() !== 'nodefaultcurrentdirectoryinexepath'));
    return { file: `${system}\\rundll32.exe`, args: ['url.dll,FileProtocolHandler', checked], env: { ...kept, NoDefaultCurrentDirectoryInExePath: '1' }, cwd: system };
  }
  const wsl = Boolean(env.WSL_DISTRO_NAME || env.WSL_INTEROP);
  return { file: wsl ? 'wslview' : 'xdg-open', args: [checked] };
}

/** True when a person can answer questions: both ends are a terminal and the run is not a CI job. */
export function isInteractive(io: Pick<Io, 'isTTY' | 'env'>): boolean {
  return io.isTTY && !isCi(io.env.CI);
}

/** `CI` set to anything but empty, `0` or `false`. */
export function isCi(value: string | undefined): boolean {
  return value !== undefined && value !== '' && value !== '0' && value.toLowerCase() !== 'false';
}

/** The real machine, with every field a test may replace. */
export function nodeIo(overrides: IoOverrides = {}): Io {
  const engine: EngineIo = nodeEngineIo();
  // A choice answers on one key in a terminal; Ctrl+C there is a key, so it is passed on as the signal, or leaves with 130.
  // The dropped question no longer holds the input, so a run whose listeners do not end it (the lock release) drains and
  // ends with 130 instead of 0; a listener that ends the run with its own code (the login race exits 1) keeps that code.
  const prompter = createPrompter({
    get input() {
      return process.stdin;
    },
    write: (text) => void process.stdout.write(text),
    interrupt: () => {
      if (process.listenerCount('SIGINT') === 0) return void process.exit(130);
      if (process.exitCode === undefined) process.exitCode = 130;
      process.emit('SIGINT');
    },
    trap: (restore) => {
      // Raw mode must not outlive the run: put it back on exit and on a stop signal, and leave if nobody else listens.
      // Count before `restore`, which removes this listener. Others listening (the lock release) end the run with 130 or 143
      // once the dropped question no longer holds the input, unless one of them ends it with its own code.
      const onSignal = (signal: 'SIGINT' | 'SIGTERM', code: number) => () => {
        const alone = process.listenerCount(signal) === 1;
        restore();
        if (alone) process.exit(code);
        else if (process.exitCode === undefined) process.exitCode = code;
      };
      const onTerm = onSignal('SIGTERM', 143);
      const onInt = onSignal('SIGINT', 130);
      process.on('exit', restore);
      process.on('SIGTERM', onTerm);
      process.on('SIGINT', onInt);
      return () => {
        process.off('exit', restore);
        process.off('SIGTERM', onTerm);
        process.off('SIGINT', onInt);
      };
    },
  });
  const base: Io = {
    ...engine,
    cwd: process.cwd(),
    env: process.env,
    isTTY: Boolean(process.stdin.isTTY && process.stdout.isTTY),
    out: (text) => void process.stdout.write(text),
    err: (text) => void process.stderr.write(text),
    spawn: nodeSpawn as unknown as SpawnFn,
    now: () => Date.now(),
    tmpdir: () => tmpdir(),
    homedir: () => homedir(),
    pid: process.pid,
    isAlive: (pid) => {
      try {
        process.kill(pid, 0);
        return true;
      } catch (error) {
        return (error as { code?: string }).code === 'EPERM';
      }
    },
    onInterrupt: (handler) => {
      process.on('SIGINT', handler);
      process.on('SIGTERM', handler);
      return () => {
        process.off('SIGINT', handler);
        process.off('SIGTERM', handler);
      };
    },
    onExit: (handler) => {
      process.on('exit', handler);
      return () => void process.off('exit', handler);
    },
    fetch: (...args) => fetch(...args),
    randomBytes: (size) => nodeRandomBytes(size),
    ask: prompter.ask,
    confirm: prompter.confirm,
    openBrowser: async () => false,
  };
  const merged: Io = { ...base, ...overrides };
  if (!overrides.openBrowser) {
    merged.openBrowser = (url, panel) =>
      new Promise((resolve) => {
        try {
          const invocation = openBrowserInvocation(url, merged.platform, panel, merged.env);
          const child = merged.spawn(invocation.file, invocation.args, {
            shell: false,
            windowsHide: true,
            stdio: ['ignore', 'pipe', 'pipe'],
            ...(invocation.env ? { env: invocation.env } : {}),
            ...(invocation.cwd ? { cwd: invocation.cwd } : {}),
          });
          child.on('error', () => resolve(false));
          child.on('close', (code) => resolve(code === 0));
        } catch {
          resolve(false);
        }
      });
  }
  return merged;
}
