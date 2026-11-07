import { spawnSync } from 'child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';

const root = path.join(__dirname, '..');
const SCRIPT = path.join(root, '..', 'scripts', 'gen-wizard-sbom.mjs');
const scratch: string[] = [];

function copyOfPackage(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'wizard-sbom-'));
  scratch.push(dir);
  for (const name of ['package.json', 'package-lock.json']) cpSync(path.join(root, name), path.join(dir, name));
  return dir;
}
afterAll(() => scratch.forEach((d) => rmSync(d, { recursive: true, force: true })));

const run = (...args: string[]) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });

// feature: platform.installer
describe('CycloneDX bill of materials of the wizard (SWS-02)', () => {
  it('lists the package and @babel/parser 7.29.9 with license MIT and the hash of the lock', () => {
    const out = run(root);
    expect(out.status).toBe(0);
    const bom = JSON.parse(out.stdout);
    const lock = JSON.parse(readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
    expect(bom.bomFormat).toBe('CycloneDX');
    expect(bom.specVersion).toBe('1.5');
    expect(bom.metadata.component).toMatchObject({ name: '@espresso-notify/wizard', version: '0.2.0' });
    expect(bom.components).toHaveLength(1);
    const parser = bom.components[0];
    expect(parser).toMatchObject({ name: '@babel/parser', version: '7.29.9', licenses: [{ license: { id: 'MIT' } }] });
    const integrity: string = lock.packages['node_modules/@babel/parser'].integrity;
    expect(parser.hashes).toEqual([{ alg: 'SHA-512', content: Buffer.from(integrity.slice('sha512-'.length), 'base64').toString('hex') }]);
  });

  it('is identical byte by byte in two runs', () => {
    expect(run(root).stdout).toBe(run(root).stdout);
  });

  it('writes the same bytes to --out as to standard output', () => {
    const dir = copyOfPackage();
    const file = path.join(dir, 'bom.json');
    expect(run(root, '--out', file).status).toBe(0);
    expect(readFileSync(file, 'utf8')).toBe(run(root).stdout);
  });

  it('--check passes on the real package and on its own bill', () => {
    const dir = copyOfPackage();
    const file = path.join(dir, 'bom.json');
    writeFileSync(file, run(root).stdout);
    expect(run('--check', dir).status).toBe(0);
    const checked = run('--check', dir, '--sbom', file);
    expect(checked.stderr).toBe('');
    expect(checked.status).toBe(0);
  });

  it('--check fails when the bill holds a component that is not in the lock', () => {
    const dir = copyOfPackage();
    const bom = JSON.parse(run(root).stdout);
    bom.components.push({ type: 'library', name: 'left-pad', version: '1.3.0', licenses: [{ license: { id: 'MIT' } }] });
    const file = path.join(dir, 'bom.json');
    writeFileSync(file, JSON.stringify(bom));
    const checked = run('--check', dir, '--sbom', file);
    expect(checked.status).toBe(1);
    expect(checked.stderr).toContain('left-pad');
  });

  it('--check fails when @babel/parser is removed from the bill', () => {
    const dir = copyOfPackage();
    const bom = JSON.parse(run(root).stdout);
    bom.components = [];
    const file = path.join(dir, 'bom.json');
    writeFileSync(file, JSON.stringify(bom));
    const checked = run('--check', dir, '--sbom', file);
    expect(checked.status).toBe(1);
    expect(checked.stderr).toContain('@babel/parser');
  });

  it('--check fails when the lock no longer holds the pinned @babel/parser', () => {
    const dir = copyOfPackage();
    const lockFile = path.join(dir, 'package-lock.json');
    const lock = JSON.parse(readFileSync(lockFile, 'utf8'));
    lock.packages['node_modules/@babel/parser'].version = '7.0.0';
    writeFileSync(lockFile, JSON.stringify(lock));
    const checked = run('--check', dir);
    expect(checked.status).toBe(1);
    expect(checked.stderr).toContain('7.0.0');
  });

  it('keeps the script free of dependencies: only Node modules are imported', () => {
    const src = readFileSync(SCRIPT, 'utf8');
    const imports = [...src.matchAll(/from '([^']+)'/g)].map((m) => m[1]);
    expect(imports.length).toBeGreaterThan(0);
    for (const spec of imports) expect(spec).toMatch(/^node:/);
  });
});
