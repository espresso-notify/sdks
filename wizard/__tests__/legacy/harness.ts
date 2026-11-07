/**
 * The way the legacy cases of the `setup` command reach the new wizard: a project folder on disk, a fake `spawn`, and the
 * arguments of the new command. The cases keep the fixtures and the question they ask; only what the flow of SW2 replaces
 * is different (see PORTING.md).
 *
 * The identity of the app (bundle id, application id, EAS project id) is a manual step of the new command when it is missing
 * (SW2-04.3, SW2-04.4, asserted in `expo/app-identity.test.ts`). The legacy fixtures written as text have none and the cases
 * are about the Expo config, so the harness takes those three steps out of what it returns: `out` has no line for them and
 * no count of them (and the closing is "Done." or "Nothing to change." when they were the only ones), `manual` lists the
 * other steps, and `exit` is 0 when they were the only ones left. `code` and `raw`
 * are what the command really returned.
 *
 * What the harness adds to every argument list, because the new command asks for it and the old one did not:
 * `--allow-dirty` (no git repository in a scratch folder), `--skip-code` (the legacy cases are about the Expo config, the
 * code edit has its own suites) and a public key (`--key`) unless the case passes its own or runs with `--dry-run`.
 */
import { EventEmitter } from 'events';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { run as wizardRun } from '../../src/run';
import { nodeIo, type Io } from '../../src/spawn';

export const PLUGIN = '@espresso-notify/react-native';
export const KEY = 'pk_live_xxxxxxxxxxxx';
export const INSTALL_ARGS = [
  'expo', 'install', PLUGIN, 'expo-notifications', 'expo-constants', 'expo-device', 'expo-application', 'expo-localization',
  'expo-secure-store',
];
export const ALL_DEPS = {
  expo: '~57.0.26', [PLUGIN]: '^0.2.0', 'expo-notifications': '~57.0.21', 'expo-constants': '~57.0.0',
  'expo-device': '~57.0.2', 'expo-application': '~57.0.3', 'expo-localization': '~57.0.2', 'expo-secure-store': '~15.0.0',
};

const dirs: string[] = [];
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

export type Files = Record<string, string | object>;

const JSON_CONFIGS = /^app\.config\.json$|^app\.json$/i;

/**
 * The new command asks for the identity of the app (bundle id, application id, EAS project id) and the legacy fixtures had
 * none, so a fixture that is an object gets them added when it has no value of its own. A fixture written as text is kept
 * byte for byte: the cases that hold exact bytes expect the identity as the manual step it is (exit 2).
 */
function withIdentity(config: object): object {
  const copy = JSON.parse(JSON.stringify(config)) as Record<string, any>;
  const target = copy.expo && typeof copy.expo === 'object' && !Array.isArray(copy.expo) ? copy.expo : copy;
  if (Array.isArray(copy) || copy === null) return config;
  target.ios = { bundleIdentifier: 'com.example.app', ...(target.ios ?? {}) };
  target.android = { package: 'com.example.app', ...(target.android ?? {}) };
  target.extra = { ...(target.extra ?? {}), eas: { projectId: 'abc-123', ...(target.extra?.eas ?? {}) } };
  return copy;
}

/** A project folder with the given files (objects are written as JSON, 2 spaces, trailing newline). */
export function project(files: Files): string {
  const dir = mkdtempSync(join(tmpdir(), 'espresso-wizard-'));
  dirs.push(dir);
  for (const [name, content] of Object.entries(files)) {
    const file = join(dir, name);
    mkdirSync(join(file, '..'), { recursive: true });
    const value = typeof content === 'string' || !JSON_CONFIGS.test(name) || Array.isArray(content) ? content : withIdentity(content);
    writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value, null, 2) + '\n');
  }
  return dir;
}

/** A scratch folder that is removed after the suite. */
export function scratchFolder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'espresso-wizard-'));
  dirs.push(dir);
  return dir;
}

/** The identity the new command asks for; the legacy fixtures had none and the old command did not ask. */
export const IDENTITY = { ios: { bundleIdentifier: 'com.example.app' }, android: { package: 'com.example.app' } };

export const expoApp = (extra: Files = {}, deps: Record<string, string> = { expo: '~57.0.26' }): Files => ({
  'package.json': { name: 'app', dependencies: deps },
  'app.json': { expo: { name: 'App', slug: 'app', ...IDENTITY, extra: { eas: { projectId: 'abc-123' } } } },
  ...extra,
});

export interface RunOptions {
  closeCode?: number;
  closeCodes?: number[];
  spawnError?: Error;
  tty?: boolean;
  platform?: string;
  env?: Record<string, string | undefined>;
  onInstall?: () => void;
  fs?: Io['fs'];
  path?: Io['path'];
  /** Answers to the questions the wizard asks, in order (`yes`, `no` or the text of `ask`). */
  answers?: string[];
}

export async function run(argv: string[], cwd: string, opts: RunOptions = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const spawn = jest.fn((_cmd: string, _args: string[], _options: any) => {
    const child: any = new EventEmitter();
    setImmediate(() => {
      if (opts.spawnError) return child.emit('error', opts.spawnError);
      opts.onInstall?.();
      // `closeCodes[n]` is the exit code of the n-th run of the fake `expo install` (the last one repeats)
      const codes = opts.closeCodes;
      const nth = spawn.mock.calls.length - 1;
      return child.emit('close', codes ? codes[Math.min(nth, codes.length - 1)] : opts.closeCode ?? 0);
    });
    return child;
  });
  const args = argv.filter((a) => a !== 'setup');
  const own = args.some((a) => a === '--key' || a.startsWith('--key='));
  const extra = ['--allow-dirty', '--skip-code', ...(own || args.includes('--dry-run') || args.includes('--help') ? [] : ['--key', KEY])];
  const answers = [...(opts.answers ?? [])];
  const scratch = scratchFolder();
  const io = nodeIo({
    cwd,
    env: opts.env ?? {},
    isTTY: opts.tty ?? false,
    platform: opts.platform ?? 'linux',
    out: (t) => void out.push(t),
    err: (t) => void err.push(t),
    spawn: spawn as never,
    tmpdir: () => scratch,
    ask: async () => answers.shift() ?? '',
    confirm: async () => {
      const a = answers.shift() ?? 'yes';
      return a === 'no' || a === 'n' ? 'no' : 'yes';
    },
    ...(opts.fs ? { fs: opts.fs } : {}),
    ...(opts.path ? { path: opts.path } : {}),
  });
  const code: number = await wizardRun([...extra, ...args], io, { endpoints: { api: 'https://api.example.test', panel: 'https://panel.example.test' } });
  const cleaned = normalize(code, out.join(''));
  return { code, ...cleaned, err: err.join(''), all: cleaned.out + err.join(''), full: cleaned.raw + err.join(''), spawn };
}

export const read = (dir: string, name: string) => readFileSync(join(dir, name), 'utf8');

/** Every file under `dir` with its content, to prove that nothing changed. */
export function snapshot(dir: string): Record<string, string> {
  const result: Record<string, string> = {};
  const walk = (current: string) => {
    for (const name of readdirSync(current)) {
      const full = join(current, name);
      if (statSync(full).isDirectory()) walk(full);
      else result[full.slice(dir.length)] = readFileSync(full, 'utf8');
    }
  };
  walk(dir);
  return result;
}

/** What a real `npm install` leaves behind: every package of the wizard in package.json. */
export const installEverything = (dir: string) => () =>
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'app', dependencies: ALL_DEPS }, null, 2) + '\n');

/** What the harness returns of a run: `out` without the snippet and the identity steps, `manual`, `exit`. See the top of the file. */
export function normalize(code: number, raw: string) {
  // The snippet that `--skip-code` prints names the SDK; the cases are about the Expo config, so it is kept out of `out`.
  let text = raw.replace(/ {6}Render this once at the root[\s\S]*?\n {8}}\n\n/, '');
  const identity = /^- (?:ios\.bundleIdentifier|android\.package|EAS project): .*\n/gm;
  const dropped = (text.match(identity) ?? []).length;
  text = text.replace(identity, '');
  const counted = /^(\d+) manual step\(s\) left\n/m.exec(text);
  const left = counted ? Number(counted[1]) - dropped : 0;
  if (counted) {
    // With no step left the closing is the one of a run without identity steps: "Done." when something was written.
    const closing = /^ {6}(?:Added|Created) /m.test(text) ? 'Done.\n' : 'Nothing to change.\n';
    text = left > 0 ? text.replace(counted[0], `${left} manual step(s) left\n`) : text.replace(counted[0], closing);
  }
  const manual = counted ? [...text.matchAll(/^- \S.*$/gm)].map((m) => m[0]) : [];
  const exit = code === 2 && counted && left === 0 ? 0 : code;
  return { exit, out: text, raw, manual };
}
