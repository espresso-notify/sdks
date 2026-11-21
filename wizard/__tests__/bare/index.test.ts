import { EventEmitter } from 'node:events';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { planBare } from '../../src/bare';
import { undo } from '../../src/engine/undo';
import type { Plan } from '../../src/plan';
import { run, type PlanContext, type RunDeps } from '../../src/run';
import { nodeIo, type ChildLike, type Io, type SpawnFn } from '../../src/spawn';
import { RN_FIXTURES, RN_IOS_FOUR, onlyAddsLines, type RnVersion } from '../helpers/rn';
import { VARIANT_NAMES, variantOf, type VariantName } from '../helpers/variants';

const ENDPOINTS = { api: 'https://api.example.test', panel: 'https://panel.example.test' };
const KEY = 'pk_live_real1234';

/** The files of a template that the wizard edits; a variant is applied to every one of them. */
const EDITED = [
  'index.js',
  'App.tsx',
  'ios/HelloWorld/Info.plist',
  'ios/HelloWorld/AppDelegate.swift',
  'ios/HelloWorld/AppDelegate.mm',
  'ios/Podfile',
  'ios/HelloWorld.xcodeproj/project.pbxproj',
  'android/build.gradle',
  'android/app/build.gradle',
  'android/app/src/main/AndroidManifest.xml',
];

let scratch: string;
beforeAll(() => {
  scratch = mkdtempSync(path.join(tmpdir(), 'wizard-bare-'));
});
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

/** Every file and folder under `dir` with the bytes of the files, for "the tree is the same". */
function snapshot(dir: string): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  const walk = (folder: string): void => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const full = path.join(folder, entry.name);
      const rel = path.relative(dir, full);
      if (entry.isDirectory()) {
        out[`${rel}/`] = null;
        walk(full);
      } else out[rel] = readFileSync(full).toString('base64');
    }
  };
  walk(dir);
  return out;
}

const changedFiles = (before: Record<string, string | null>, after: Record<string, string | null>): string[] =>
  [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((name) => before[name] !== after[name]).sort();

interface Call { file: string; args: string[]; cwd?: string; seen?: string }
interface App {
  dir: string;
  io: Io;
  out: string[];
  err: string[];
  calls: Call[];
  deps: RunDeps;
  plans: Plan[];
  go(argv?: string[]): Promise<number>;
  /** `--undo` with a person who answers yes to every question (the generic lines are asked, NEEDS_OWNER-1 option B). */
  undoYes(): Promise<number>;
}

interface Options { variant?: VariantName | 'plain'; platform?: string; installCode?: number; mutate?: (dir: string) => void }

function app(version: RnVersion, options: Options = {}): App {
  const dir = mkdtempSync(path.join(scratch, 'app-'));
  cpSync(path.join(RN_FIXTURES, version), dir, { recursive: true });
  if (options.variant && options.variant !== 'plain') {
    for (const rel of EDITED) {
      const file = path.join(dir, rel);
      if (existsSync(file)) writeFileSync(file, variantOf(readFileSync(file, 'utf8'), options.variant));
    }
  }
  options.mutate?.(dir);
  const out: string[] = [];
  const err: string[] = [];
  const calls: Call[] = [];
  const spawn: SpawnFn = (file, args, spawnOptions) => {
    const call: Call = { file, args, cwd: spawnOptions.cwd };
    if (file === 'pod') call.seen = readFileSync(path.join(dir, 'ios', 'Podfile'), 'utf8');
    calls.push(call);
    const child = new EventEmitter() as EventEmitter & ChildLike;
    (child as { stdout: unknown }).stdout = new EventEmitter();
    (child as { stderr: unknown }).stderr = new EventEmitter();
    setImmediate(() => child.emit('close', file === 'npm' ? (options.installCode ?? 0) : 0));
    return child;
  };
  const io = nodeIo({ cwd: dir, isTTY: false, env: {}, platform: options.platform ?? 'linux', tmpdir: () => scratch, out: (t) => void out.push(t), err: (t) => void err.push(t), spawn });
  const plans: Plan[] = [];
  const deps: RunDeps = {
    endpoints: ENDPOINTS,
    planner: async (ctx: PlanContext) => {
      const plan = await planBare(ctx);
      if (!ctx.probe) plans.push(plan);
      return plan;
    },
    login: async (_io, opts) => ({ ok: true, result: { key: opts.dryRun ? 'pk_live_xxxxxxxxxxxx' : KEY, source: opts.dryRun ? 'dry-run' : 'flag' } }),
  };
  const asked = { ...io, isTTY: true, confirm: async () => 'yes' as const };
  return { dir, io, out, err, calls, deps, plans, go: (argv = []) => run(['--yes', ...argv], io, deps), undoYes: () => undo(asked, { yes: false, dryRun: false }) };
}

const text = (a: App): string => a.out.join('') + a.err.join('');

describe.each(RN_IOS_FOUR)('the whole flow on the template %s (SW2-05.1 to .10)', (version) => {
  it('the plan joins the groups in this order: code, iOS, Android', async () => {
    const a = app(version);
    expect(await a.go()).toBe(0);
    expect(a.plans[0].items.map((item) => item.id)).toEqual([
      'config-file', 'root-hook', 'bg-handler',
      'ios-entitlements', 'ios-info-plist', 'ios-pbxproj', 'ios-appdelegate', 'ios-podfile',
      'android-manifest', 'gradle-root', 'gradle-app',
    ]);
    expect(a.plans[0].installs?.map((step) => step.id)).toEqual(['bare-install']);
  });

  it('every file the wizard edits only gets lines added, and no other file changes', async () => {
    const a = app(version);
    const before = snapshot(a.dir);
    expect(await a.go()).toBe(0);
    const after = snapshot(a.dir);
    const changed = changedFiles(before, after);
    const created = changed.filter((name) => before[name] === undefined && !name.endsWith('/'));
    expect(created.sort()).toEqual(['ios/HelloWorld/HelloWorld.entitlements', expect.stringMatching(/espresso-notify\.(ts|js)$/)].sort());
    const edited = changed.filter((name) => before[name] !== undefined && before[name] !== null);
    expect(edited.sort()).toEqual(
      ['App.tsx', 'android/app/build.gradle', 'android/app/src/main/AndroidManifest.xml', 'android/build.gradle', 'index.js', 'ios/HelloWorld.xcodeproj/project.pbxproj', 'ios/HelloWorld/AppDelegate.swift', 'ios/HelloWorld/Info.plist']
        .concat(version === '0.79.7' ? [] : ['ios/Podfile'])
        .sort(),
    );
    for (const name of edited) {
      const was = Buffer.from(before[name]!, 'base64').toString('utf8');
      const now = Buffer.from(after[name]!, 'base64').toString('utf8');
      expect(onlyAddsLines(was, now)).toBe(true);
    }
    const printed = a.out.join('');
    const diffLines = printed.split('\n').filter((line) => /^-[^-]/.test(line));
    expect(diffLines).toEqual([]);
  });

  it('--dry-run ends with the same code as the real run and writes nothing', async () => {
    const real = app(version);
    const realCode = await real.go();
    const dry = app(version);
    const before = snapshot(dry.dir);
    expect(await dry.go(['--dry-run'])).toBe(realCode);
    expect(snapshot(dry.dir)).toEqual(before);
    expect(dry.calls.filter((call) => call.file !== 'git')).toEqual([]);
  });

  it('a second run writes nothing', async () => {
    const a = app(version);
    expect(await a.go()).toBe(0);
    const after = snapshot(a.dir);
    expect(await a.go()).toBe(0);
    expect(snapshot(a.dir)).toEqual(after);
  });

  it('install and then --undo gives the tree back byte for byte', async () => {
    const a = app(version);
    const before = snapshot(a.dir);
    expect(await a.go()).toBe(0);
    expect(changedFiles(before, snapshot(a.dir)).length).toBeGreaterThan(5);
    expect(await a.undoYes()).toBe(0);
    expect(snapshot(a.dir)).toEqual(before);
  });

  it('--undo --yes takes out what only the wizard writes and leaves, lists and counts the lines a person also writes (WNM-09, WNM-10)', async () => {
    const a = app(version);
    expect(await a.go()).toBe(0);
    a.out.length = 0;
    const code = await a.go(['--undo']);
    const said = a.out.join('');
    expect(code).toBe(2);
    expect(said).toContain('remove this line by hand:');
    expect(readFileSync(path.join(a.dir, 'ios', 'HelloWorld', 'AppDelegate.swift'), 'utf8')).not.toContain('configure');
    expect(readFileSync(path.join(a.dir, 'App.tsx'), 'utf8')).not.toContain('usePushNotifications');
  });

  it.each(VARIANT_NAMES)('variant %s: install and --undo give the tree back byte for byte', async (variant) => {
    const a = app(version, { variant });
    const before = snapshot(a.dir);
    expect(await a.go()).toBe(0);
    expect(changedFiles(before, snapshot(a.dir)).length).toBeGreaterThan(5);
    expect(await a.undoYes()).toBe(0);
    expect(snapshot(a.dir)).toEqual(before);
  });
});

describe('the flow has no leftover from the old wizard (SW2-06.1)', () => {
  it('no folder of copies, no manifest and no line in .gitignore', async () => {
    const a = app('0.87.1');
    await a.go();
    const names = Object.keys(snapshot(a.dir));
    expect(names.filter((name) => /\.espresso-notify|backup/.test(name))).toEqual([]);
    expect(existsSync(path.join(a.dir, '.gitignore'))).toBe(false);
  });
});

describe('the install runs the package manager (SW2-05.1)', () => {
  it('runs npm install with the packages, in the folder of the app, and no file is written when it fails', async () => {
    const a = app('0.87.1', { installCode: 1 });
    const before = snapshot(a.dir);
    expect(await a.go()).toBe(2);
    expect(snapshot(a.dir)).toEqual(before);
    expect(a.calls.find((call) => call.file === 'npm')).toMatchObject({
      args: ['install', '--', '@espresso-notify/react-native', '@react-native-firebase/app@26', '@react-native-firebase/messaging@26', 'react-native-notify-kit'],
      cwd: a.dir,
    });
  });

  it('on React Native 0.79 Firebase goes in on the major 25', async () => {
    const a = app('0.79.7');
    await a.go();
    expect(a.calls.find((call) => call.file === 'npm')!.args).toEqual(
      expect.arrayContaining(['@react-native-firebase/app@25', '@react-native-firebase/messaging@25']),
    );
  });
});

describe('--skip-native and --skip-code (SW2-07.8)', () => {
  it('--skip-native installs and edits the code, leaves every native file and ends with 2 saying what it skipped', async () => {
    const a = app('0.87.1');
    const before = snapshot(a.dir);
    expect(await a.go(['--skip-native'])).toBe(2);
    const changed = changedFiles(before, snapshot(a.dir));
    expect(changed.filter((name) => /^(ios|android)\//.test(name))).toEqual([]);
    expect(changed).toEqual(expect.arrayContaining(['App.tsx', 'index.js']));
    expect(text(a)).toContain('--skip-native');
    expect(text(a)).not.toMatch(/\bDone\b/);
    expect(a.calls.some((call) => call.file === 'pod')).toBe(false);
  });

  it('--skip-native over an app whose native files are done already ends with 0', async () => {
    const a = app('0.87.1');
    expect(await a.go()).toBe(0);
    const done = snapshot(a.dir);
    expect(await a.go(['--skip-native'])).toBe(0);
    expect(snapshot(a.dir)).toEqual(done);
  });

  it('--skip-code writes no code, edits the native files and prints the hook with the key', async () => {
    const a = app('0.87.1');
    const before = snapshot(a.dir);
    expect(await a.go(['--skip-code'])).toBe(0);
    const changed = changedFiles(before, snapshot(a.dir));
    expect(changed).not.toContain('App.tsx');
    expect(changed).not.toContain('index.js');
    expect(changed.some((name) => /espresso-notify\.(ts|js)$/.test(name))).toBe(false);
    expect(changed).toContain('android/app/build.gradle');
    expect(a.out.join('')).toContain(`projectId: '${KEY}'`);
    expect(a.out.join('')).toContain('usePushNotifications');
  });
});

describe('an app name that leaves the app folder (SWS-09.6)', () => {
  it('a name of ../../x in app.json changes no file outside the app folder', async () => {
    const outside = path.join(scratch, 'outside-x');
    const a = app('0.87.1', {
      mutate: (dir) => {
        rmSync(path.join(dir, 'ios', 'HelloWorld.xcodeproj'), { recursive: true });
        writeFileSync(path.join(dir, 'app.json'), JSON.stringify({ name: '../../outside-x' }));
        mkdirSync(outside, { recursive: true });
        writeFileSync(path.join(outside, 'Info.plist'), '<plist><dict></dict></plist>');
      },
    });
    const before = snapshot(scratch);
    await a.go();
    const changed = changedFiles(before, snapshot(scratch)).filter((name) => name.startsWith('outside-x') || name.startsWith('app-') === false);
    expect(changed).toEqual([]);
    expect(readFileSync(path.join(outside, 'Info.plist'), 'utf8')).toBe('<plist><dict></dict></plist>');
    expect(existsSync(path.join(scratch, 'outside-x.entitlements'))).toBe(false);
  });
});

describe('groups: a member that is a step stops the others (SW2-05.8)', () => {
  it('a project file the wizard cannot read leaves Info.plist and the entitlements alone, and the run does not say Done', async () => {
    const a = app('0.87.1', { mutate: (dir) => writeFileSync(path.join(dir, 'ios/HelloWorld.xcodeproj/project.pbxproj'), 'not a project file') });
    const before = snapshot(a.dir);
    expect(await a.go()).toBe(2);
    const changed = changedFiles(before, snapshot(a.dir));
    expect(changed).not.toContain('ios/HelloWorld/Info.plist');
    expect(changed.some((name) => name.endsWith('.entitlements'))).toBe(false);
    expect(changed).toContain('android/app/build.gradle'); // the other groups are written
    expect(text(a)).not.toMatch(/\bDone\b/);
    expect(text(a)).toContain('Push Notifications');
  });

  it('a root Gradle file without buildscript leaves both Gradle files alone and prints both pieces', async () => {
    const a = app('0.87.1', { mutate: (dir) => writeFileSync(path.join(dir, 'android/build.gradle'), 'plugins {\n  id "com.android.application" version "8.1.0" apply false\n}\n') });
    const before = snapshot(a.dir);
    expect(await a.go()).toBe(2);
    const changed = changedFiles(before, snapshot(a.dir));
    expect(changed).not.toContain('android/build.gradle');
    expect(changed).not.toContain('android/app/build.gradle');
    expect(changed).toContain('android/app/src/main/AndroidManifest.xml');
    const said = text(a);
    expect(said).toContain('classpath("com.google.gms:google-services:4.5.0")');
    expect(said).toContain("apply plugin: 'com.google.gms.google-services'");
    expect(said).not.toMatch(/\bDone\b/);
  });

  it('an AppDelegate in a shape the wizard does not know keeps the Xcode project link off when the plist is there', async () => {
    const a = app('0.87.1', {
      mutate: (dir) => {
        writeFileSync(path.join(dir, 'ios/HelloWorld/AppDelegate.swift'), 'import UIKit\nclass AppDelegate {}\n');
        writeFileSync(path.join(dir, 'ios/HelloWorld/GoogleService-Info.plist'), '<plist></plist>');
      },
    });
    const before = snapshot(a.dir);
    expect(await a.go()).toBe(2);
    const pbx = Buffer.from(snapshot(a.dir)['ios/HelloWorld.xcodeproj/project.pbxproj']!, 'base64').toString('utf8');
    expect(pbx).not.toContain('GoogleService-Info.plist');
    expect(Buffer.from(before['ios/HelloWorld/AppDelegate.swift']!, 'base64').toString('utf8')).toBe(readFileSync(path.join(a.dir, 'ios/HelloWorld/AppDelegate.swift'), 'utf8'));
  });
});

describe('pod install (SW2-05.5, .12)', () => {
  it('--pods on macOS runs pod install in ios/ after the Podfile is written', async () => {
    const a = app('0.87.1', { platform: 'darwin' });
    expect(await a.go(['--pods'])).toBe(0);
    const pod = a.calls.find((call) => call.file === 'pod');
    expect(pod).toMatchObject({ args: ['install'], cwd: path.join(a.dir, 'ios') });
    expect(pod!.seen).toContain('use_frameworks! :linkage => :dynamic');
  });

  it('on another system it prints the command and counts nothing', async () => {
    const a = app('0.87.1');
    expect(await a.go(['--pods'])).toBe(0);
    expect(a.calls.some((call) => call.file === 'pod')).toBe(false);
    expect(a.out.join('')).toContain('pod install');
  });
});

describe('the 0.76 template (Objective-C++ app delegate), with React Native 0.79 installed on top (SW2-05.6)', () => {
  const install79 = (dir: string): void => {
    mkdirSync(path.join(dir, 'node_modules/react-native'), { recursive: true });
    writeFileSync(path.join(dir, 'node_modules/react-native/package.json'), '{"name":"react-native","version":"0.79.0"}');
  };

  it('Firebase is started in AppDelegate.mm, only lines are added, and --undo gives the tree back byte for byte', async () => {
    const a = app('0.76.9', { mutate: install79 });
    const before = snapshot(a.dir);
    expect(await a.go()).toBe(0);
    const after = snapshot(a.dir);
    const delegate = Buffer.from(after['ios/HelloWorld/AppDelegate.mm']!, 'base64').toString('utf8');
    expect(delegate).toContain('[FIRApp configure];');
    expect(onlyAddsLines(Buffer.from(before['ios/HelloWorld/AppDelegate.mm']!, 'base64').toString('utf8'), delegate)).toBe(true);
    expect(await a.undoYes()).toBe(0);
    expect(snapshot(a.dir)).toEqual(before);
  });
});

describe('apps that lack a native folder or a file the wizard edits (SW2-05.7, .8)', () => {
  it('an app without an ios folder: the iOS steps are left to the person, the Android files are edited, exit 0', async () => {
    const a = app('0.87.1', { mutate: (dir) => rmSync(path.join(dir, 'ios'), { recursive: true, force: true }) });
    const before = snapshot(a.dir);
    expect(await a.go()).toBe(0);
    expect(a.out.join('')).toContain('There is no ios/ folder');
    expect(changedFiles(before, snapshot(a.dir))).toEqual(expect.arrayContaining(['android/app/build.gradle', 'android/build.gradle', 'android/app/src/main/AndroidManifest.xml']));
    expect(changedFiles(before, snapshot(a.dir)).some((name) => name.startsWith('ios/'))).toBe(false);
  });

  it('an app without an android folder: the Android steps are left to the person, the iOS files are edited, exit 0', async () => {
    const a = app('0.87.1', { mutate: (dir) => rmSync(path.join(dir, 'android'), { recursive: true, force: true }) });
    const before = snapshot(a.dir);
    expect(await a.go()).toBe(0);
    expect(a.out.join('')).toContain('There is no android/ folder');
    expect(changedFiles(before, snapshot(a.dir))).toContain('ios/HelloWorld/Info.plist');
  });

  it('an AppDelegate that is not found is a step with the lines, and the run ends with 2', async () => {
    const a = app('0.87.1', { mutate: (dir) => rmSync(path.join(dir, 'ios/HelloWorld/AppDelegate.swift')) });
    expect(await a.go()).toBe(2);
    const said = a.out.join('');
    expect(said).toContain('import FirebaseCore');
    expect(said).toContain('FirebaseApp.configure()');
    expect(said).not.toMatch(/\bDone\b/);
  });

  it('a react-native range that cannot be read, with nothing installed, leaves a step and writes nothing', async () => {
    const a = app('0.87.1', {
      mutate: (dir) => writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'a', dependencies: { 'react-native': 'latest' } })),
    });
    const before = snapshot(a.dir);
    expect(await a.go()).toBe(2);
    expect(snapshot(a.dir)).toEqual(before);
    expect(a.out.join('')).toContain('could not tell the React Native version');
  });
});
