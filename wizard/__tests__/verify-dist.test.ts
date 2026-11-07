import { spawnSync } from 'child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';

jest.setTimeout(120_000);

const root = path.join(__dirname, '..');
const SCRIPT = path.join(root, '..', 'scripts', 'verify-dist.mjs');
const scratch: string[] = [];

/** A copy of the package that the script may damage: sources and the tracked dist, with the real node_modules linked in. */
function copyOfPackage(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'wizard-verify-'));
  scratch.push(dir);
  for (const name of ['src', 'dist', 'build.mjs', 'package.json', 'tsconfig.json']) {
    cpSync(path.join(root, name), path.join(dir, name), { recursive: true });
  }
  symlinkSync(path.join(root, 'node_modules'), path.join(dir, 'node_modules'));
  return dir;
}
afterAll(() => scratch.forEach((d) => rmSync(d, { recursive: true, force: true })));

function verify(dir: string) {
  return spawnSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8' });
}

describe('verify:dist for the wizard (SW2-12.3)', () => {
  it('passes on the tracked dist', () => {
    const run = verify(copyOfPackage());
    expect(run.stderr).toBe('');
    expect(run.status).toBe(0);
    expect(run.stdout).toContain('dist matches the rebuilt output');
  });

  it('fails and names dist/wizard.js when one byte of it changes', () => {
    const dir = copyOfPackage();
    const file = path.join(dir, 'dist', 'wizard.js');
    writeFileSync(file, readFileSync(file, 'utf8').replace('Usage:', 'Usagf:'));
    const run = verify(dir);
    expect(run.status).toBe(1);
    expect(run.stderr).toContain('DIFFERS   wizard.js');
  });

  it.each(['esbuild', '@babel/parser', 'typescript'])('fails when %s is pinned with a ^ range', (tool) => {
    const dir = copyOfPackage();
    const file = path.join(dir, 'package.json');
    const pkg = JSON.parse(readFileSync(file, 'utf8'));
    pkg.devDependencies[tool] = `^${pkg.devDependencies[tool]}`;
    writeFileSync(file, JSON.stringify(pkg, null, 2));
    const run = verify(dir);
    expect(run.status).toBe(1);
    expect(run.stderr).toContain(`${tool} is "^`);
  });

  it('lists exactly the three tools that decide the bytes of dist', () => {
    const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
    expect(pkg.verifyDist.pinnedTools).toEqual(['typescript', 'esbuild', '@babel/parser']);
  });
});
