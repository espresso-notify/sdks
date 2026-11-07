/**
 * SWF-11.3, .4 and .6: the shared body of the build proofs of the web frameworks. Each case creates a FRESH app with the pinned
 * official command recorded in `fixtures/web/lock.json` (never `latest`), installs it with the real package manager, runs the
 * wizard in process with `--key`, checks that a second run writes nothing and that `--undo` gives the tree back, then type-checks
 * and builds with the real tool of the framework and looks for the worker in the output. The package of `sdk-web` comes from a
 * local tarball (a shim in front of `npm` points the package name at it); nothing is published and no development server runs.
 *
 * It needs the network and a few GB of disk, so it only runs with `ESPRESSO_WEB_BUILD=1`; without it every case is skipped and the
 * report says so. `ESPRESSO_WEB_BUILD_ONLY=a,b` narrows the list, `ESPRESSO_WEB_BUILD_FIXTURE=1` copies the text fixture instead of
 * running the creator, `ESPRESSO_WEB_BUILD_KEEP=1` keeps the apps. Each app is removed when its case ends.
 */
import { spawn as realSpawn, spawnSync } from 'child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path, { delimiter, join } from 'path';
import { run } from '../../src/run';
import { nodeIo } from '../../src/spawn';
import { WEB_FIXTURES } from '../helpers/web';

export const ENABLED = process.env.ESPRESSO_WEB_BUILD === '1';
const ONLY = (process.env.ESPRESSO_WEB_BUILD_ONLY ?? '').split(',').filter(Boolean);
const FROM_FIXTURE = process.env.ESPRESSO_WEB_BUILD_FIXTURE === '1';
const REPO = path.resolve(__dirname, '..', '..', '..');
const KEY = 'pk_live_xxxxxxxxxxxx';
const ENDPOINTS = { api: 'https://api.example.test', panel: 'https://panel.example.test' };
export const WORKER_URL = '/push/espressonotify/espresso-notify-sw.js';
export const WORKER_REL = WORKER_URL.slice(1);
/** Ports no proof may open (the owner's own services). */
export const FORBIDDEN_PORTS = [5173, 8080, 8081, 3100];

export interface BuildCase {
  /** A name of `fixtures/web/lock.json`: its pinned command makes the app, its folder is the fallback. */
  fixture: string;
  /** Another pinned creator (exact versions only) when the lock has none for the version the case needs. */
  command?: string;
  /** The criteria of the spec this case proves, named in the title of the test (for example `SWF-04.5`). */
  criteria?: string;
  /** The label of the report (defaults to the fixture). */
  label?: string;
  /** The package whose installed version the report names. */
  framework: string;
  /** Commands run in the app before the build, after the flow. */
  check?: string[][];
  build: string[];
  /** Folders of the output (from the app) where the worker must be; empty when the worker is not part of the proof. */
  out: string[];
  /** Folder of the app where the wizard puts the worker. */
  workerSource?: string;
  /** Extra flags for the wizard. */
  flags?: string[];
  /** Rewrites the fresh app before the wizard (Astro output server, for instance). */
  prepare?: (dir: string) => void;
  /** Runs in the app right after the install and before the tree is recorded (a creator step that needs the dependencies). */
  afterInstall?: (dir: string, sh: (dir: string, command: string[], label: string) => string) => void;
  /** Extra checks on the built app, after the generic ones. */
  after?: (dir: string, context: { sh: (dir: string, command: string[], label: string) => string; flowOutput: string }) => void | Promise<void>;
  /** The exit code of the first run (2 = the origins left as a manual step). */
  exit?: number;
  /** The exit code of the second run (2 when a manual step stays open, such as a public folder that is not served at the root). */
  againExit?: number;
  /** What the first run must print besides the origins (a manual step the proof expects). */
  flowMatch?: RegExp;
}

interface LockEntry {
  name: string;
  command: string | null;
}

export function lockCommand(name: string): string {
  const lock = JSON.parse(readFileSync(join(WEB_FIXTURES, 'lock.json'), 'utf8')) as { fixtures: LockEntry[] };
  const entry = lock.fixtures.find((f) => f.name === name);
  if (!entry?.command) throw new Error(`no pinned command for ${name} in lock.json`);
  return entry.command;
}

const reportLines: string[] = [];

export function defineBuildProofs(title: string, cases: BuildCase[]): void {
  jest.setTimeout(30 * 60_000);

  afterAll(() => {
    const text = ENABLED ? `web-build (${title}): ran ${reportLines.join(', ') || 'nothing'}` : `web-build (${title}): SKIPPED (set ESPRESSO_WEB_BUILD=1)`;
    process.stderr.write(`${text}\n`);
    if (process.env.ESPRESSO_WEB_BUILD_REPORT) writeFileSync(process.env.ESPRESSO_WEB_BUILD_REPORT, `${text}\n`, { flag: 'a' });
  });

  const describeIf = ENABLED ? describe : describe.skip;

  describeIf(`${title}: the web flow on a new app (SWF-11.3, .4)`, () => {
    let scratch = '';
    let fakeBin = '';
    let tarball = '';
    let env: NodeJS.ProcessEnv = {};

    beforeAll(() => {
      scratch = mkdtempSync(join(tmpdir(), 'wizard-web-build-'));
      fakeBin = join(scratch, 'bin');
      const pack = spawnSync('npm', ['pack', '--ignore-scripts', '--pack-destination', scratch, '--silent'], { cwd: join(REPO, 'sdk-web'), encoding: 'utf8' });
      if (pack.status !== 0) throw new Error(`npm pack failed: ${pack.stderr}`);
      tarball = join(scratch, pack.stdout.trim().split('\n').pop() as string);
      mkdirSync(fakeBin);
      const real = spawnSync('which', ['npm'], { encoding: 'utf8' }).stdout.trim();
      writeFileSync(
        join(fakeBin, 'npm.js'),
        `const { spawnSync } = require('child_process');
const args = process.argv.slice(2).map((a) => (/^@espresso-notify\\/web(@|$)/.test(a) ? ${JSON.stringify(tarball)} : a));
const r = spawnSync(${JSON.stringify(real)}, args, { stdio: 'inherit' });
process.exit(r.status ?? 1);
`,
      );
      writeFileSync(join(fakeBin, 'npm'), `#!/bin/sh\nexec "${process.execPath}" "${join(fakeBin, 'npm.js')}" "$@"\n`);
      chmodSync(join(fakeBin, 'npm'), 0o755);
      env = { ...process.env, PATH: `${fakeBin}${delimiter}${process.env.PATH}`, CI: '1', NEXT_TELEMETRY_DISABLED: '1', NUXT_TELEMETRY_DISABLED: '1', NG_CLI_ANALYTICS: 'false', ASTRO_TELEMETRY_DISABLED: '1', ADBLOCK: '1', DISABLE_ESLINT_PLUGIN: 'true' };
    });
    afterAll(() => {
      if (scratch && process.env.ESPRESSO_WEB_BUILD_KEEP !== '1') rmSync(scratch, { recursive: true, force: true });
    });

    const sh = (dir: string, command: string[], label: string): string => {
      const r = spawnSync(command[0], command.slice(1), { cwd: dir, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, input: '' });
      if (r.status !== 0) throw new Error(`${label} failed (${command.join(' ')}):\n${(r.stdout ?? '').slice(-3000)}\n${(r.stderr ?? '').slice(-3000)}`);
      return `${r.stdout}${r.stderr}`;
    };

    async function wizard(dir: string, argv: string[]): Promise<{ code: number; out: string }> {
      const out: string[] = [];
      const io = nodeIo({
        cwd: dir,
        env,
        isTTY: false,
        out: (t) => void out.push(t),
        err: (t) => void out.push(t),
        tmpdir: () => scratch,
        spawn: ((file: string, args: string[], options: object) => realSpawn(file, args, { ...options, stdio: 'ignore', env })) as never,
      });
      const code = await run(argv, io, { endpoints: ENDPOINTS });
      return { code, out: out.join('') };
    }

    /** Every file of the app with its bytes (node_modules, build output and caches left out). */
    function tree(dir: string, skip: Set<string>): Record<string, string> {
      const result: Record<string, string> = {};
      const walk = (current: string): void => {
        for (const entry of readdirSync(current, { withFileTypes: true })) {
          if (['node_modules', '.git', '.next', '.nuxt', '.output', '.svelte-kit', '.angular', '.astro', '.react-router', '.cache', 'dist', 'build'].includes(entry.name)) continue;
          const full = join(current, entry.name);
          if (entry.isDirectory()) {
            result[`${path.relative(dir, full)}/`] = 'dir';
            walk(full);
          } else if (!skip.has(path.relative(dir, full))) result[path.relative(dir, full)] = readFileSync(full).toString('base64');
        }
      };
      walk(dir);
      return result;
    }

    /** Makes the app: the pinned creator in a clean folder (the folder it makes is `app`), or the text fixture. */
    function make(c: BuildCase, label: string): string {
      const home = join(scratch, label);
      mkdirSync(home);
      const dir = join(home, 'app');
      if (FROM_FIXTURE) {
        cpSync(join(WEB_FIXTURES, c.fixture), dir, { recursive: true });
        return dir;
      }
      const command = c.command ?? lockCommand(c.fixture);
      const made = spawnSync('sh', ['-c', command], { cwd: home, env, encoding: 'utf8', input: '', maxBuffer: 64 * 1024 * 1024 });
      if (made.status !== 0 || !existsSync(dir)) throw new Error(`the pinned creator failed (${command}):\n${made.stdout.slice(-2000)}\n${made.stderr.slice(-2000)}`);
      // Some creators ship the lock file of another package manager; the proof installs with npm, so those are removed.
      for (const foreign of ['pnpm-lock.yaml', 'yarn.lock', 'bun.lock', 'bun.lockb']) rmSync(join(dir, foreign), { force: true });
      return dir;
    }

    const FLAGS = ['--key', KEY, '--yes', '--allow-dirty', '--origin', 'http://localhost:3000'];
    const MANIFEST = new Set(['package.json', 'package-lock.json']);

    const selected = cases.filter((c) => ONLY.length === 0 || ONLY.includes(c.label ?? c.fixture));
    it.each(selected.map((c) => [`${c.label ?? c.fixture}${c.criteria ? ` (${c.criteria})` : ''}`, c] as const))('%s', async (label, c) => {
      const dir = make(c, label);
      c.prepare?.(dir);
      sh(dir, ['npm', 'install', '--no-audit', '--no-fund', '--loglevel=error', '--legacy-peer-deps'], 'install of the new app');
      c.afterInstall?.(dir, sh);
      const before = tree(dir, MANIFEST);

      const first = await wizard(dir, ['-i', 'web', ...FLAGS, ...(c.flags ?? [])]);
      if (first.code !== (c.exit ?? 2)) throw new Error(`the first run exited ${first.code}:\n${first.out}`);
      expect(first.out).toMatch(/Allowed web origins: (http:\/\/localhost:\d+, )?http:\/\/localhost:3000/);
      if (c.flowMatch) expect(first.out).toMatch(c.flowMatch);
      expect(JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).dependencies['@espresso-notify/web']).toBeDefined();
      if (c.out.length) expect(existsSync(join(dir, c.workerSource ?? 'public', WORKER_REL))).toBe(true);

      // the second run: by reading only, no file is written
      const applied = tree(dir, MANIFEST);
      const again = await wizard(dir, ['-i', 'web', ...(c.flags ?? [])]);
      expect(again.code).toBe(c.againExit ?? 0);
      expect(again.out).not.toMatch(/\bCreated\b|\bChanged\b|\bWrote\b/);
      expect(tree(dir, MANIFEST)).toEqual(applied);

      // --undo on a copy of the app as the flow left it: the tree comes back as it was
      const copy = join(scratch, `${label}-undo`);
      cpSync(dir, copy, { recursive: true, filter: (source) => path.basename(source) !== 'node_modules' });
      const undone = await wizard(copy, ['--undo', '--yes']);
      expect([0, 1]).toContain(undone.code);
      expect(tree(copy, MANIFEST)).toEqual(before);
      rmSync(copy, { recursive: true, force: true });

      for (const command of c.check ?? []) sh(dir, command, 'check');
      sh(dir, c.build, 'build');

      if (c.out.length) {
        const found = c.out.map((o) => join(dir, o, WORKER_REL)).find((f) => existsSync(f));
        expect(found).toBeDefined();
        expect(readFileSync(found as string, 'utf8')).toContain('push');
      }
      await c.after?.(dir, { sh, flowOutput: first.out });

      const manifest = join(dir, 'node_modules', c.framework, 'package.json');
      const version = existsSync(manifest) ? (JSON.parse(readFileSync(manifest, 'utf8')) as { version: string }).version : '?';
      reportLines.push(`${label} (${c.framework} ${version})`);
      if (process.env.ESPRESSO_WEB_BUILD_KEEP !== '1') rmSync(dir, { recursive: true, force: true });
    });
  });

  if (!ENABLED) it('is skipped without ESPRESSO_WEB_BUILD=1', () => undefined);
}

/** Every file below `dir` whose text matches, as relative paths (build output only; node_modules left out). */
export function grepTree(dir: string, test: (text: string, file: string) => boolean, extensions = ['.html', '.js', '.mjs', '.cjs']): string[] {
  const hits: string[] = [];
  const walk = (current: string): void => {
    if (!existsSync(current)) return;
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (entry.name === 'node_modules') continue;
      const full = join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (extensions.includes(path.extname(entry.name)) && statSync(full).size < 8_000_000 && test(readFileSync(full, 'utf8'), full)) hits.push(path.relative(dir, full));
    }
  };
  walk(dir);
  return hits;
}
