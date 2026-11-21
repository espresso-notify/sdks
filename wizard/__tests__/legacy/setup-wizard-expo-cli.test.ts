/**
 * @jest-environment node
 *
 * Ported case by case from `sdk/__tests__/setup-wizard-expo-cli.test.ts`: the wizard against the REAL `npx expo install`, not a
 * fake `spawn`, offline (`EXPO_OFFLINE=1`) with a fake `npm` that only writes the package names into package.json. The Expo
 * CLI comes from `sdk/node_modules` and, when the example app is installed, from the Expo SDK 57 of `examples/expo-push-test`.
 * What the legacy cases found is what the real CLI does with each kind of config: it adds the plugin to `app.json` and
 * `app.config.json` by itself, and with `app.config.ts` it installs the packages and then exits 1 because it cannot edit
 * code. The mapping of every case is in PORTING.md. The fake `npm` is a shell script, so the suite does not run on Windows.
 *
 * feature: platform.installer
 */
import { spawn as realSpawn } from 'child_process';
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, rmSync, statSync, symlinkSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { delimiter, join, resolve } from 'path';
import { isEspressoPlugin } from '../../src/engine/json-insert';
import { EXPO_CONFIG_PLUGINS } from '../../src/expo/install';
import { run } from '../../src/run';
import { nodeIo } from '../../src/spawn';
import { IDENTITY, KEY, PLUGIN, normalize } from './harness';

jest.setTimeout(300_000);

const wizard = { isEspressoPlugin };
const REPO = resolve(__dirname, '..', '..', '..');
const SDK = join(REPO, 'sdk');
const CLIS = [
  { label: 'the Expo CLI of sdk/node_modules', modules: join(SDK, 'node_modules') },
  { label: 'the Expo SDK 57 CLI of examples/expo-push-test', modules: join(REPO, 'examples', 'expo-push-test', 'node_modules') },
].filter((cli) => existsSync(join(cli.modules, '.bin', 'expo')) && existsSync(join(cli.modules, 'expo', 'bundledNativeModules.json')));

const scratch = mkdtempSync(join(tmpdir(), 'espresso-expo-cli-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

// The fake npm: `npm install --save a b@1 ...` puts every name into "dependencies" of package.json, like a real install.
const fakeBin = join(scratch, 'bin');
mkdirSync(fakeBin);
writeFileSync(
  join(fakeBin, 'npm.js'),
  `const fs = require('fs');
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
pkg.dependencies = pkg.dependencies || {};
for (const arg of process.argv.slice(2)) {
  if (arg.startsWith('-') || ['install', 'i', 'add'].includes(arg)) continue;
  const name = arg.replace(/(?!^)@.*$/, '');
  pkg.dependencies[name] = pkg.dependencies[name] || '*';
}
fs.writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\\n');
`,
);
writeFileSync(join(fakeBin, 'npm'), `#!/bin/sh\nexec "${process.execPath}" "${join(fakeBin, 'npm.js')}" "$@"\n`);
chmodSync(join(fakeBin, 'npm'), 0o755);

/** The identity of the app, which the new command asks for and the legacy fixtures did not have. */
const EAS = { extra: { eas: { projectId: 'p' } } };
const withIdentity = (expo: Record<string, unknown>): { expo: Record<string, unknown> } => ({ expo: { ...expo, ...IDENTITY, ...EAS } });

/** A project folder whose node_modules is the one with the CLI, and an empty lockfile so Expo picks npm. */
function project(modules: string, files: Record<string, string | object>): string {
  const dir = mkdtempSync(join(scratch, 'app-'));
  const major = String(JSON.parse(readFileSync(join(modules, 'expo', 'package.json'), 'utf8')).version).split('.')[0];
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'app', version: '1.0.0', dependencies: { expo: `~${major}.0.0` } }, null, 2));
  writeFileSync(join(dir, 'package-lock.json'), '{}\n');
  symlinkSync(modules, join(dir, 'node_modules'), 'dir');
  for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), typeof content === 'string' ? content : JSON.stringify(content, null, 2) + '\n');
  return dir;
}

async function runWizard(cwd: string) {
  const out: string[] = [];
  const err: string[] = [];
  const env = { ...process.env, PATH: `${fakeBin}${delimiter}${process.env.PATH}`, EXPO_OFFLINE: '1', CI: '1', EXPO_NO_TELEMETRY: '1', EXPO_NO_GIT_STATUS: '1' };
  const io = nodeIo({
    cwd,
    env,
    isTTY: false,
    out: (t) => void out.push(t),
    err: (t) => void err.push(t),
    tmpdir: () => scratch,
    // the real process, with its own noise kept out of the test log
    spawn: ((file: string, args: string[], options: object) => realSpawn(file, args, { ...options, stdio: 'ignore', env: { ...env, ...((options as { env?: object }).env ?? {}) } })) as never,
  });
  const code = await run(['--yes', '--allow-dirty', '--skip-code', '--key', KEY], io, { endpoints: { api: 'https://api.example.test', panel: 'https://panel.example.test' } });
  return { code, ...normalize(code, out.join('')), err: err.join('') };
}

/**
 * Whether `after` is `before` with one piece of text added at one place and every other byte as it was (compared as bytes,
 * so a byte order mark, CRLF and tabs count).
 */
function isOneInsertion(before: Buffer, after: Buffer): boolean {
  let prefix = 0;
  while (prefix < before.length && before[prefix] === after[prefix]) prefix += 1;
  let suffix = 0;
  while (suffix < before.length - prefix && before[before.length - 1 - suffix] === after[after.length - 1 - suffix]) suffix += 1;
  return prefix + suffix === before.length && after.length > before.length;
}

/** A config the person wrote with a comment (Expo reads it as JSON5 and writes plain JSON back). */
const COMMENTED = '{\n  // my app\n  "expo": {\n    "name": "A", // the name\n    "slug": "a"\n  }\n}\n';
/** A BOM, CRLF, tabs, `1.0`, an integer above 2^53, a \u escape and a key written twice: all lost when Expo writes the file. */
const HARD =
  '﻿{\r\n\t"expo": {\r\n\t\t"name": "Caf\\u00e9",\r\n\t\t"version": 1.0,\r\n\t\t"big": 12345678901234567890,\r\n\t\t"slug": "x",\r\n\t\t"slug": "y"\r\n\t}\r\n}\r\n';

/**
 * The plugins of `EXPO_CONFIG_PLUGINS` whose package has an `app.plugin.js` under the modules folder of the CLI under test, in the
 * order of that list: what the wizard (and Expo) writes for this install. Derived, never hard-coded, so the result does not
 * depend on which Expo packages the example app or `sdk/` happens to have installed (expo-secure-store is in the example lock only).
 */
const pluginsFor = (modules: string): string[] => EXPO_CONFIG_PLUGINS.filter((name) => existsSync(join(modules, name, 'app.plugin.js')));

const packagesOf = (dir: string) => Object.keys(JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).dependencies);
const EVERY_PACKAGE = [PLUGIN, 'expo-notifications', 'expo-constants', 'expo-device', 'expo-application', 'expo-localization', 'expo-secure-store'];

const suite = process.platform === 'win32' ? describe.skip : describe;

suite('the wizard on top of the real `npx expo install` (offline, fake npm)', () => {
  it('finds at least one Expo CLI to run', () => {
    expect(CLIS.length).toBeGreaterThan(0);
  });

  describe.each(CLIS)('with $label', ({ modules }) => {
    it('app.json: installs, the plugin is listed once, exit 0', async () => {
      const dir = project(modules, { 'app.json': withIdentity({ name: 'A', slug: 'a' }) });
      const r = await runWizard(dir);

      expect(r.err).toBe('');
      expect(r.exit).toBe(0);
      expect(packagesOf(dir)).toEqual(expect.arrayContaining(EVERY_PACKAGE));
      const plugins = JSON.parse(readFileSync(join(dir, 'app.json'), 'utf8')).expo.plugins;
      expect(plugins.filter((entry: unknown) => wizard.isEspressoPlugin(entry))).toHaveLength(1);
      expect(r.out).toMatch(/^Done\.$/m);
    });

    it('app.config.json: installs, the plugin is listed once, exit 0', async () => {
      const dir = project(modules, { 'app.config.json': withIdentity({ name: 'A', slug: 'a' }) });
      const r = await runWizard(dir);

      expect(r.exit).toBe(0);
      expect(packagesOf(dir)).toEqual(expect.arrayContaining(EVERY_PACKAGE));
      const plugins = JSON.parse(readFileSync(join(dir, 'app.config.json'), 'utf8')).expo.plugins;
      expect(plugins.filter((entry: unknown) => wizard.isEspressoPlugin(entry))).toHaveLength(1);
      expect(existsSync(join(dir, 'app.json'))).toBe(false);
    });

    it('app.config.ts: expo exits 1 after installing; the wizard counts the install as done and writes the plugins itself, exit 0, no manual step (WAC-15, WAC-17)', async () => {
      const config = 'export default ({ config }) => ({ ...config, name: "A", slug: "a", plugins: [] });\n';
      const dir = project(modules, { 'app.config.ts': config });
      const r = await runWizard(dir);

      expect(packagesOf(dir)).toEqual(expect.arrayContaining(EVERY_PACKAGE));
      expect(r.err).not.toMatch(/exited with code|did not finish/);
      expect(r.out).toMatch(/Expo does not write plugins into a config written as code \(app\.config\.ts\).*step 3 adds them/);
      expect(r.exit).toBe(0);
      expect(r.manual).toHaveLength(0);
      expect(readFileSync(join(dir, 'app.config.ts'), 'utf8')).toBe(`export default ({ config }) => ({ ...config, name: "A", slug: "a", plugins: [${[PLUGIN, ...pluginsFor(modules)].map((name) => `"${name}"`).join(', ')}] });\n`);
    });

    it('app.config.ts that spreads config next to an app.json that lists the plugin: the plugins Expo would add go into app.json, the code is untouched, exit 0, no manual step (WAC-06)', async () => {
      const config = 'export default ({ config }) => ({ ...config, name: "A", slug: "a" });\n';
      const dir = project(modules, { 'app.config.ts': config, 'app.json': withIdentity({ name: 'A', slug: 'a', plugins: [PLUGIN] }) });
      const r = await runWizard(dir);

      expect(packagesOf(dir)).toEqual(expect.arrayContaining(EVERY_PACKAGE));
      expect(r.exit).toBe(0);
      expect(r.out).not.toContain('manual step');
      expect(r.out).not.toContain('Check that app.config.ts');
      expect(JSON.parse(readFileSync(join(dir, 'app.json'), 'utf8')).expo.plugins).toEqual([PLUGIN, ...pluginsFor(modules)]);
      expect(readFileSync(join(dir, 'app.config.ts'), 'utf8')).toBe(config);
    });

    it('app.config.ts that already lists the plugin: the first run adds what Expo would add, the second run changes nothing, exit 0', async () => {
      const dir = project(modules, { 'app.config.ts': `export default ({ config }) => ({ ...config, plugins: ["${PLUGIN}"] });\n` });
      const first = await runWizard(dir);
      const written = readFileSync(join(dir, 'app.config.ts'), 'utf8');
      const second = await runWizard(dir);

      expect(first.exit).toBe(0);
      expect(written).toBe(`export default ({ config }) => ({ ...config, plugins: [${[PLUGIN, ...pluginsFor(modules)].map((name) => `"${name}"`).join(', ')}] });\n`);
      expect(second.exit).toBe(0);
      expect(second.out).not.toContain('manual step');
      expect(readFileSync(join(dir, 'app.config.ts'), 'utf8')).toBe(written);
    });

    describe('Expo rewrites the JSON config while it installs (SSF-02.17)', () => {
      /** The plugins a plain, Expo-formatted config ends with: what this Expo CLI adds, plus the one of the wizard. */
      async function pluginsOnAPlainConfig(name: string): Promise<string[]> {
        const dir = project(modules, { [name]: withIdentity({ name: 'A', slug: 'a' }) });
        await runWizard(dir);
        return JSON.parse(readFileSync(join(dir, name), 'utf8')).expo.plugins;
      }

      it('every plugin this Expo CLI adds for the Expo packages is in EXPO_CONFIG_PLUGINS, the list the wizard writes into a code config (WAC-08)', async () => {
        const added = (await pluginsOnAPlainConfig('app.json')).filter((name) => !wizard.isEspressoPlugin(name));
        expect(added.length).toBeGreaterThan(0);
        for (const name of added) expect(EXPO_CONFIG_PLUGINS).toContain(name);
      });

      it.each(['app.json', 'app.config.json'])('%s with comments stays byte for byte, the manual step lists every plugin, exit 2, never Done', async (name) => {
        const expected = await pluginsOnAPlainConfig(name);
        const dir = project(modules, { [name]: COMMENTED });
        const r = await runWizard(dir);

        expect(expected.length).toBeGreaterThan(1); // this Expo does add plugins of its own, so the file really was rewritten
        expect(readFileSync(join(dir, name), 'utf8')).toBe(COMMENTED);
        expect(r.exit).toBe(2);
        expect(r.out).toMatch(new RegExp(`Expo rewrote ${name.replace('.', '\\.')}`));
        expect(r.manual).toHaveLength(1);
        const step = r.manual.find((line) => /^- \S+: add /.test(line))!;
        for (const plugin of expected) expect(step).toContain(`"${plugin}"`);
        expect(r.out).not.toMatch(/^Done\.$/m);
        expect(packagesOf(dir)).toEqual(expect.arrayContaining(EVERY_PACKAGE));
      });

      it.each(['app.json', 'app.config.json'])('%s as a link to another file, with the mode 0600: Expo replaces the link and writes 0644, the wizard puts the link and the mode back and does not write the file it points to (SWS-09.2)', async (name) => {
        const plain = JSON.stringify({ expo: { name: 'A', slug: 'a' } }, null, 2) + '\n';
        const dir = project(modules, {});
        mkdirSync(join(dir, 'shared'));
        writeFileSync(join(dir, 'shared', name), plain);
        chmodSync(join(dir, 'shared', name), 0o600);
        symlinkSync(`shared/${name}`, join(dir, name));
        const r = await runWizard(dir);

        expect(r.exit).toBe(2);
        expect(lstatSync(join(dir, name)).isSymbolicLink()).toBe(true);
        expect(readlinkSync(join(dir, name))).toBe(`shared/${name}`);
        expect(statSync(join(dir, name)).mode & 0o777).toBe(0o600);
        expect(readFileSync(join(dir, 'shared', name), 'utf8')).toBe(plain);
        expect(r.manual).toHaveLength(1);
        expect(r.manual[0]).toMatch(new RegExp(`^- ${name.replace('.', '\\.')}: .* is, or is inside, a symbolic link, so the wizard did not write it\\.$`));
        expect(r.out).not.toMatch(/^Done\.$/m);
      });

      it.each(['app.json', 'app.config.json'])('%s with a BOM, CRLF, tabs, 1.0, a big integer, an escape and a repeated key: one insertion, every other byte kept, exit 0', async (name) => {
        const expected = await pluginsOnAPlainConfig(name);
        const dir = project(modules, { [name]: HARD });
        const r = await runWizard(dir);

        const after = readFileSync(join(dir, name));
        expect(isOneInsertion(Buffer.from(HARD, 'utf8'), after)).toBe(true);
        expect(r.exit).toBe(0);
        expect(r.out).toMatch(/^Done\.$/m);
        expect(r.out).toMatch(/Expo rewrote/);
        expect(JSON.parse(after.toString('utf8').replace(/^﻿/, '')).expo.plugins).toEqual(expected);
        for (const kept of ['﻿{\r\n\t"expo"', '1.0', '12345678901234567890', '\\u00e9', '"slug": "x"', '"slug": "y"']) expect(after.toString('utf8')).toContain(kept);
      });
    });
  });
});
