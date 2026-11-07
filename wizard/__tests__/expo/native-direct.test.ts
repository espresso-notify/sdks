import { planNativeDirect } from '../../src/expo/native-direct';
import { rig, type Rig } from '../helpers/io';
import { RN_FIXTURES } from '../helpers/rn';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const ROOT = '/work/app';
const ENTITLEMENTS_EMPTY = '<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0">\n  <dict/>\n</plist>';

/** The files of an app that Expo generated with native folders: the iOS and Android files of the 0.87.1 template stand for them. */
function nativeFiles(): Record<string, string> {
  const files: Record<string, string> = {};
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else {
        const rel = path.relative(path.join(RN_FIXTURES, '0.87.1'), full).split(path.sep).join('/');
        if (/^(ios|android)\//.test(rel)) files[`${ROOT}/${rel}`] = readFileSync(full, 'utf8');
      }
    }
  };
  walk(path.join(RN_FIXTURES, '0.87.1'));
  return files;
}

function setup(extra: Record<string, string> = {}, opts: { tty?: boolean; env?: Record<string, string> } = {}): Rig {
  return rig({ files: { [`${ROOT}/package.json`]: '{"name":"a","dependencies":{"expo":"~54.0.0"}}', ...nativeFiles(), ...extra }, tty: opts.tty, env: opts.env });
}

const ask = (r: Rig, options: { yes?: boolean; dryRun?: boolean; skipNative?: boolean } = {}, probe = false, folders = ['ios', 'android']) =>
  planNativeDirect({ io: r.io, root: ROOT, options: { yes: false, dryRun: false, skipNative: false, ...options }, probe, nativeFolders: folders });

describe('Expo apps that keep ios/ and android/ in the repository (SW2-04.9)', () => {
  it('folders that exist and are not in .gitignore start the question, which defaults to yes', async () => {
    const r = setup({}, { tty: true });
    r.confirms.push('yes');
    const plan = await ask(r);
    expect(r.asked).toHaveLength(1);
    expect(r.asked[0]).toContain('ios/ and android/ are in your repository');
    expect(r.asked[0]).toContain('npx expo prebuild');
    expect(plan.items.length).toBeGreaterThan(0);
  });

  it('with --yes it does not ask and applies', async () => {
    const r = setup({}, { tty: true });
    const plan = await ask(r, { yes: true });
    expect(r.asked).toEqual([]);
    expect(plan.items.some((item) => item.result.kind === 'edit')).toBe(true);
  });

  it('a no leaves the files and counts a line to check, with no item at all', async () => {
    const r = setup({}, { tty: true });
    r.confirms.push('no');
    const plan = await ask(r);
    expect(plan.items).toEqual([]);
    expect(plan.checks).toHaveLength(1);
    expect(plan.checks[0]).toContain('You chose not to edit ios/ and android/ directly');
    expect(plan.checks[0]).toContain('npx expo prebuild');
  });

  it.each(['/ios', 'ios', 'ios/', '/ios/', '/ios/*'])('a folder that .gitignore lists as "%s" is generated at each prebuild and is left alone', async (line) => {
    const r = setup({ [`${ROOT}/.gitignore`]: `node_modules/\n${line}\n/android\n` }, { tty: true });
    const plan = await ask(r);
    expect(plan.items).toEqual([]);
    expect(r.asked).toEqual([]);
  });

  it('one folder listed and the other not: the question names only the other, and only its files are planned', async () => {
    const r = setup({ [`${ROOT}/.gitignore`]: '/ios\n' }, { tty: true });
    r.confirms.push('yes');
    const plan = await ask(r);
    expect(r.asked[0]).toContain('android/ is in your repository');
    const ids = plan.items.map((item) => item.id);
    expect(ids).toEqual(['android-manifest', 'gradle-root', 'gradle-app']);
  });

  it('a comment or a negated line in .gitignore does not hide the folder', async () => {
    const r = setup({ [`${ROOT}/.gitignore`]: '# /ios\n!/android\n' });
    const plan = await ask(r);
    expect(plan.items.length).toBeGreaterThan(0);
  });

  it('plans the push capability, the permission and the Gradle plugin, and neither the Podfile nor the app delegate', async () => {
    const r = setup();
    const plan = await ask(r, { yes: true });
    const ids = plan.items.map((item) => item.id);
    expect(ids).toEqual(['ios-entitlements', 'ios-info-plist', 'ios-pbxproj', 'android-manifest', 'gradle-root', 'gradle-app']);
    expect(ids).not.toContain('ios-podfile');
    expect(ids).not.toContain('ios-appdelegate');
    expect(plan.items.every((item) => !/Podfile|AppDelegate/.test(item.file))).toBe(true);
  });

  it('--skip-native touches nothing', async () => {
    const r = setup();
    expect(await ask(r, { skipNative: true })).toEqual({ items: [], checks: [] });
  });

  it('while probing and in a dry run nothing is asked', async () => {
    const r = setup({}, { tty: true });
    await ask(r, {}, true);
    await ask(r, { dryRun: true });
    expect(r.asked).toEqual([]);
  });

  it('the closing says that the plugin counts only after `npx expo prebuild` and that --clean erases the edits', async () => {
    const r = setup();
    const plan = await ask(r, { yes: true });
    expect(plan.checks).toHaveLength(1);
    expect(plan.checks[0]).toContain('`npx expo prebuild`');
    expect(plan.checks[0]).toContain('--clean');
    expect(plan.checks[0]).toContain('erases these edits');
  });

  it('an empty entitlements file (what prebuild writes) is edited', async () => {
    const r = setup({ [`${ROOT}/ios/HelloWorld/HelloWorld.entitlements`]: ENTITLEMENTS_EMPTY });
    const plan = await ask(r, { yes: true });
    const item = plan.items.find((i) => i.id === 'ios-entitlements')!;
    expect(item.result.kind).toBe('edit');
  });

  it('a folder that holds no native project (a Podfile alone, an empty folder) is left alone, with no step and no question', async () => {
    const r = rig({ files: { [`${ROOT}/package.json`]: '{}', [`${ROOT}/ios/Podfile`]: '# pods\n', [`${ROOT}/android/build.gradle`]: '// gradle\n' }, tty: true });
    expect(await ask(r)).toEqual({ items: [], checks: [] });
    expect(r.asked).toEqual([]);
  });

  it('no native folder, no plan', async () => {
    const r = setup();
    expect(await ask(r, {}, false, [])).toEqual({ items: [], checks: [] });
  });
});
