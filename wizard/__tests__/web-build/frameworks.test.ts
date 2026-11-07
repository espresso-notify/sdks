/**
 * @jest-environment node
 *
 * SWW-09.2, .3 and .6, SWW-03.11: the whole web flow on a new app of each framework, with the REAL package manager and the REAL
 * build of the framework. The text copies of the templates (fixtures/web) get their dependencies from the registry, the
 * package of `sdk-web` comes from a local tarball (a shim in front of `npm` points the package name at it), the wizard
 * runs with `--key`, then the app is type-checked and built and the worker has to be in the output at
 * `/push/espressonotify/espresso-notify-sw.js`. A second run writes nothing and `--undo` gives the tree back.
 *
 * It needs the network and a few GB of disk, so it only runs with `ESPRESSO_WEB_BUILD=1`; without it every case is skipped and the
 * report says so. `ESPRESSO_WEB_BUILD_ONLY=vite-react-ts,next-pages` narrows the list. Each app is removed when its case ends
 * (`ESPRESSO_WEB_BUILD_KEEP=1` keeps them).
 */
import { spawn as realSpawn, spawnSync } from 'child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path, { delimiter, join } from 'path';
import { run } from '../../src/run';
import { nodeIo } from '../../src/spawn';
import { WEB_FIXTURES, type WebTemplate } from '../helpers/web';

const ENABLED = process.env.ESPRESSO_WEB_BUILD === '1';
const ONLY = (process.env.ESPRESSO_WEB_BUILD_ONLY ?? '').split(',').filter(Boolean);
const REPO = path.resolve(__dirname, '..', '..', '..');
const KEY = 'pk_live_xxxxxxxxxxxx';
const ENDPOINTS = { api: 'https://api.example.test', panel: 'https://panel.example.test' };
const WORKER_URL = '/push/espressonotify/espresso-notify-sw.js';
const WORKER_REL = WORKER_URL.slice(1);

jest.setTimeout(30 * 60_000);

interface Case {
  template: WebTemplate;
  /** The package whose installed version the report names. */
  framework: string;
  /** Commands (file and arguments) run in the app before the build, after the flow. */
  check?: string[][];
  build: string[];
  /** Where the worker lands in the output of the build, from the app folder; `serve` means the framework serves `public/` itself. */
  out?: string;
  serve?: { start: string[]; port: number; path: string };
}

const CASES: Case[] = [
  { template: 'vite-react-ts', framework: 'vite', build: ['npm', 'run', 'build'], out: 'dist' },
  { template: 'vite-vanilla', framework: 'vite', build: ['npm', 'run', 'build'], out: 'dist' },
  { template: 'next-app', framework: 'next', check: [['npx', 'tsc', '--noEmit']], build: ['npm', 'run', 'build'], serve: { start: ['npx', 'next', 'start', '-p', '14501'], port: 14501, path: '/' } },
  { template: 'next-pages', framework: 'next', check: [['npx', 'tsc', '--noEmit']], build: ['npm', 'run', 'build'], serve: { start: ['npx', 'next', 'start', '-p', '14502'], port: 14502, path: '/' } },
  { template: 'cra', framework: 'react-scripts', check: [['npx', 'tsc', '--noEmit']], build: ['npm', 'run', 'build'], out: 'build' },
  { template: 'nuxt', framework: 'nuxt', build: ['npm', 'run', 'build'], out: '.output/public' },
  { template: 'sveltekit', framework: '@sveltejs/kit', check: [['npx', 'svelte-kit', 'sync']], build: ['npm', 'run', 'build'], out: '.svelte-kit/output/client' },
  { template: 'angular', framework: '@angular/core', build: ['npx', 'ng', 'build'], out: 'dist/angular-app/browser' },
];

const reportLines: string[] = [];
afterAll(() => {
  const text = ENABLED ? `web-build: ran ${reportLines.join(', ') || 'nothing'}` : 'web-build: SKIPPED (set ESPRESSO_WEB_BUILD=1)';
  process.stderr.write(`${text}\n`);
  if (process.env.ESPRESSO_WEB_BUILD_REPORT) writeFileSync(process.env.ESPRESSO_WEB_BUILD_REPORT, `${text}\n`, { flag: 'a' });
});

const describeIf = ENABLED ? describe : describe.skip;

describeIf('the web flow on a new app of each framework (SWW-09.2, .3)', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'wizard-web-build-'));
  const fakeBin = join(scratch, 'bin');
  let tarball = '';
  let env: NodeJS.ProcessEnv = {};

  beforeAll(() => {
    // The package of this repository as a tarball (no scripts: the prepack check wants the release placeholder).
    const pack = spawnSync('npm', ['pack', '--ignore-scripts', '--pack-destination', scratch, '--silent'], { cwd: join(REPO, 'sdk-web'), encoding: 'utf8' });
    if (pack.status !== 0) throw new Error(`npm pack failed: ${pack.stderr}`);
    tarball = join(scratch, pack.stdout.trim().split('\n').pop() as string);
    // The shim: every `npm` call that names the package gets the tarball instead, the rest goes to the real npm.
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
    env = { ...process.env, PATH: `${fakeBin}${delimiter}${process.env.PATH}`, CI: '1', NEXT_TELEMETRY_DISABLED: '1', NUXT_TELEMETRY_DISABLED: '1', NG_CLI_ANALYTICS: 'false', ADBLOCK: '1', DISABLE_ESLINT_PLUGIN: 'true' };
  });
  afterAll(() => {
    if (process.env.ESPRESSO_WEB_BUILD_KEEP !== '1') rmSync(scratch, { recursive: true, force: true });
  });

  const sh = (dir: string, command: string[], label: string): string => {
    const r = spawnSync(command[0], command.slice(1), { cwd: dir, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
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
        if (['node_modules', '.git', '.next', '.nuxt', '.output', '.svelte-kit', '.angular', 'dist', 'build'].includes(entry.name)) continue;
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

  const FLAGS = ['-i', 'web', '--key', KEY, '--yes', '--allow-dirty', '--origin', 'http://localhost:3000'];
  const MANIFEST = new Set(['package.json', 'package-lock.json']);

  const selected = CASES.filter((c) => ONLY.length === 0 || ONLY.includes(c.template));
  it.each(selected.map((c) => [c.template, c] as const))('%s', async (_name, c) => {
    const dir = join(scratch, c.template);
    cpSync(join(WEB_FIXTURES, c.template), dir, { recursive: true });
    sh(dir, ['npm', 'install', '--no-audit', '--no-fund', '--loglevel=error', '--legacy-peer-deps'], 'install of the template');
    const before = tree(dir, MANIFEST);

    // the flow, with the real package manager
    const first = await wizard(dir, FLAGS);
    // With `--key` nobody signed in, so the origins are the one step left by hand (exit 2); anything else is a failure.
    expect(first.code).toBe(2);
    expect(first.out).toMatch(/1 manual step\(s\) left/);
    expect(first.out).toMatch(/Allowed web origins: (http:\/\/localhost:\d+, )?http:\/\/localhost:3000/);
    expect(JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).dependencies['@espresso-notify/web']).toBeDefined();
    const worker = readdirWorker(dir);
    expect(worker).toBeDefined();

    // the second run: by reading only, no file is written (SWW-09.3)
    const applied = tree(dir, MANIFEST);
    const again = await wizard(dir, ['-i', 'web']);
    expect(again.code).toBe(0);
    expect(again.out).not.toMatch(/\bCreated\b|\bChanged\b|\bWrote\b/);
    expect(tree(dir, MANIFEST)).toEqual(applied);

    // --undo on a copy of the app as the flow left it (the build changes files of its own, such as next-env.d.ts): the tree
    // comes back as it was, the package manager's files left out
    const copy = join(scratch, `${c.template}-undo`);
    cpSync(dir, copy, { recursive: true, filter: (source) => path.basename(source) !== 'node_modules' });
    const undone = await wizard(copy, ['--undo', '--yes']);
    expect([0, 1]).toContain(undone.code);
    expect(tree(copy, MANIFEST)).toEqual(before);
    rmSync(copy, { recursive: true, force: true });

    // types and build
    for (const command of c.check ?? []) sh(dir, command, 'check');
    sh(dir, c.build, 'build');

    if (c.out) {
      const built = join(dir, c.out, WORKER_REL);
      expect(existsSync(built)).toBe(true);
      expect(readFileSync(built, 'utf8')).toContain('push');
    }
    if (c.serve) await served(dir, c.serve);

    const version = (JSON.parse(readFileSync(join(dir, 'node_modules', c.framework, 'package.json'), 'utf8')) as { version: string }).version;
    reportLines.push(`${c.template} (${c.framework} ${version})`);
  });

  function readdirWorker(dir: string): string | undefined {
    for (const base of ['public', 'static', '.']) {
      const file = join(dir, base, WORKER_REL);
      if (existsSync(file)) return file;
    }
    return undefined;
  }

  /** `next start`, then the page is rendered by Node (no `window`) and the worker is served. */
  async function served(dir: string, s: NonNullable<Case['serve']>): Promise<void> {
    const child = realSpawn(s.start[0], s.start.slice(1), { cwd: dir, env, stdio: 'ignore' });
    try {
      const base = `http://127.0.0.1:${s.port}`;
      let page: Response | undefined;
      for (let i = 0; i < 60 && !page; i += 1) {
        try {
          page = await fetch(base + s.path);
        } catch {
          await new Promise((resolve) => setTimeout(resolve, 1000));
        }
      }
      expect(page?.status).toBe(200);
      expect(await page?.text()).toMatch(/<html/i);
      const sw = await fetch(base + WORKER_URL);
      expect(sw.status).toBe(200);
      expect(await sw.text()).toContain('push');
    } finally {
      child.kill('SIGTERM');
    }
  }
});

if (!ENABLED) it('is skipped without ESPRESSO_WEB_BUILD=1', () => undefined);
