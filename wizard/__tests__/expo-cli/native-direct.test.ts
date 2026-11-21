/**
 * @jest-environment node
 *
 * SW2-04.9: the wizard against the REAL output of `expo prebuild --no-install` (SDK 54 and 57, offline) when the app keeps
 * `ios/` and `android/` in its repository. The Expo CLI comes from `sdk/node_modules` (SDK 54) and from
 * `examples/expo-push-test/node_modules` (SDK 57); `npm` is a fake that only writes the package names into package.json.
 * `prebuild` adds `/ios` and `/android` to `.gitignore`; the test takes those two lines out, as an app that versions the
 * native folders would have it.
 */
import { spawn as realSpawn, spawnSync } from 'child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path, { delimiter, join } from 'path';
import { run } from '../../src/run';
import { nodeIo } from '../../src/spawn';
import { expoFixture, type ExpoSdk } from '../helpers/variants';

jest.setTimeout(400_000);

const REPO = path.resolve(__dirname, '..', '..', '..');
const SDK_DIR = join(REPO, 'sdk');
const KEY = 'pk_live_xxxxxxxxxxxx';
const ENDPOINTS = { api: 'https://api.example.test', panel: 'https://panel.example.test' };

const CLIS = [
  { label: 'the Expo SDK 54 CLI of sdk/node_modules', sdk: 54 as ExpoSdk, modules: join(SDK_DIR, 'node_modules') },
  { label: 'the Expo SDK 57 CLI of examples/expo-push-test', sdk: 57 as ExpoSdk, modules: join(REPO, 'examples', 'expo-push-test', 'node_modules') },
].filter((cli) => existsSync(join(cli.modules, '.bin', 'expo')) && existsSync(join(cli.modules, 'expo', 'bundledNativeModules.json')));

const scratch = mkdtempSync(join(tmpdir(), 'wizard-native-direct-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const fakeBin = join(scratch, 'bin');
mkdirSync(fakeBin);
writeFileSync(
  join(fakeBin, 'npm.js'),
  `const fs = require('fs');
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
pkg.dependencies = pkg.dependencies || {};
for (const arg of process.argv.slice(2)) {
  if (arg.startsWith('-') || ['install', 'i', 'add'].includes(arg)) continue;
  pkg.dependencies[arg.replace(/(?!^)@.*$/, '')] = pkg.dependencies[arg.replace(/(?!^)@.*$/, '')] || '*';
}
fs.writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\\n');
`,
);
writeFileSync(join(fakeBin, 'npm'), `#!/bin/sh\nexec "${process.execPath}" "${join(fakeBin, 'npm.js')}" "$@"\n`);
chmodSync(join(fakeBin, 'npm'), 0o755);
const env = { ...process.env, PATH: `${fakeBin}${delimiter}${process.env.PATH}`, EXPO_OFFLINE: '1', CI: '1', EXPO_NO_TELEMETRY: '1', EXPO_NO_GIT_STATUS: '1' };

let counter = 0;
/** The blank TypeScript template of the SDK, with the native folders `expo prebuild` writes offline, versioned (not in .gitignore). */
function versionedApp(cli: (typeof CLIS)[number]): string {
  const dir = join(scratch, `app-${(counter += 1)}`);
  mkdirSync(dir);
  const files = expoFixture(cli.sdk, 'blank-typescript');
  const expo = JSON.parse(files['app.json']).expo as Record<string, unknown>;
  for (const field of ['icon', 'splash', 'web', 'notification', 'plugins']) delete expo[field];
  expo.ios = { bundleIdentifier: 'com.example.app' };
  expo.android = { package: 'com.example.app' };
  expo.extra = { eas: { projectId: '00000000-0000-4000-8000-000000000000' } };
  files['app.json'] = `${JSON.stringify({ expo }, null, 2)}\n`;
  const major = String(JSON.parse(readFileSync(join(cli.modules, 'expo', 'package.json'), 'utf8')).version).split('.')[0];
  files['package.json'] = `${JSON.stringify({ name: 'app', version: '1.0.0', main: JSON.parse(files['package.json']).main, dependencies: { expo: `~${major}.0.0` } }, null, 2)}\n`;
  files['package-lock.json'] = '{}\n';
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(path.dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  mkdirSync(join(dir, 'node_modules'));
  for (const entry of readdirSync(cli.modules)) if (entry !== '@espresso-notify') symlinkSync(join(cli.modules, entry), join(dir, 'node_modules', entry));
  mkdirSync(join(dir, 'node_modules', '@espresso-notify'));
  symlinkSync(SDK_DIR, join(dir, 'node_modules', '@espresso-notify', 'react-native'));
  const prebuild = spawnSync(join(dir, 'node_modules', '.bin', 'expo'), ['prebuild', '--no-install'], { cwd: dir, env, encoding: 'utf8' });
  if (prebuild.status !== 0) throw new Error(`expo prebuild failed: ${prebuild.stderr}`);
  const ignore = readFileSync(join(dir, '.gitignore'), 'utf8').split('\n').filter((line) => !/^\/(ios|android)\/?$/.test(line.trim()));
  writeFileSync(join(dir, '.gitignore'), ignore.join('\n'));
  return dir;
}

async function wizard(dir: string, argv: string[], answer?: 'yes'): Promise<{ code: number; out: string; err: string }> {
  const out: string[] = [];
  const err: string[] = [];
  const io = nodeIo({
    cwd: dir,
    env,
    isTTY: answer === 'yes',
    ...(answer === 'yes' ? { confirm: async () => 'yes' as const } : {}),
    out: (t) => void out.push(t),
    err: (t) => void err.push(t),
    tmpdir: () => scratch,
    spawn: ((file: string, args: string[], options: object) => realSpawn(file, args, { ...options, stdio: 'ignore', env: { ...env, ...((options as { env?: object }).env ?? {}) } })) as never,
  });
  const code = await run(argv, io, { endpoints: ENDPOINTS });
  return { code, out: out.join(''), err: err.join('') };
}

const FLAGS = ['--key', KEY, '--yes', '--allow-dirty'];

/** Every file under `ios` and `android` with its bytes. */
function native(dir: string): Record<string, string> {
  const result: Record<string, string> = {};
  const walk = (current: string): void => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) {
        result[`${path.relative(dir, full)}/`] = 'dir';
        walk(full);
      } else result[path.relative(dir, full)] = readFileSync(full).toString('base64');
    }
  };
  for (const folder of ['ios', 'android']) walk(join(dir, folder));
  return result;
}

const text = (files: Record<string, string>, name: string): string => Buffer.from(files[name], 'base64').toString('utf8');
const changed = (before: Record<string, string>, after: Record<string, string>): string[] =>
  [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((name) => before[name] !== after[name]).sort();

const suite = process.platform === 'win32' ? describe.skip : describe;

suite('Expo apps with ios/ and android/ versioned, on the real output of `expo prebuild` (offline)', () => {
  it('finds at least one Expo CLI to run', () => {
    expect(CLIS.length).toBeGreaterThan(0);
  });

  describe.each(CLIS)('with $label', (cli) => {
    it('edits the push capability, the permission and the Gradle plugin, and neither the Podfile nor the app delegate; only lines are added except the empty <dict/>', async () => {
      const dir = versionedApp(cli);
      const before = native(dir);
      const r = await wizard(dir, FLAGS);
      expect(r.err).not.toMatch(/Could not|did not finish|stopped/);
      expect(r.code).toBe(0);
      const after = native(dir);
      const files = changed(before, after);
      expect(files).toEqual(
        ['android/app/build.gradle', 'android/app/src/main/AndroidManifest.xml', 'android/build.gradle', 'ios/HelloWorld/HelloWorld.entitlements', 'ios/HelloWorld/Info.plist'].sort(),
      );
      expect(files.some((name) => /Podfile|AppDelegate/.test(name))).toBe(false);
      for (const name of files) {
        const was = text(before, name).split(/\r?\n/);
        const now = text(after, name).split(/\r?\n/);
        const removed = was.filter((line) => !now.includes(line) || now.indexOf(line) < 0);
        // every line of the file as it was is still there, in order, except the empty <dict/> of the entitlements file
        let next = 0;
        const gone: string[] = [];
        for (const line of was) {
          const at = now.indexOf(line, next);
          if (at < 0) gone.push(line.trim());
          else next = at + 1;
        }
        void removed;
        expect(gone).toEqual(name.endsWith('.entitlements') ? ['<dict/>'] : []);
      }
      expect(text(after, 'ios/HelloWorld/HelloWorld.entitlements')).toContain('<key>aps-environment</key>');
      expect(text(after, 'ios/HelloWorld/Info.plist')).toMatch(/<key>UIBackgroundModes<\/key>\s*<array>[\s\S]*<string>remote-notification<\/string>/);
      expect(text(after, 'android/app/src/main/AndroidManifest.xml')).toContain('android.permission.POST_NOTIFICATIONS');
      expect(text(after, 'android/build.gradle')).toContain('classpath("com.google.gms:google-services:4.5.0")');
      expect(text(after, 'android/app/build.gradle')).toContain('if (file("google-services.json").exists()) {');
    });

    it('the closing says the plugin counts only after `npx expo prebuild` and that --clean erases the edits; a second run writes nothing', async () => {
      const dir = versionedApp(cli);
      const first = await wizard(dir, FLAGS);
      expect(first.code).toBe(0);
      expect(first.out).toContain('npx expo prebuild');
      expect(first.out).toContain('--clean');
      const done = native(dir);
      const again = await wizard(dir, FLAGS);
      expect(again.code).toBe(0);
      expect(native(dir)).toEqual(done);
    });

    it('install, then --undo answered yes to each question, gives ios/ and android/ back byte for byte', async () => {
      const dir = versionedApp(cli);
      const before = native(dir);
      expect((await wizard(dir, FLAGS)).code).toBe(0);
      const done = native(dir);
      expect(done).not.toEqual(before);
      // WNM-01: no marker comment in any native file the run wrote
      expect(changed(before, done).filter((name) => /@espresso-notify (?:begin|end|created)|espresso-notify:(?:begin|end)/.test(text(done, name)))).toEqual([]);
      expect((await wizard(dir, ['--undo'], 'yes')).code).toBe(0);
      expect(native(dir)).toEqual(before);
    });

    it('install, then --undo --yes, takes out the guarded apply and leaves the lines a person also writes, listed, with exit 2 (WNM-09, WNM-10)', async () => {
      const dir = versionedApp(cli);
      const before = native(dir);
      expect((await wizard(dir, FLAGS)).code).toBe(0);
      const done = native(dir);
      const result = await wizard(dir, ['--undo', '--yes']);
      expect(result.code).toBe(2);
      const after = native(dir);
      const app = Object.keys(after).find((name) => /^android\/app\/build\.gradle(\.kts)?$/.test(name))!;
      expect(after[app]).toBe(before[app]);
      for (const name of changed(before, after)) expect(after[name]).toBe(done[name]);
      expect(result.out).toContain('POST_NOTIFICATIONS');
    });

    it('with the folders in .gitignore (generated at each prebuild) they are not touched', async () => {
      const dir = versionedApp(cli);
      writeFileSync(join(dir, '.gitignore'), `${readFileSync(join(dir, '.gitignore'), 'utf8')}\n/ios\n/android\n`);
      const before = native(dir);
      expect((await wizard(dir, FLAGS)).code).toBe(0);
      expect(native(dir)).toEqual(before);
    });
  });
});
