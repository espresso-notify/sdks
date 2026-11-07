import { spawnSync } from 'child_process';
import { createHash } from 'crypto';
import { mkdtempSync, readFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';

const root = path.join(__dirname, '..');
const PROD_API = 'https://api.espressonotify.com';
const PROD_PANEL = 'https://espressonotify.com';

const scratch: string[] = [];
function outDir(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'wizard-build-'));
  scratch.push(dir);
  return dir;
}
afterAll(() => scratch.forEach((d) => rmSync(d, { recursive: true, force: true })));

function build(out: string, env: Record<string, string>) {
  const clean: NodeJS.ProcessEnv = { ...process.env };
  delete clean.ESPRESSO_API_URL;
  delete clean.ESPRESSO_PANEL_URL;
  return spawnSync('node', ['build.mjs', '--out-dir', out], { cwd: root, env: { ...clean, ...env }, encoding: 'utf8' });
}
const sha = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');

describe('bundle (SW2-12.3)', () => {
  it('builds the same dist/wizard.js byte for byte twice in a row', () => {
    const a = outDir();
    const b = outDir();
    expect(build(a, { ESPRESSO_API_URL: PROD_API }).status).toBe(0);
    expect(build(b, { ESPRESSO_API_URL: PROD_API }).status).toBe(0);
    expect(sha(path.join(a, 'wizard.js'))).toBe(sha(path.join(b, 'wizard.js')));
  });

  it('injects both addresses, leaves no placeholder and carries the parser license notice', () => {
    const out = outDir();
    expect(build(out, { ESPRESSO_API_URL: PROD_API }).status).toBe(0);
    const code = readFileSync(path.join(out, 'wizard.js'), 'utf8');
    expect(code).not.toContain('__ESPRESSO_API_URL__');
    expect(code).not.toContain('__ESPRESSO_PANEL_URL__');
    expect(code).toContain(`"${PROD_API}"`);
    expect(code).toContain(`"${PROD_PANEL}"`);
    expect(code).toContain('Third-party notice: @babel/parser');
    expect(code).toContain('Permission is hereby granted, free of charge');
    expect(code.startsWith('#!/usr/bin/env node\n')).toBe(true);
  });

  it('runs on its own: --help exits 0', () => {
    const out = outDir();
    expect(build(out, { ESPRESSO_API_URL: PROD_API }).status).toBe(0);
    const run = spawnSync('node', [path.join(out, 'wizard.js'), '--help'], { encoding: 'utf8' });
    expect(run.status).toBe(0);
    expect(run.stdout).toContain('npx @espresso-notify/wizard');
  });

  it('records the production dashboard address as espressonotify.com (D-13)', () => {
    const out = outDir();
    expect(build(out, { ESPRESSO_API_URL: PROD_API }).status).toBe(0);
    expect(readFileSync(path.join(out, 'wizard.js'), 'utf8')).toMatch(/panel:[^\n]*"https:\/\/espressonotify\.com"/);
  });

  it('fails with a message when the API address is unknown and ESPRESSO_PANEL_URL is missing', () => {
    const out = outDir();
    const run = build(out, { ESPRESSO_API_URL: 'https://api.example.test' });
    expect(run.status).toBe(1);
    expect(run.stderr).toContain('ESPRESSO_PANEL_URL');
  });

  it('builds an unknown API address when ESPRESSO_PANEL_URL names the dashboard', () => {
    const out = outDir();
    const run = build(out, { ESPRESSO_API_URL: 'https://api.example.test', ESPRESSO_PANEL_URL: 'https://panel.example.test' });
    expect(run.status).toBe(0);
    const code = readFileSync(path.join(out, 'wizard.js'), 'utf8');
    expect(code).toContain('"https://api.example.test"');
    expect(code).toContain('"https://panel.example.test"');
  });

  it('fails without ESPRESSO_API_URL, and on an address that is not https (loopback http is allowed)', () => {
    expect(build(outDir(), {}).status).toBe(1);
    const bad = build(outDir(), { ESPRESSO_API_URL: 'http://api.example.test', ESPRESSO_PANEL_URL: 'https://panel.example.test' });
    expect(bad.status).toBe(1);
    expect(bad.stderr).toContain('https');
    const local = build(outDir(), { ESPRESSO_API_URL: 'http://localhost:8080', ESPRESSO_PANEL_URL: 'http://localhost:5173' });
    expect(local.status).toBe(0);
  });
});

describe('npm pack (SW2-12.1)', () => {
  it('lists only dist, README, LICENSE, NOTICE and package.json, in under 1 MB', () => {
    const run = spawnSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd: root, encoding: 'utf8' });
    expect(run.status).toBe(0);
    const [info] = JSON.parse(run.stdout);
    const files = (info.files as { path: string }[]).map((f) => f.path).sort();
    expect(files).toEqual(['LICENSE', 'NOTICE', 'README.md', 'dist/wizard.js', 'package.json']);
    expect(info.size).toBeLessThan(1024 * 1024);
  });
});
