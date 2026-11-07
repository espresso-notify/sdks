import { spawnSync } from 'child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { WIZARD_VERSION } from '../src/version';

const root = path.join(__dirname, '..');
const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
const sdkPkg = JSON.parse(readFileSync(path.join(root, '..', 'sdk', 'package.json'), 'utf8'));

// feature: platform.installer
describe('package.json of the wizard (SW2-12.1)', () => {
  it('is the scoped package at version 0.2.0 under Apache-2.0', () => {
    expect(pkg.name).toBe('@espresso-notify/wizard');
    expect(pkg.version).toBe('0.2.0');
    expect(pkg.license).toBe('Apache-2.0');
  });

  it('keeps the version constant equal to package.json', () => {
    expect(WIZARD_VERSION).toBe(pkg.version);
  });

  it('points bin at the single bundled file', () => {
    expect(Object.values(pkg.bin)).toEqual(['dist/wizard.js']);
  });

  it('has no runtime dependencies at all', () => {
    expect('dependencies' in pkg).toBe(false);
    expect('optionalDependencies' in pkg).toBe(false);
    expect('peerDependencies' in pkg).toBe(false);
  });

  it('states the Node floor', () => {
    expect(pkg.engines).toEqual({ node: '>=18.18' });
  });

  it('publishes only dist, README, LICENSE and NOTICE', () => {
    expect(pkg.files).toEqual(['dist', 'README.md', 'LICENSE', 'NOTICE']);
  });

  it('has repository, bugs and homepage as sdk/package.json, with directory wizard', () => {
    expect(pkg.repository).toEqual({ ...sdkPkg.repository, directory: 'wizard' });
    expect(pkg.bugs).toEqual(sdkPkg.bugs);
    expect(pkg.homepage).toBe(sdkPkg.homepage);
  });

  it('has author and contributors as the SDK, and keywords', () => {
    expect(pkg.author).toEqual(sdkPkg.author);
    expect(pkg.contributors).toEqual(sdkPkg.contributors);
    expect(Array.isArray(pkg.keywords)).toBe(true);
    expect(pkg.keywords).toEqual(expect.arrayContaining(['espresso-notify', 'push-notifications']));
    expect(pkg.publishConfig).toEqual(sdkPkg.publishConfig);
  });

  it('pins every build and test tool to an exact version', () => {
    for (const [name, range] of Object.entries(pkg.devDependencies as Record<string, string>)) {
      expect({ name, range }).toEqual({ name, range: expect.stringMatching(/^\d+\.\d+\.\d+$/) });
    }
  });

  it('ships the same LICENSE as the SDK and a NOTICE', () => {
    expect(readFileSync(path.join(root, 'LICENSE'), 'utf8')).toBe(readFileSync(path.join(root, '..', 'sdk', 'LICENSE'), 'utf8'));
    expect(existsSync(path.join(root, 'NOTICE'))).toBe(true);
    expect(readFileSync(path.join(root, 'NOTICE'), 'utf8')).toContain('Apache License');
    expect(existsSync(path.join(root, 'package-lock.json'))).toBe(true);
  });
});

// ---- zero runtime dependencies and the hosts the code may talk to (SWS-02) --------------------------------------------

const RUNTIME_FIELDS = ['dependencies', 'peerDependencies', 'optionalDependencies', 'bundledDependencies', 'bundleDependencies'];
/** The runtime dependency fields a package.json declares (none is allowed: the wizard ships one bundled file). */
const dependencyFields = (manifest: Record<string, unknown>): string[] => RUNTIME_FIELDS.filter((f) => f in manifest);

/** The modules a bundle loads: it is CommonJS, so `require("x")` and the dynamic `import("x")`. */
const loadedModules = (code: string): string[] =>
  [...code.matchAll(/\brequire\(\s*["']([^"']+)["']\s*\)|\bimport\(\s*["']([^"']+)["']\s*\)/g)].map((m) => m[1] ?? m[2]);
const outsideNode = (code: string): string[] => loadedModules(code).filter((m) => !m.startsWith('node:'));

/** Hosts a source may name: the address of the API and the dashboard, and the documentation pages the closing text links to. */
const ALLOWED_HOSTS = new Set([
  'api.espressonotify.com',
  'docs.espressonotify.com',
  'docs.expo.dev',
  'reactnative.dev',
  'console.firebase.google.com',
  'www.apple.com', // the DOCTYPE of a property list the wizard writes, never fetched
  'www.example.com', // the example in a prompt
  'localhost',
]);
const hostsIn = (text: string): string[] => [...text.matchAll(/https?:\/\/([A-Za-z0-9][A-Za-z0-9.-]*)/g)].map((m) => m[1]).filter((h) => h.includes('.') || h === 'localhost');
const foreignHosts = (text: string): string[] => [...new Set(hostsIn(text).filter((h) => !ALLOWED_HOSTS.has(h)))];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? sourceFiles(full) : full.endsWith('.ts') ? [full] : [];
  });
}

let builtBundle: { dir: string; code: string } | undefined;
function bundleCode(): string {
  if (!builtBundle) {
    const dir = mkdtempSync(path.join(tmpdir(), 'wizard-pkg-'));
    const env: NodeJS.ProcessEnv = { ...process.env, ESPRESSO_API_URL: 'https://api.espressonotify.com' };
    delete env.ESPRESSO_PANEL_URL;
    const built = spawnSync('node', ['build.mjs', '--out-dir', dir], { cwd: root, env, encoding: 'utf8' });
    if (built.status !== 0) throw new Error(`build failed: ${built.stderr}`);
    builtBundle = { dir, code: readFileSync(path.join(dir, 'wizard.js'), 'utf8') };
  }
  return builtBundle.code;
}
afterAll(() => {
  if (builtBundle) rmSync(builtBundle.dir, { recursive: true, force: true });
});

// feature: platform.installer
describe('zero runtime dependencies and network hosts (SWS-02)', () => {
  jest.setTimeout(60_000);

  it('the manifest declares no runtime dependency field', () => {
    expect(dependencyFields(pkg)).toEqual([]);
  });

  it('a copy of the manifest with dependencies, peer or optional dependencies fails the check', () => {
    for (const field of ['dependencies', 'peerDependencies', 'optionalDependencies']) {
      expect(dependencyFields({ ...pkg, [field]: { leftpad: '1.3.0' } })).toEqual([field]);
    }
  });

  it('the bundle loads only Node modules', () => {
    const code = bundleCode();
    const modules = loadedModules(code);
    expect(modules.length).toBeGreaterThan(0);
    expect(outsideNode(code)).toEqual([]);
  });

  it('a copy of the bundle with a require of a third-party module fails the check', () => {
    expect(outsideNode(`${bundleCode()}\nrequire("left-pad");`)).toEqual(['left-pad']);
    expect(outsideNode(`${bundleCode()}\nawait import("some-sdk");`)).toEqual(['some-sdk']);
  });

  it('wizard/src names no host other than the API, the documentation pages and the local development address', () => {
    for (const file of sourceFiles(path.join(root, 'src'))) {
      expect({ file: path.relative(root, file), hosts: foreignHosts(readFileSync(file, 'utf8')) }).toEqual({ file: path.relative(root, file), hosts: [] });
    }
  });

  it('a copy of a source with a URL of another host fails the check, documentation links in comments pass', () => {
    expect(foreignHosts('const x = "https://collector.example.org/v1";')).toEqual(['collector.example.org']);
    expect(foreignHosts('// see https://docs.expo.dev/app-signing and http://localhost:8081')).toEqual([]);
  });

  it('only the login talks to the network: no Node network module is imported and fetch is called in two places', () => {
    const netModule = /(?:from\s*|require\()\s*['"](?:node:)?(?:http|https|http2|net|tls|dgram|dns)['"]/;
    const fetchCalls: string[] = [];
    for (const file of sourceFiles(path.join(root, 'src'))) {
      const text = readFileSync(file, 'utf8');
      expect({ file: path.relative(root, file), net: netModule.test(text) }).toEqual({ file: path.relative(root, file), net: false });
      if (/\bfetch\(/.test(text.replace(/\/\/.*$/gm, ''))) fetchCalls.push(path.relative(root, file));
    }
    expect(fetchCalls.sort()).toEqual([path.join('src', 'login', 'network.ts'), path.join('src', 'spawn.ts')]);
  });
});

// feature: platform.installer
describe('SECURITY.md of the wizard (SWS-02)', () => {
  const security = readFileSync(path.join(root, 'SECURITY.md'), 'utf8');
  const readme = readFileSync(path.join(root, 'README.md'), 'utf8');
  // A path named in the text is in the mirror (wizard/..., .github/workflows/...) or, here in the monorepo, where the mirror gets it from.
  const exists = (rel: string): boolean =>
    existsSync(path.join(root, '..', rel)) || existsSync(path.join(root, '..', 'mirror-template', rel)) || existsSync(path.join(root, '..', 'scripts', path.basename(rel)));

  it('every statement is followed by a proof, and every file a proof names exists', () => {
    const statements = security.split('\n').filter((line) => /^- \*\*/.test(line));
    expect(statements.length).toBeGreaterThanOrEqual(8);
    const proofs = security.split('\n').filter((line) => /^\s+Proof: /.test(line));
    // The statements about the contents and the network each carry their own proof line; the two build jobs share one.
    expect(proofs.length).toBeGreaterThanOrEqual(7);
    const named = [...security.matchAll(/`((?:wizard\/__tests__\/[\w/.-]+\.test\.ts)|(?:\.github\/workflows\/[\w.-]+\.yml)|(?:\.\.\/scripts\/[\w.-]+\.mjs))`/g)].map((m) => m[1].replace(/^\.\.\//, ''));
    expect(named.length).toBeGreaterThan(4);
    for (const rel of named) expect({ rel, exists: exists(rel) }).toEqual({ rel, exists: true });
  });

  it('every test case it quotes exists in the file it points at', () => {
    const quoted: Array<[string, string]> = [
      ['package.test.ts', 'the manifest declares no runtime dependency field'],
      ['package.test.ts', 'the bundle loads only Node modules'],
      ['privacy/privacy.test.ts', 'no telemetry host or client in the source or in dist/wizard.js'],
      ['privacy/privacy.test.ts', 'every spawn call passes shell: false'],
      ['privacy/privacy.test.ts', 'no sentinel value in the output'],
    ];
    for (const [file, title] of quoted) {
      expect(security).toContain(title.split(',')[0]);
      expect({ file, found: readFileSync(path.join(root, '__tests__', file), 'utf8').includes(title) }).toEqual({ file, found: true });
    }
  });

  it('says the package is published, as the README does, and keeps internal names and paths out', () => {
    expect(security).toContain('is published on npm');
    expect(security).not.toContain('not published');
    expect(readme).toContain('The package is published on npm');
    expect(readme).not.toContain('not published');
    expect(readme).toContain('SECURITY.md');
    for (const text of [security, readme]) {
      expect(text).not.toMatch(/\bv2\b|setup-wizard-v2|\.specs|backend\/|frontend\/|AD-\d|D-\d{2,}|\/opt\/|\/etc\//);
    }
  });
});
