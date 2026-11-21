/**
 * @jest-environment node
 *
 * SW2-11.1 and SW2-11.6: the whole wizard against the REAL `npx expo install` and `expo prebuild`, offline, on the text copies
 * of the Expo templates of SDK 54 and 57. The Expo CLI comes from `sdk/node_modules` (SDK 54) and from
 * `examples/expo-push-test/node_modules` (SDK 57); `npm` is a fake that only writes the package names into package.json.
 *
 * The fixtures hold source only, so the project of a case is the fixture plus what offline needs: the node_modules of the CLI
 * (linked), the SDK of this repository as `@espresso-notify/react-native`, no image asset (every field that points to one is
 * taken out of the config, and so is a plugin whose package that node_modules does not have), and an identity of the app so the
 * run has nothing to ask. The fake npm is a shell script, so the suite does not run on Windows hosts.
 */
import { spawn as realSpawn, spawnSync } from 'child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path, { delimiter, join } from 'path';
import { isEspressoPlugin } from '../../src/engine/json-insert';
import { run } from '../../src/run';
import { nodeIo } from '../../src/spawn';
import { EXPO_TEMPLATES, expoFixture, type ExpoSdk, type ExpoTemplate } from '../helpers/variants';

jest.setTimeout(400_000);

const REPO = path.resolve(__dirname, '..', '..', '..');
const SDK_DIR = join(REPO, 'sdk');
const PLUGIN = '@espresso-notify/react-native';
const KEY = 'pk_live_xxxxxxxxxxxx';
const ENDPOINTS = { api: 'https://api.example.test', panel: 'https://panel.example.test' };

const CLIS = [
  { label: 'the Expo SDK 54 CLI of sdk/node_modules', sdk: 54 as ExpoSdk, modules: join(SDK_DIR, 'node_modules') },
  { label: 'the Expo SDK 57 CLI of examples/expo-push-test', sdk: 57 as ExpoSdk, modules: join(REPO, 'examples', 'expo-push-test', 'node_modules') },
].filter((cli) => existsSync(join(cli.modules, '.bin', 'expo')) && existsSync(join(cli.modules, 'expo', 'bundledNativeModules.json')));

const CONFIGS = ['app.json', 'app.config.json', 'app.config.ts'] as const;
type ConfigKind = (typeof CONFIGS)[number];

const scratch = mkdtempSync(join(tmpdir(), 'wizard-expo-flow-'));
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

const env = { ...process.env, PATH: `${fakeBin}${delimiter}${process.env.PATH}`, EXPO_OFFLINE: '1', CI: '1', EXPO_NO_TELEMETRY: '1', EXPO_NO_GIT_STATUS: '1' };

const ASSET_FIELDS = ['icon', 'splash', 'web', 'notification'];

/** The Expo config of a fixture, without what points to an image and without the plugins its node_modules does not have. */
function sanitized(config: Record<string, unknown>, modules: string): Record<string, unknown> {
  const expo = { ...((config.expo as Record<string, unknown>) ?? config) };
  for (const field of ASSET_FIELDS) delete expo[field];
  const ios = { ...((expo.ios as Record<string, unknown>) ?? {}) };
  delete ios.icon;
  expo.ios = { ...ios, bundleIdentifier: 'com.example.app' };
  const android = { ...((expo.android as Record<string, unknown>) ?? {}) };
  delete android.adaptiveIcon;
  expo.android = { ...android, package: 'com.example.app' };
  expo.extra = { eas: { projectId: '00000000-0000-4000-8000-000000000000' } };
  if (Array.isArray(expo.plugins)) {
    expo.plugins = expo.plugins.filter((entry) => existsSync(join(modules, String(Array.isArray(entry) ? entry[0] : entry))));
    if ((expo.plugins as unknown[]).length === 0) delete expo.plugins;
  }
  return expo;
}

/** node_modules made of links to the entries of the CLI's, plus the SDK of this repository. */
function linkModules(modules: string, target: string): void {
  mkdirSync(target);
  for (const entry of readdirSync(modules)) if (entry !== '@espresso-notify') symlinkSync(join(modules, entry), join(target, entry));
  mkdirSync(join(target, '@espresso-notify'));
  symlinkSync(SDK_DIR, join(target, '@espresso-notify', 'react-native'));
}

let counter = 0;
function project(cli: (typeof CLIS)[number], template: ExpoTemplate, kind: ConfigKind): string {
  const dir = join(scratch, `app-${(counter += 1)}`);
  mkdirSync(dir);
  const files = expoFixture(cli.sdk, template);
  const expo = sanitized(JSON.parse(files['app.json']) as Record<string, unknown>, cli.modules);
  delete files['app.json'];
  if (kind === 'app.config.ts') files['app.config.ts'] = `export default ${JSON.stringify(expo, null, 2)};\n`;
  else files[kind] = `${JSON.stringify({ expo }, null, 2)}\n`;
  const pkg = JSON.parse(files['package.json']) as { dependencies: Record<string, string> };
  const major = String(JSON.parse(readFileSync(join(cli.modules, 'expo', 'package.json'), 'utf8')).version).split('.')[0];
  pkg.dependencies = { expo: `~${major}.0.0` };
  files['package.json'] = `${JSON.stringify({ name: 'app', version: '1.0.0', main: (JSON.parse(files['package.json']) as { main?: string }).main, dependencies: pkg.dependencies }, null, 2)}\n`;
  files['package-lock.json'] = '{}\n';
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(path.dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  linkModules(cli.modules, join(dir, 'node_modules'));
  return dir;
}

async function wizard(dir: string, argv: string[]): Promise<{ code: number; out: string; err: string }> {
  const out: string[] = [];
  const err: string[] = [];
  const io = nodeIo({
    cwd: dir,
    env,
    isTTY: false,
    out: (t) => void out.push(t),
    err: (t) => void err.push(t),
    tmpdir: () => scratch,
    // the real process, with its own noise kept out of the test log
    spawn: ((file: string, args: string[], options: object) => realSpawn(file, args, { ...options, stdio: 'ignore', env: { ...env, ...((options as { env?: object }).env ?? {}) } })) as never,
  });
  const code = await run(argv, io, { endpoints: ENDPOINTS });
  return { code, out: out.join(''), err: err.join('') };
}

const FLAGS = ['--key', KEY, '--yes', '--allow-dirty'];

/** Every file of the project with its bytes (node_modules and the files the package manager writes left out). */
function tree(dir: string, skip: string[] = ['package.json', 'package-lock.json']): Record<string, string> {
  const result: Record<string, string> = {};
  const walk = (current: string): void => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (entry.name === 'node_modules') continue;
      const full = join(current, entry.name);
      if (entry.isDirectory()) {
        result[`${path.relative(dir, full)}/`] = 'dir';
        walk(full);
      } else if (!skip.includes(path.relative(dir, full))) result[path.relative(dir, full)] = readFileSync(full).toString('base64');
    }
  };
  walk(dir);
  return result;
}

const read = (dir: string, rel: string): string => readFileSync(join(dir, rel), 'utf8');
const find = (dir: string, wanted: RegExp): string[] => {
  const found: string[] = [];
  const walk = (current: string): void => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (entry.name === 'node_modules') continue;
      const full = join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (wanted.test(path.relative(dir, full))) found.push(path.relative(dir, full));
    }
  };
  walk(dir);
  return found;
};

/** The config as a value: JSON, or the object literal `export default {...};` of the app.config.ts of these cases (evaluated: it is the test's own text). */
function valueOf(kind: ConfigKind, text: string): { expo: Record<string, unknown> } {
  if (kind !== 'app.config.ts') return JSON.parse(text) as { expo: Record<string, unknown> };
  const body = text.replace(/^export default /, '').replace(/;\s*$/, '');
  return { expo: new Function(`return (${body});`)() as Record<string, unknown> };
}

const suite = process.platform === 'win32' ? describe.skip : describe;

suite('the wizard on top of the real `npx expo install` and `expo prebuild` (offline, fake npm)', () => {
  it('finds at least one Expo CLI to run', () => {
    expect(CLIS.length).toBeGreaterThan(0);
  });

  describe.each(CLIS)('with $label', (cli) => {
    describe.each(EXPO_TEMPLATES)('the %s template', (template) => {
      describe.each(CONFIGS)('with %s', (kind) => {
        it('ends with exit 0 and the plugin, the key file and the hook in place; the native files are right after `expo prebuild`; a second run writes nothing', async () => {
          const dir = project(cli, template, kind);
          const r = await wizard(dir, FLAGS);
          expect(r.err).not.toMatch(/Could not|did not finish|stopped/);
          expect(r.code).toBe(0);

          // the plugin
          if (kind === 'app.config.ts') {
            expect(read(dir, kind)).toContain(`"${PLUGIN}"`);
            expect(read(dir, kind)).not.toMatch(/@espresso-notify (?:begin|end|created)/);
          } else {
            const plugins = (JSON.parse(read(dir, kind)) as { expo: { plugins: unknown[] } }).expo.plugins;
            expect(plugins.filter((entry) => isEspressoPlugin(entry))).toHaveLength(1);
          }
          // the key lives in one file of the code, and in no other
          const keyFiles = find(dir, /^(?:src\/)?config\/espresso-notify\.(?:ts|js)$/);
          expect(keyFiles).toHaveLength(1);
          expect(read(dir, keyFiles[0])).toContain(`'${KEY}'`);
          for (const file of find(dir, /\.(?:json|ts|tsx|js)$/)) if (file !== keyFiles[0] && file !== 'package.json') expect(read(dir, file)).not.toContain(KEY);
          const root = find(dir, /(?:^|\/)(?:App\.(?:js|tsx)|_layout\.tsx)$/).filter((f) => !f.includes('(tabs)'))[0];
          expect(read(dir, root)).toMatch(/usePushNotifications\(\{ projectId: ESPRESSO_PUBLIC_KEY \}\)/);
          expect(find(dir, /^\.espresso-notify\//)).toEqual([]);

          // the second run changes nothing
          const before = tree(dir);
          const again = await wizard(dir, FLAGS);
          expect(again.code).toBe(0);
          expect(again.out).toMatch(/Nothing to change/);
          expect(tree(dir)).toEqual(before);

          // the native projects, built offline by the real Expo CLI from the result
          const prebuild = spawnSync(join(dir, 'node_modules', '.bin', 'expo'), ['prebuild', '--no-install'], { cwd: dir, env, encoding: 'utf8' });
          expect(prebuild.status).toBe(0);
          const entitlements = find(dir, /^ios\/[^/]+\/[^/]+\.entitlements$/);
          expect(entitlements.length).toBeGreaterThan(0);
          expect(read(dir, entitlements[0])).toContain('<key>aps-environment</key>');
          const plist = find(dir, /^ios\/[^/]+\/Info\.plist$/)[0];
          expect(read(dir, plist)).toMatch(/<key>UIBackgroundModes<\/key>\s*<array>[\s\S]*<string>remote-notification<\/string>/);
          expect(read(dir, 'android/app/src/main/AndroidManifest.xml')).toContain('android.permission.POST_NOTIFICATIONS');
        });

        it('the install, then --undo, gives the tree back byte for byte (the package manager files, node_modules and the plugins Expo added itself left out)', async () => {
          const dir = project(cli, template, kind);
          const original = tree(dir);
          const originalConfig = read(dir, kind);
          const installed = await wizard(dir, FLAGS);
          expect(installed.code).toBe(0);
          expect(tree(dir)).not.toEqual(original);
          const undone = await wizard(dir, ['--undo', '--yes']);
          expect(undone.code).toBe(0);
          expect(undone.out).toMatch(/package\.json/);

          const after = tree(dir);
          {
            // Expo lists plugins of the packages it installs (with a config that is code the wizard writes them for it); they
            // are the package manager's and stay, so the config is compared by value
            const was = valueOf(kind, originalConfig);
            const now = valueOf(kind, read(dir, kind));
            const { plugins: nowPlugins, ...nowRest } = now.expo;
            const { plugins: wasPlugins, ...wasRest } = was.expo;
            expect(nowRest).toEqual(wasRest);
            expect(((nowPlugins as unknown[]) ?? []).slice(0, ((wasPlugins as unknown[]) ?? []).length)).toEqual((wasPlugins as unknown[]) ?? []);
            expect(((nowPlugins as unknown[]) ?? []).some((entry) => isEspressoPlugin(entry))).toBe(false);
            const { [kind]: _config, ...afterRest } = after;
            const { [kind]: _before, ...originalRest } = original;
            void _config;
            void _before;
            expect(afterRest).toEqual(originalRest);
          }
          expect(find(dir, /^\.espresso-notify\//)).toEqual([]);
          expect(find(dir, /\.(?:bak|orig)$/)).toEqual([]);
        });
      });
    });

    // WAC-06, WAC-08, WAC-15, WAC-17: the shapes of a config that is code; Expo exits 1 on them and the wizard writes the plugins.
    describe.each([
      ['app.config.ts alone, a function that spreads the config', { 'app.config.ts': 'export default ({ config }) => ({\n  ...config,\n  name: "A",\n  slug: "a",\n});\n' }, 'app.config.ts'],
      ['app.config.ts that spreads the config of app.json', { 'app.config.ts': 'export default ({ config }) => ({ ...config, name: "A" });\n', 'app.json': 'json' }, 'app.json'],
      ['app.config.ts with its own plugins list', { 'app.config.ts': 'export default {\n  name: "A",\n  slug: "a",\n  plugins: [\n    "expo-notifications",\n  ],\n};\n' }, 'app.config.ts'],
    ] as [string, Record<string, string>, string][])('%s', (_label, files, written) => {
      it('ends with exit 0, no manual step and Done; the plugins are in the config Expo reads; a second run writes nothing', async () => {
        const dir = project(cli, 'blank-typescript', 'app.json');
        const identity = JSON.parse(read(dir, 'app.json')) as { expo: Record<string, unknown> };
        rmSync(join(dir, 'app.json'));
        for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text === 'json' ? `${JSON.stringify(identity, null, 2)}\n` : text);
        if (!files['app.json']) {
          // the identity of the app, which the code config alone does not hold: given on the command line
          writeFileSync(join(dir, 'app.config.ts'), read(dir, 'app.config.ts').replace('name: "A",', `name: "A", ios: { bundleIdentifier: "com.example.app" }, android: { package: "com.example.app" }, extra: { eas: { projectId: "00000000-0000-4000-8000-000000000000" } },`));
        }
        const r = await wizard(dir, FLAGS);
        expect(r.err).toBe('');
        expect(r.code).toBe(0);
        expect(r.out).not.toMatch(/manual step/);
        expect(r.out).toMatch(/^Done\.$/m);
        expect(r.out).not.toMatch(/exited with code \d+, but/);
        const config = read(dir, written);
        expect(config).toContain(`"${PLUGIN}"`);
        expect(config).toContain('"expo-localization"');
        expect(config).not.toMatch(/@espresso-notify (?:begin|end|created)/);
        if (written === 'app.json') expect(read(dir, 'app.config.ts')).toBe(files['app.config.ts']);
        const shown = spawnSync(join(dir, 'node_modules', '.bin', 'expo'), ['config', '--type', 'public', '--json'], { cwd: dir, env, encoding: 'utf8' });
        expect(shown.status).toBe(0);
        const plugins = (JSON.parse(shown.stdout) as { plugins: unknown[] }).plugins;
        expect(plugins).toEqual(expect.arrayContaining([PLUGIN, 'expo-localization']));

        const before = tree(dir);
        const again = await wizard(dir, FLAGS);
        expect(again.code).toBe(0);
        expect(again.out).toMatch(/Nothing to change/);
        expect(tree(dir)).toEqual(before);
      });
    });

    // The type check needs a root component written in TypeScript.
    describe.each([
      ['default', cli.sdk === 54 ? 'app/_layout.tsx' : 'src/app/_layout.tsx'],
      ['blank-typescript', 'App.tsx'],
    ] as [ExpoTemplate, string][])('the %s template: the root file after the wizard, checked by tsc against the types of the SDK', (template, rootFile) => {
      it('has no type error', async () => {
        const dir = project(cli, template, 'app.json');
        expect((await wizard(dir, FLAGS)).code).toBe(0);
        const stubs = join(dir, '..', `stubs-${counter}.d.ts`);
        // the packages that are not the SDK are declared loosely: the check is of the lines the wizard wrote
        writeFileSync(stubs, ["declare module 'react-native';", "declare module 'expo-*';", "declare module '@react-navigation/native';", "declare module 'react-native-reanimated';", "declare module '@/*';", ''].join('\n'));
        const config = join(dir, '..', `tsconfig-${counter}.json`);
        writeFileSync(
          config,
          JSON.stringify({
            compilerOptions: { noEmit: true, skipLibCheck: true, strict: false, jsx: 'preserve', module: 'esnext', moduleResolution: 'bundler', target: 'es2022', types: [], esModuleInterop: true },
            files: [join(dir, rootFile), stubs],
          }),
        );
        const tsc = spawnSync(process.execPath, [join(__dirname, '..', '..', 'node_modules', 'typescript', 'bin', 'tsc'), '-p', config], { encoding: 'utf8' });
        expect(tsc.stdout).toBe('');
        expect(tsc.status).toBe(0);
        expect(read(dir, rootFile)).toContain('usePushNotifications({ projectId: ESPRESSO_PUBLIC_KEY })');
      });
    });
  });
});

