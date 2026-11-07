import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { appLines, classpathLine, planGradle, planGradleApp, planGradleRoot, scan } from '../../../src/bare/android/gradle';
import { GOOGLE_SERVICES_VERSION } from '../../../src/bare/versions';
import { nodeEngineIo } from '../../../src/engine/io';
import { findBlocks } from '../../../src/engine/marks';
import { removeBlocks } from '../../../src/engine/markers';
import { applySplices, diffFromSplices, type EditResult } from '../../../src/engine/splice';
import { undo, type UndoIo } from '../../../src/engine/undo';
import { KTS_APP, KTS_ROOT } from '../../helpers/gradle-kts';
import { RN_IOS_FOUR, addedLines, onlyAddsLines, rnFixture } from '../../helpers/rn';
import { VARIANT_NAMES, variantOf } from '../../helpers/variants';

const ROOT = 'android/build.gradle';
const APP = 'android/app/build.gradle';
const CLASSPATH = `classpath("com.google.gms:google-services:${GOOGLE_SERVICES_VERSION}")`;
const GROOVY_APPLY = ["if (file(\"google-services.json\").exists()) {", "    apply plugin: 'com.google.gms.google-services'", '}'];

function edit(result: EditResult, before: string): string {
  if (result.kind !== 'edit') throw new Error(`not an edit: ${result.kind} ${'why' in result ? result.why : ''}`);
  return applySplices(Buffer.from(before), result.splices).toString('utf8');
}

describe('the version of the plugin', () => {
  it('is one constant, MAJOR.MINOR.PATCH, and it is the 4.5.0 that the Google Maven repository listed on 2026-11-04', () => {
    expect(GOOGLE_SERVICES_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    expect(GOOGLE_SERVICES_VERSION).toBe('4.5.0');
  });
});

describe.each(RN_IOS_FOUR)('Gradle of the template %s, Groovy (SW2-05.7, .8, SW2-06.1)', (version) => {
  const rootBefore = rnFixture(version, ROOT);
  const appBefore = rnFixture(version, APP);

  it('the classpath goes first inside buildscript { dependencies {, in a block of marks', () => {
    const after = edit(planGradleRoot(rootBefore, ROOT), rootBefore);
    const added = addedLines(rootBefore, after);
    expect(added).toHaveLength(3);
    expect(added[0]).toMatch(/^ {8}\/\/ @espresso-notify begin gradle-root sha:[0-9a-f]{12}$/);
    expect(added[1]).toBe(`        ${CLASSPATH}`);
    expect(added[2]).toBe('        // @espresso-notify end gradle-root');
    const lines = after.split('\n');
    const deps = lines.findIndex((line) => /^ {4}dependencies \{$/.test(line));
    expect(lines[deps + 1]).toContain('begin gradle-root');
    expect(lines.findIndex((line) => line.includes('end gradle-root'))).toBeLessThan(lines.findIndex((line) => line.includes('react-native-gradle-plugin')));
  });

  it('the guarded apply goes at the end of the app file, in a block of marks', () => {
    const after = edit(planGradleApp(appBefore, APP), appBefore);
    const added = addedLines(appBefore, after);
    expect(added).toHaveLength(5);
    expect(added[0]).toMatch(/^\/\/ @espresso-notify begin gradle-app sha:[0-9a-f]{12}$/);
    expect(added.slice(1, 4)).toEqual(GROOVY_APPLY);
    expect(added[4]).toBe('// @espresso-notify end gradle-app');
    expect(after.endsWith('// @espresso-notify end gradle-app\n')).toBe(true);
  });

  it('the plugin is applied only when google-services.json exists (0.1.0 applied it without the guard)', () => {
    const after = edit(planGradleApp(appBefore, APP), appBefore);
    expect(after).toContain('if (file("google-services.json").exists()) {');
    expect(after).not.toMatch(/^apply plugin: 'com\.google\.gms\.google-services'/m);
  });

  it('both diffs only add lines', () => {
    for (const [file, before, result] of [[ROOT, rootBefore, planGradleRoot(rootBefore, ROOT)], [APP, appBefore, planGradleApp(appBefore, APP)]] as const) {
      if (result.kind !== 'edit') throw new Error('expected an edit');
      const changed = diffFromSplices(file, Buffer.from(before), result.splices).split('\n').filter((l) => /^[+-]/.test(l) && !/^(\+\+\+|---) /.test(l));
      expect(changed.length).toBeGreaterThan(0);
      expect(changed.every((l) => l.startsWith('+'))).toBe(true);
      expect(onlyAddsLines(before, edit(result, before))).toBe(true);
    }
  });

  it('a second run is "already" for both', () => {
    const plan = planGradle({ text: edit(planGradleRoot(rootBefore, ROOT), rootBefore), file: ROOT }, { text: edit(planGradleApp(appBefore, APP), appBefore), file: APP });
    expect(plan.root.kind).toBe('already');
    expect(plan.app.kind).toBe('already');
  });

  it.each(['plain', ...VARIANT_NAMES] as const)('undo, variant %s: removeBlocks gives back the bytes of both files', (name) => {
    for (const [tag, before, planner, file] of [['gradle-root', rootBefore, planGradleRoot, ROOT], ['gradle-app', appBefore, planGradleApp, APP]] as const) {
      const text = variantOf(before, name);
      const after = edit(planner(text, file), text);
      const { blocks, malformed } = findBlocks(after, '//');
      expect(malformed).toEqual([]);
      expect(blocks.map((block) => block.tag)).toEqual([tag]);
      expect(applySplices(Buffer.from(after), removeBlocks(after, blocks).splices).equals(Buffer.from(text))).toBe(true);
      if (name === 'crlf') expect(after.replace(/\r\n/g, '')).not.toContain('\n');
    }
  });
});

describe('Kotlin DSL (.kts) (SW2-05.7)', () => {
  const ROOT_KTS = 'android/build.gradle.kts';
  const APP_KTS = 'android/app/build.gradle.kts';

  it('the equivalent forms go into both files', () => {
    const root = edit(planGradleRoot(KTS_ROOT, ROOT_KTS), KTS_ROOT);
    const app = edit(planGradleApp(KTS_APP, APP_KTS), KTS_APP);
    expect(addedLines(KTS_ROOT, root)[1]).toBe(`        ${CLASSPATH}`);
    expect(addedLines(KTS_APP, app).slice(1, 4)).toEqual(['if (file("google-services.json").exists()) {', '    apply(plugin = "com.google.gms.google-services")', '}']);
    expect(onlyAddsLines(KTS_ROOT, root)).toBe(true);
    expect(onlyAddsLines(KTS_APP, app)).toBe(true);
  });

  it('a second run is "already" and undo gives the bytes back', () => {
    const root = edit(planGradleRoot(KTS_ROOT, ROOT_KTS), KTS_ROOT);
    const app = edit(planGradleApp(KTS_APP, APP_KTS), KTS_APP);
    expect(planGradleRoot(root, ROOT_KTS).kind).toBe('already');
    expect(planGradleApp(app, APP_KTS).kind).toBe('already');
    for (const [before, after] of [[KTS_ROOT, root], [KTS_APP, app]]) {
      const { blocks } = findBlocks(after, '//');
      expect(applySplices(Buffer.from(after), removeBlocks(after, blocks).splices).equals(Buffer.from(before))).toBe(true);
    }
  });

  it('a plugins { id(...) } block that already has the plugin is "already"', () => {
    const app = KTS_APP.replace('id("com.facebook.react")', 'id("com.facebook.react")\n    id("com.google.gms.google-services")');
    expect(planGradleApp(app, APP_KTS).kind).toBe('already');
  });
});

describe('what the files may already have (SW2-05.7, .8)', () => {
  const rootBefore = rnFixture('0.79.7', ROOT);
  const appBefore = rnFixture('0.79.7', APP);

  it.each([
    ['classpath in double quotes', 'classpath("com.google.gms:google-services:4.3.15")'],
    ['classpath in single quotes, without parentheses', "classpath 'com.google.gms:google-services:4.4.0'"],
  ])('root: %s is "already", whatever the version', (_name, line) => {
    const text = rootBefore.replace('classpath("com.android.tools.build:gradle")', `${line}\n        classpath("com.android.tools.build:gradle")`);
    expect(planGradleRoot(text, ROOT).kind).toBe('already');
  });

  it.each([
    ['apply plugin, single quotes', "apply plugin: 'com.google.gms.google-services'"],
    ['apply plugin, double quotes', 'apply plugin: "com.google.gms.google-services"'],
    ['the guarded form of someone else', 'if (file("google-services.json").exists()) { apply plugin: "com.google.gms.google-services" }'],
    ['plugins block id', "plugins { id 'com.google.gms.google-services' }"],
  ])('app: %s is "already"', (_name, line) => {
    expect(planGradleApp(`${appBefore}\n${line}\n`, APP).kind).toBe('already');
  });

  it('a plugin named in a comment does not count', () => {
    const root = rootBefore.replace('buildscript {', '// classpath("com.google.gms:google-services:4.0.0")\n/* com.google.gms:google-services */\nbuildscript {');
    expect(planGradleRoot(root, ROOT).kind).toBe('edit');
    expect(planGradleApp(`${appBefore}\n// apply plugin: 'com.google.gms.google-services'\n`, APP).kind).toBe('edit');
  });

  it('a brace in a string or a comment does not move the anchor', () => {
    const root = rootBefore.replace('    repositories {', '    // {{{\n    def s = "}}}"\n    repositories {');
    const result = planGradleRoot(root, ROOT);
    expect(result.kind).toBe('edit');
    const lines = edit(result, root).split('\n');
    expect(lines[lines.findIndex((l) => /^ {4}dependencies \{$/.test(l)) + 1]).toContain('begin gradle-root');
  });

  it('a file that does not end with a line break gets the block after a break and still does not end with one', () => {
    const text = appBefore.replace(/\n$/, '');
    const after = edit(planGradleApp(text, APP), text);
    expect(after.endsWith('// @espresso-notify end gradle-app')).toBe(true);
    const { blocks } = findBlocks(after, '//');
    expect(applySplices(Buffer.from(after), removeBlocks(after, blocks).splices).equals(Buffer.from(text))).toBe(true);
  });

  it('a block of ours that the person edited is a manual step, not a rewrite', () => {
    const after = edit(planGradleApp(appBefore, APP), appBefore).replace("apply plugin: 'com.google.gms.google-services'", "apply plugin: 'com.google.gms.google-services' // mine");
    const result = planGradleApp(after, APP);
    expect(result.kind).toBe('manual');
    expect('splices' in result).toBe(false);
  });
});

describe('the group: both files or none (SW2-05.8)', () => {
  const rootBefore = rnFixture('0.79.7', ROOT);
  const appBefore = rnFixture('0.79.7', APP);

  it('without buildscript in the root file, nothing is written and both pieces come out as steps', () => {
    const root = 'plugins {\n    id("com.android.application") version "8.1.0" apply false\n}\n';
    const plan = planGradle({ text: root, file: ROOT }, { text: appBefore, file: APP });
    expect(plan.root.kind).toBe('manual');
    expect(plan.app.kind).toBe('manual');
    if (plan.root.kind !== 'manual' || plan.app.kind !== 'manual') return;
    expect(plan.root.snippet).toBe(CLASSPATH);
    expect(plan.app.snippet).toBe(GROOVY_APPLY.join('\n'));
    expect(plan.root.file).toBe(ROOT);
    expect(plan.app.file).toBe(APP);
    expect('splices' in plan.root).toBe(false);
    expect('splices' in plan.app).toBe(false);
  });

  it('an app file that is not an application module turns the root edit into a step too', () => {
    const plan = planGradle({ text: rootBefore, file: ROOT }, { text: "apply plugin: 'com.android.library'\n", file: APP });
    expect(plan.app.kind).toBe('manual');
    expect(plan.root.kind).toBe('manual');
    if (plan.root.kind === 'manual') expect(plan.root.snippet).toBe(CLASSPATH);
  });

  it.each([
    ['dependencies on one line', 'buildscript {\n    dependencies { classpath("x:y:1") }\n}\n'],
    ['an unbalanced buildscript', 'buildscript {\n    dependencies {\n'],
  ])('root with %s is a step with the classpath line', (_name, text) => {
    const result = planGradleRoot(text, ROOT);
    expect(result.kind).toBe('manual');
    if (result.kind === 'manual') expect(result.snippet).toBe(CLASSPATH);
  });

  it('when one file is "already" and the other is an edit, the edit stays', () => {
    const rootDone = edit(planGradleRoot(rootBefore, ROOT), rootBefore);
    const plan = planGradle({ text: rootDone, file: ROOT }, { text: appBefore, file: APP });
    expect(plan.root.kind).toBe('already');
    expect(plan.app.kind).toBe('edit');
  });

  it('the lines of the guarded apply are the ones the tests and the person see', () => {
    expect(appLines('groovy')).toEqual(GROOVY_APPLY);
    expect(classpathLine()).toBe(CLASSPATH);
  });
});

describe('scan', () => {
  it('blanks comments and the content of strings, keeps the length and the line breaks', () => {
    const text = "a { // b }\n/* c\n} */ d('}') \"e{\" '''f\n}'''\n";
    const { masked, code } = scan(text);
    expect(masked).toHaveLength(text.length);
    expect(masked.split('\n')).toHaveLength(text.split('\n').length);
    expect(masked).not.toMatch(/[bcef]/);
    expect(masked.match(/\{/g)).toHaveLength(1);
    expect(masked.match(/\}/g)).toBeNull();
    expect(code).toContain("d('}')");
  });
});

describe('--undo over the Gradle files (SW2-06.3)', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'wizard-gradle-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));
  const io = (): UndoIo => ({ ...nodeEngineIo(), cwd: dir, isTTY: false, out: () => undefined, err: () => undefined, confirm: async () => 'no' });
  const put = (rel: string, text: string): string => {
    const file = path.join(dir, rel);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, text);
    return file;
  };

  it.each(RN_IOS_FOUR)('%s (Groovy): both files go back to their bytes', async (version) => {
    const rootBefore = rnFixture(version, ROOT);
    const appBefore = rnFixture(version, APP);
    const rootFile = put(ROOT, edit(planGradleRoot(rootBefore, ROOT), rootBefore));
    const appFile = put(APP, edit(planGradleApp(appBefore, APP), appBefore));
    expect(await undo(io(), { yes: true, dryRun: false })).toBe(0);
    expect(readFileSync(rootFile, 'utf8')).toBe(rootBefore);
    expect(readFileSync(appFile, 'utf8')).toBe(appBefore);
  });

  it('Kotlin DSL: both files go back to their bytes', async () => {
    const rootFile = put('android/build.gradle.kts', edit(planGradleRoot(KTS_ROOT, 'android/build.gradle.kts'), KTS_ROOT));
    const appFile = put('android/app/build.gradle.kts', edit(planGradleApp(KTS_APP, 'android/app/build.gradle.kts'), KTS_APP));
    expect(await undo(io(), { yes: true, dryRun: false })).toBe(0);
    expect(existsSync(rootFile)).toBe(true);
    expect(readFileSync(rootFile, 'utf8')).toBe(KTS_ROOT);
    expect(readFileSync(appFile, 'utf8')).toBe(KTS_APP);
  });
});
