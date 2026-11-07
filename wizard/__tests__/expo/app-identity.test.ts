import { EventEmitter } from 'events';
import { removePluginFromJsonText } from '../../src/engine/json-insert';
import { applySplices, type EditResult } from '../../src/engine/splice';
import { planExpoConfig } from '../../src/expo/config-plugin';
import { EAS_INIT_COMMAND, planIdentity, runEasInit, type IdentityIo } from '../../src/expo/app-identity';
import type { SpawnFn } from '../../src/spawn';
import { rig } from '../helpers/io';

const ROOT = '/work/app';
const PLUGIN = '@espresso-notify/react-native';
const base = (expo: Record<string, unknown> = {}): string => `${JSON.stringify({ expo: { name: 'A', slug: 'a', ...expo } }, null, 2)}\n`;
const PKG = JSON.stringify({ name: 'app', dependencies: { expo: '~54.0.0' } });

function setup(config: string, extra: Record<string, string> = {}, opts: { answers?: string[]; tty?: boolean; env?: Record<string, string> } = {}) {
  const r = rig({ files: { [`${ROOT}/package.json`]: PKG, [`${ROOT}/app.json`]: config, ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [`${ROOT}/${k}`, v])) }, tty: opts.tty ?? true, env: opts.env });
  r.answers.push(...(opts.answers ?? []));
  return r;
}

const jsonOf = (config: string) => ({ name: 'app.json', text: config });

describe('the identity of the app (SW2-04.3)', () => {
  it('asks for a bundle identifier and an application id that are missing and writes what was typed, as text', async () => {
    const r = setup(base(), {}, { answers: ['com.example.app', 'com.example.app'] });
    const plan = await planIdentity({ io: r.io, root: ROOT, json: jsonOf(base()), dynamic: undefined, ask: true });
    expect(r.asked).toHaveLength(2);
    expect(r.asked[0]).toMatch(/iOS bundle identifier/);
    expect(r.asked[1]).toMatch(/Android application id/);
    expect(plan.sets.map((s) => [s.label, s.value])).toEqual([['ios.bundleIdentifier', 'com.example.app'], ['android.package', 'com.example.app']]);
    expect(plan.manual.filter((m) => /bundleIdentifier|package/.test(m.label))).toEqual([]);

    const config = planExpoConfig({ io: r.io, root: ROOT, expoAdded: new Map(), say: () => undefined, dryRun: false, sets: plan.sets });
    const edit = config.items[0].result as Extract<EditResult, { kind: 'edit' }>;
    const original = r.fs.files.get(`${ROOT}/app.json`)!;
    const after = applySplices(original, edit.splices).toString('utf8');
    const parsed = JSON.parse(after);
    expect(parsed.expo.ios.bundleIdentifier).toBe('com.example.app');
    expect(parsed.expo.android.package).toBe('com.example.app');
    expect(parsed.expo.plugins).toEqual([PLUGIN]);
    expect(parsed.expo.name).toBe('A');
    // every splice is a pure insertion and nothing else of the file moved
    expect(edit.splices.every((s) => s.start === s.end)).toBe(true);
  });

  it('an existing ios object gets only the member, in the layout of the file (tabs and CRLF)', async () => {
    const config = '{\r\n\t"expo": {\r\n\t\t"name": "A",\r\n\t\t"ios": {\r\n\t\t\t"supportsTablet": true\r\n\t\t}\r\n\t}\r\n}\r\n';
    const r = setup(config, {}, { answers: ['com.example.app', ''] });
    const plan = await planIdentity({ io: r.io, root: ROOT, json: jsonOf(config), dynamic: undefined, ask: true });
    const result = planExpoConfig({ io: r.io, root: ROOT, expoAdded: new Map([['app.json', []]]), say: () => undefined, dryRun: false, sets: plan.sets });
    const edit = result.items[0].result as Extract<EditResult, { kind: 'edit' }>;
    const after = applySplices(Buffer.from(config), edit.splices).toString('utf8');
    expect(after).toContain('\t\t\t"supportsTablet": true,\r\n\t\t\t"bundleIdentifier": "com.example.app"\r\n\t\t}');
    expect(after).not.toMatch(/[^\r]\n/);
  });

  it('with --yes or no terminal it asks nothing and leaves a manual step for each missing identifier (exit 2), inventing none', async () => {
    const r = setup(base(), {}, { tty: false });
    const plan = await planIdentity({ io: r.io, root: ROOT, json: jsonOf(base()), dynamic: undefined, ask: false });
    expect(r.asked).toEqual([]);
    expect(plan.sets).toEqual([]);
    expect(plan.manual.map((m) => m.label)).toEqual(expect.arrayContaining(['ios.bundleIdentifier', 'android.package']));
    expect(plan.manual.find((m) => m.label === 'ios.bundleIdentifier')!.line).toMatch(/never invents it/);
    expect(plan.missing).toBe(true);
  });

  it('an empty answer, or one that is not an identifier, is a manual step and not a guess', async () => {
    const r = setup(base(), {}, { answers: ['', 'not an id', 'still not', 'nope'] });
    const plan = await planIdentity({ io: r.io, root: ROOT, json: jsonOf(base()), dynamic: undefined, ask: true });
    expect(plan.sets).toEqual([]);
    expect(plan.manual.map((m) => m.label)).toEqual(expect.arrayContaining(['ios.bundleIdentifier', 'android.package']));
    expect(r.out.join('')).toMatch(/is not a valid application id/);
  });

  it('identifiers that are already set are not asked again', async () => {
    const config = base({ ios: { bundleIdentifier: 'com.example.app' }, android: { package: 'com.example.app' }, extra: { eas: { projectId: 'p' } } });
    const r = setup(config);
    const plan = await planIdentity({ io: r.io, root: ROOT, json: jsonOf(config), dynamic: undefined, ask: true });
    expect(r.asked).toEqual([]);
    expect(plan.missing).toBe(false);
    expect(plan.offerEas).toBe(false);
  });
});

describe('the EAS project (SW2-04.4)', () => {
  const config = base({ ios: { bundleIdentifier: 'com.example.app' }, android: { package: 'com.example.app' } });

  it('offers eas init when the project id is missing and a person can answer; without one it is the manual step of the guide', async () => {
    const r = setup(config);
    expect((await planIdentity({ io: r.io, root: ROOT, json: jsonOf(config), dynamic: undefined, ask: true })).offerEas).toBe(true);
    const none = await planIdentity({ io: r.io, root: ROOT, json: jsonOf(config), dynamic: undefined, ask: false });
    expect(none.offerEas).toBe(false);
    expect(none.manual.find((m) => m.id === 'eas-init')!.line).toContain(EAS_INIT_COMMAND);
  });

  function easIo(r: ReturnType<typeof setup>, behave: () => number, calls: { file: string; args: string[]; options: Record<string, unknown> }[]): IdentityIo {
    const spawn: SpawnFn = (file, args, options) => {
      calls.push({ file, args, options: options as unknown as Record<string, unknown> });
      const child = new EventEmitter() as EventEmitter & ReturnType<SpawnFn>;
      setImmediate(() => child.emit('close', behave()));
      return child;
    };
    return { ...r.io, spawn };
  }

  it('runs `npx eas-cli@latest init` with the terminal, puts app.json back and returns the id as text to insert; no credential is read or printed', async () => {
    const r = setup(config, {}, { env: { EXPO_TOKEN: 'secret-token-value' } });
    const calls: { file: string; args: string[]; options: Record<string, unknown> }[] = [];
    const written = JSON.stringify({ expo: { name: 'A', owner: 'my-team', extra: { eas: { projectId: 'abc-123' } } } });
    const io = easIo(r, () => {
      r.fs.files.set(`${ROOT}/app.json`, Buffer.from(written));
      return 0;
    }, calls);
    const result = await runEasInit(io, ROOT, 'app.json');
    expect(calls).toHaveLength(1);
    expect(calls[0].file).toBe('npx');
    expect(calls[0].args).toEqual(['eas-cli@latest', 'init']);
    expect(calls[0].options).toMatchObject({ cwd: ROOT, shell: false, stdio: 'inherit' });
    expect(result.ok).toBe(true);
    expect(result.sets.map((s) => [s.label, s.value])).toEqual([['extra.eas.projectId', 'abc-123'], ['owner', 'my-team']]);
    expect(r.fs.files.get(`${ROOT}/app.json`)!.toString()).toBe(config);
    const said = [...r.out, ...r.err, JSON.stringify(calls)].join('');
    expect(said).not.toContain('secret-token-value');

    const plan = planExpoConfig({ io: r.io, root: ROOT, expoAdded: new Map(), say: () => undefined, dryRun: false, sets: result.sets });
    const edit = plan.items[0].result as Extract<EditResult, { kind: 'edit' }>;
    const after = applySplices(Buffer.from(config), edit.splices).toString('utf8');
    expect(JSON.parse(after).expo.extra.eas.projectId).toBe('abc-123');
    expect(JSON.parse(after).expo.owner).toBe('my-team');
  });

  it('a command that fails or writes no id becomes the manual step, and app.json is as it was', async () => {
    for (const [code, rewrite] of [[1, true], [0, false]] as const) {
      const r = setup(config);
      const io = easIo(r, () => {
        if (rewrite) r.fs.files.set(`${ROOT}/app.json`, Buffer.from('{}'));
        return code;
      }, []);
      const result = await runEasInit(io, ROOT, 'app.json');
      expect(result.ok).toBe(false);
      expect(result.why).toContain(EAS_INIT_COMMAND);
      expect(result.sets).toEqual([]);
      expect(r.fs.files.get(`${ROOT}/app.json`)!.toString()).toBe(config);
    }
  });

  it('a command that cannot start is the manual step too', async () => {
    const r = setup(config);
    const io: IdentityIo = {
      ...r.io,
      spawn: () => {
        throw new Error('spawn npx ENOENT');
      },
    };
    const result = await runEasInit(io, ROOT, 'app.json');
    expect(result.ok).toBe(false);
    expect(result.why).toMatch(/could not start \(spawn npx ENOENT\)/);
  });
});

describe('the Firebase files (SW2-04.5, .6)', () => {
  const google = (pkg: string): string => JSON.stringify({ client: [{ client_info: { android_client_info: { package_name: pkg } } }] });
  const plist = (bundle: string): string => `<?xml version="1.0"?>\n<plist version="1.0">\n<dict>\n\t<key>BUNDLE_ID</key>\n\t<string>${bundle}</string>\n</dict>\n</plist>\n`;
  const identity = base({ ios: { bundleIdentifier: 'com.example.app' }, android: { package: 'com.example.app' }, extra: { eas: { projectId: 'p' } } });

  it('files in the app folder with no path in the config are linked as text, and the identifiers they carry are checked', async () => {
    const r = setup(identity, { 'google-services.json': google('com.example.app'), 'GoogleService-Info.plist': plist('com.example.app') });
    const plan = await planIdentity({ io: r.io, root: ROOT, json: jsonOf(identity), dynamic: undefined, ask: true });
    expect(plan.sets.map((s) => [s.label, s.value])).toEqual([['android.googleServicesFile', './google-services.json'], ['ios.googleServicesFile', './GoogleService-Info.plist']]);
    expect(plan.checks).toEqual([]);
    const config = planExpoConfig({ io: r.io, root: ROOT, expoAdded: new Map(), say: () => undefined, dryRun: false, sets: plan.sets });
    const edit = config.items[0].result as Extract<EditResult, { kind: 'edit' }>;
    const after = JSON.parse(applySplices(Buffer.from(identity), edit.splices).toString('utf8'));
    expect(after.expo.android.googleServicesFile).toBe('./google-services.json');
    expect(after.expo.ios.googleServicesFile).toBe('./GoogleService-Info.plist');
  });

  it('a different package_name or BUNDLE_ID is a warning for the closing, the file is not changed and the path is still linked', async () => {
    const files = { 'google-services.json': google('com.other.app'), 'GoogleService-Info.plist': plist('com.other.app') };
    const r = setup(identity, files);
    const before = { g: r.fs.files.get(`${ROOT}/google-services.json`)!.toString(), p: r.fs.files.get(`${ROOT}/GoogleService-Info.plist`)!.toString() };
    const plan = await planIdentity({ io: r.io, root: ROOT, json: jsonOf(identity), dynamic: undefined, ask: true });
    expect(plan.checks).toHaveLength(2);
    expect(plan.checks[0]).toMatch(/google-services\.json: its package_name \(com\.other\.app\) is not the android\.package of the app \(com\.example\.app\)/);
    expect(plan.checks[1]).toMatch(/GoogleService-Info\.plist: its BUNDLE_ID \(com\.other\.app\) is not the ios\.bundleIdentifier of the app \(com\.example\.app\)/);
    expect(r.fs.files.get(`${ROOT}/google-services.json`)!.toString()).toBe(before.g);
    expect(r.fs.files.get(`${ROOT}/GoogleService-Info.plist`)!.toString()).toBe(before.p);
    expect(plan.manual).toEqual([]);
  });

  it('a config that already points to the file keeps its path; the file it points to is the one checked', async () => {
    const config = base({ ios: { bundleIdentifier: 'com.example.app' }, android: { package: 'com.example.app', googleServicesFile: './firebase/google-services.json' }, extra: { eas: { projectId: 'p' } } });
    const r = setup(config, { 'firebase/google-services.json': google('com.other.app') });
    const plan = await planIdentity({ io: r.io, root: ROOT, json: jsonOf(config), dynamic: undefined, ask: true });
    expect(plan.sets).toEqual([]);
    expect(plan.checks).toHaveLength(1);
    expect(plan.checks[0]).toContain('firebase/google-services.json');
  });
});

describe('what the undo leaves (SW2-06.7)', () => {
  it('the typed identifiers, the project id and the file paths carry no mark: removing the plugin takes none of them', async () => {
    const config = base();
    const r = setup(config, { 'google-services.json': JSON.stringify({ client: [] }) }, { answers: ['com.example.app', 'com.example.app'] });
    const plan = await planIdentity({ io: r.io, root: ROOT, json: jsonOf(config), dynamic: undefined, ask: true });
    const sets = [...plan.sets, { path: ['extra', 'eas', 'projectId'], value: 'abc-123', label: 'extra.eas.projectId' }];
    const result = planExpoConfig({ io: r.io, root: ROOT, expoAdded: new Map(), say: () => undefined, dryRun: false, sets });
    const edit = result.items[0].result as Extract<EditResult, { kind: 'edit' }>;
    const after = applySplices(Buffer.from(config), edit.splices).toString('utf8');
    expect(after).not.toMatch(/@espresso-notify (begin|end|created)/);
    const back = removePluginFromJsonText(after, 'app.json');
    if (back.kind !== 'edit') throw new Error(`expected an edit, got ${back.kind}`);
    const undone = JSON.parse(applySplices(Buffer.from(after), back.splices).toString('utf8'));
    expect(undone.expo.plugins).toBeUndefined();
    expect(undone.expo.ios.bundleIdentifier).toBe('com.example.app');
    expect(undone.expo.android.package).toBe('com.example.app');
    expect(undone.expo.android.googleServicesFile).toBe('./google-services.json');
    expect(undone.expo.extra.eas.projectId).toBe('abc-123');
  });
});
