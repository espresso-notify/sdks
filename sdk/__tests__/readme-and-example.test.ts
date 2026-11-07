/**
 * @jest-environment node
 *
 * sdk-setup-fixes (SSF-04.3, SSF-04.4): what the README of the SDK and the integration example say is true.
 */
import { existsSync, readFileSync } from 'fs';
import { join, resolve } from 'path';
import * as ts from 'typescript';

const SDK = resolve(__dirname, '..');
const EXAMPLE = resolve(SDK, '..', 'examples', 'react-native-integration.ts');

jest.setTimeout(60_000);

describe('the README of the SDK', () => {
  const readme = readFileSync(join(SDK, 'README.md'), 'utf8');

  it('points to the wizard package, not to a setup command of this package (setup-wizard-v2 SW2-12.4)', () => {
    expect(readme).toContain('npx @espresso-notify/wizard');
    expect(readme).not.toMatch(/react-native(@latest)? setup\n/);
    expect(readme).not.toContain('react-native@latest setup');
  });

  it('does not describe a wizard that ships inside this package', () => {
    expect(readme).not.toContain('espresso-notify:begin');
    expect(readme).not.toContain('.espresso-notify-backup');
    expect(readme).not.toContain('1 manual step left');
  });

  it('the package no longer ships a bin folder or a bin entry', () => {
    const manifest = JSON.parse(readFileSync(join(SDK, 'package.json'), 'utf8'));
    expect(manifest.bin).toBeUndefined();
    expect(manifest.files).not.toContain('bin');
    expect(existsSync(join(SDK, 'bin'))).toBe(false);
  });
});

describe('the README and SECURITY.md say what the private transport does and does not (SPT-66)', () => {
  const readme = readFileSync(join(SDK, 'README.md'), 'utf8');
  const security = readFileSync(join(SDK, 'SECURITY.md'), 'utf8');
  const section = readme.slice(readme.indexOf('## Private transport'), readme.indexOf('## Event Tracking'));

  it('has a section on the private transport that the table of contents links', () => {
    expect(readme).toContain('- [Private transport](#private-transport)');
    expect(readme).toContain('\n## Private transport\n');
    expect(section.length).toBeGreaterThan(500);
  });

  it('describes the option, the three values, the read-back and the error code', () => {
    for (const text of ['privateTransport', "'auto'", "'native'", "'js'", 'client.transportKind', 'capabilities().nativeTransport', 'NATIVE_TRANSPORT_UNAVAILABLE']) {
      expect(section).toContain(text);
    }
    expect(readme).toMatch(/\| `privateTransport` \| `'auto' \\\| 'native' \\\| 'js'` \|/);
    expect(readme).toMatch(/\| `NATIVE_TRANSPORT_UNAVAILABLE` \|/);
    expect(readme).toMatch(/\| `nativeTransport` \| `boolean` \|/);
    expect(readme).toMatch(/client\.transportKind\s+\/\/ 'native' \| 'js' \| 'custom'/);
  });

  it('says the fallback, the rebuild and the honest limits, as the limitations page does', () => {
    expect(section).toContain('not a security boundary');
    expect(section).toContain('Expo Go');
    expect(section).toContain('native build');
    for (const text of ['Charles, Proxyman or mitmproxy', 'native profiler', 'release build', 'exp.host', "tokenStrategy: 'device'", 'ignoreUrls', 'api\\.example\\.com']) {
      expect(section).toContain(text);
    }
  });

  it('does not claim more than that, and does not claim a device run', () => {
    expect(readme).not.toMatch(/invisible|hidden from everything|undetectable/i);
    expect(section).not.toMatch(/\bsecure\b/i);
    expect(section).not.toMatch(/verified on a (physical )?device|tested on a (physical )?device/i);
  });

  it('no longer says that the SDK needs no native module, or that its transport is only fetch', () => {
    expect(readme).not.toContain('No native HTTP module is required');
    expect(readme).not.toContain('Default: `FetchTransport`');
    expect(readme).not.toContain('(including those made by the SDK\'s `FetchTransport`)');
  });

  it('lists the option of the hook and the pinning of the native module', () => {
    expect(readme).toMatch(/\| `privateTransport` \| `'auto' \\\| 'native' \\\| 'js'` \| `'auto'` \|/);
    expect(readme).toContain('pins of the native module');
  });

  it('keeps internal names out of a published file', () => {
    for (const text of [readme, security]) {
      expect(text).not.toMatch(/\bSPT-\d+|sdk-private-transport|\.specs\/|\bT\d{2}\b/);
    }
  });

  it('SECURITY.md says it is not a security boundary and what stays visible', () => {
    expect(security).toContain('not a security boundary');
    for (const text of ['privateTransport', 'proxy', 'native profiler', 'release build']) {
      expect(security).toContain(text);
    }
  });
});

// The guard keeps the suite green in a copy of sdk/ without examples/ (a bare checkout of the package). Where examples/ exists,
// as in the monorepo and in the public mirror, the suite runs; scripts/test_publish_sdk_workflow.py fails if the guard skips there.
const describeIfExample = existsSync(EXAMPLE) ? describe : describe.skip;

// Only the monorepo has backend/go.mod. It is looked up from the directory jest runs in, not from the path of the example, so a
// wrong example path cannot hide itself: in the monorepo the example must exist and the guarded tests must run.
const inMonorepo = [process.cwd(), join(process.cwd(), '..')].some((dir) => existsSync(join(dir, 'backend', 'go.mod')));
let guardedTestsRan = false;

describeIfExample('examples/react-native-integration.ts (SSF-04.4)', () => {
  beforeAll(() => {
    guardedTestsRan = true;
  });

  it('compiles against the source of the SDK with no error, and uses externalId, not userId, in the hook options', () => {
    const options: ts.CompilerOptions = {
      noEmit: true,
      strict: true,
      skipLibCheck: true,
      esModuleInterop: true,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2020,
      module: ts.ModuleKind.CommonJS,
      moduleResolution: ts.ModuleResolutionKind.Node10,
      baseUrl: SDK,
      paths: {
        '@espresso-notify/react-native': ['src/index.ts'],
        '@espresso-notify/react-native/hooks': ['src/hooks.ts'],
      },
      types: ['node'],
    };
    const program = ts.createProgram([EXAMPLE], options);
    const own = ts.getPreEmitDiagnostics(program).filter((d) => d.file && resolve(d.file.fileName) === EXAMPLE);
    const text = own.map((d) => `TS${d.code}: ${ts.flattenDiagnosticMessageText(d.messageText, '\n')}`);

    expect(text).toEqual([]);
    const source = readFileSync(EXAMPLE, 'utf8');
    expect(source).toMatch(/externalId: userId/);
    expect(source).not.toMatch(/^\s+userId,$/m);
  });
});

describe('the example guard', () => {
  it('finds the example in the monorepo and runs the guarded tests there', () => {
    if (inMonorepo) {
      expect(existsSync(EXAMPLE)).toBe(true);
    }
    expect(guardedTestsRan).toBe(existsSync(EXAMPLE));
  });
});
