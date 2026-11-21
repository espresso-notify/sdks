import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { appLines, classpathLine, planGradle, planGradleApp, planGradleRoot, scan } from '../../../src/bare/android/gradle';
import { GOOGLE_SERVICES_VERSION } from '../../../src/bare/versions';
import { nodeEngineIo } from '../../../src/engine/io';
import { MARK_TEXT } from '../../../src/engine/insert';
import { markHash, stripMarkLines } from '../../../src/engine/marks';
import { applySplices, diffFromSplices, type EditResult } from '../../../src/engine/splice';
import { undo, type UndoIo } from '../../../src/engine/undo';
import { KTS_APP, KTS_ROOT } from '../../helpers/gradle-kts';
import { RN_IOS_FOUR, addedLines, onlyAddsLines, rnFixture } from '../../helpers/rn';
import { ownedIn, undoOwned } from '../../helpers/owned';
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

  it('the classpath goes first inside buildscript { dependencies {, as one line with no marker comment', () => {
    const after = edit(planGradleRoot(rootBefore, ROOT), rootBefore);
    expect(addedLines(rootBefore, after)).toEqual([`        ${CLASSPATH}`]);
    const lines = after.split('\n');
    const deps = lines.findIndex((line) => /^ {4}dependencies \{$/.test(line));
    expect(lines[deps + 1]).toBe(`        ${CLASSPATH}`);
    expect(lines.findIndex((line) => line.includes('google-services'))).toBeLessThan(lines.findIndex((line) => line.includes('react-native-gradle-plugin')));
    expect(MARK_TEXT.test(after)).toBe(false);
  });

  it('the guarded apply goes at the end of the app file, with no marker comment', () => {
    const after = edit(planGradleApp(appBefore, APP), appBefore);
    expect(addedLines(appBefore, after)).toEqual(GROOVY_APPLY);
    expect(after).toBe(`${appBefore}${GROOVY_APPLY.join('\n')}\n`);
    expect(MARK_TEXT.test(after)).toBe(false);
  });

  it('files of 0.2.0 (the lines between marks) read as done; only the mark lines go (WNM-15)', () => {
    for (const [tag, before, planner, file] of [['gradle-root', rootBefore, planGradleRoot, ROOT], ['gradle-app', appBefore, planGradleApp, APP]] as const) {
      const plain = edit(planner(before, file), before);
      const added = addedLines(before, plain);
      const indent = /^[ \t]*/.exec(added[0])![0];
      const body = added.join('\n');
      const old = plain.replace(`${body}\n`, `${indent}// @espresso-notify begin ${tag} sha:${markHash(body)}\n${body}\n${indent}// @espresso-notify end ${tag}\n`);
      expect(old).not.toBe(plain);
      expect(planner(old, file).kind).toBe('already');
      expect(applySplices(Buffer.from(old), stripMarkLines(old).splices).toString('utf8')).toBe(plain);
    }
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

  it.each(['plain', ...VARIANT_NAMES] as const)('undo, variant %s: the lines, recognised from the code, come out and give back the bytes of both files', (name) => {
    for (const [owned, before, planner, file] of [['gradle-root:generic', rootBefore, planGradleRoot, ROOT], ['gradle-app:distinctive', appBefore, planGradleApp, APP]] as const) {
      const text = variantOf(before, name);
      const after = edit(planner(text, file), text);
      expect(ownedIn(file, after).map((o) => `${o.id}:${o.class}`)).toEqual([owned]);
      expect(Buffer.from(undoOwned(after, file)).equals(Buffer.from(text))).toBe(true);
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
    expect(addedLines(KTS_ROOT, root)).toEqual([`        ${CLASSPATH}`]);
    expect(addedLines(KTS_APP, app)).toEqual(['if (file("google-services.json").exists()) {', '    apply(plugin = "com.google.gms.google-services")', '}']);
    expect(onlyAddsLines(KTS_ROOT, root)).toBe(true);
    expect(onlyAddsLines(KTS_APP, app)).toBe(true);
  });

  it('a second run is "already" and undo gives the bytes back', () => {
    const root = edit(planGradleRoot(KTS_ROOT, ROOT_KTS), KTS_ROOT);
    const app = edit(planGradleApp(KTS_APP, APP_KTS), KTS_APP);
    expect(planGradleRoot(root, ROOT_KTS).kind).toBe('already');
    expect(planGradleApp(app, APP_KTS).kind).toBe('already');
    for (const [before, after, file] of [[KTS_ROOT, root, ROOT_KTS], [KTS_APP, app, APP_KTS]]) {
      expect(Buffer.from(undoOwned(after, file)).equals(Buffer.from(before))).toBe(true);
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
    expect(lines[lines.findIndex((l) => /^ {4}dependencies \{$/.test(l)) + 1]).toBe(`        ${CLASSPATH}`);
  });

  it('a file that does not end with a line break gets the lines after a break and still does not end with one', () => {
    const text = appBefore.replace(/\n$/, '');
    const after = edit(planGradleApp(text, APP), text);
    expect(after.endsWith(GROOVY_APPLY[2])).toBe(true);
    expect(after).toBe(`${text}\n${GROOVY_APPLY.join('\n')}`);
    expect(Buffer.from(undoOwned(after, APP)).equals(Buffer.from(text))).toBe(true);
  });

  it('lines of ours that the person edited are the person\'s code: read as done, and --undo does not recognise them (WNM-05, WNM-12)', () => {
    const after = edit(planGradleApp(appBefore, APP), appBefore).replace("apply plugin: 'com.google.gms.google-services'", "apply plugin: 'com.google.gms.google-services' // mine");
    expect(planGradleApp(after, APP).kind).toBe('already');
    expect(ownedIn(APP, after)).toEqual([]);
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
  const io = (answer: 'yes' | 'no' = 'no'): UndoIo => ({ ...nodeEngineIo(), cwd: dir, isTTY: answer === 'yes', out: () => undefined, err: () => undefined, confirm: async () => answer });
  const put = (rel: string, text: string): string => {
    const file = path.join(dir, rel);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, text);
    return file;
  };

  it.each(RN_IOS_FOUR)('%s (Groovy): on a yes both files go back to their bytes', async (version) => {
    const rootBefore = rnFixture(version, ROOT);
    const appBefore = rnFixture(version, APP);
    const rootFile = put(ROOT, edit(planGradleRoot(rootBefore, ROOT), rootBefore));
    const appFile = put(APP, edit(planGradleApp(appBefore, APP), appBefore));
    expect(await undo(io('yes'), { yes: false, dryRun: false })).toBe(0);
    expect(readFileSync(rootFile, 'utf8')).toBe(rootBefore);
    expect(readFileSync(appFile, 'utf8')).toBe(appBefore);
  });

  it('with --yes the guarded apply goes (distinctive) and the classpath stays (generic), listed, exit 2 (WNM-09, WNM-10)', async () => {
    const rootBefore = rnFixture('0.87.1', ROOT);
    const appBefore = rnFixture('0.87.1', APP);
    const rootAfter = edit(planGradleRoot(rootBefore, ROOT), rootBefore);
    const rootFile = put(ROOT, rootAfter);
    const appFile = put(APP, edit(planGradleApp(appBefore, APP), appBefore));
    const out: string[] = [];
    expect(await undo({ ...io(), out: (line: string) => out.push(line) }, { yes: true, dryRun: false })).toBe(2);
    expect(readFileSync(appFile, 'utf8')).toBe(appBefore);
    expect(readFileSync(rootFile, 'utf8')).toBe(rootAfter);
    expect(out.join('\n')).toContain(CLASSPATH);
  });

  it('Kotlin DSL: on a yes both files go back to their bytes', async () => {
    const rootFile = put('android/build.gradle.kts', edit(planGradleRoot(KTS_ROOT, 'android/build.gradle.kts'), KTS_ROOT));
    const appFile = put('android/app/build.gradle.kts', edit(planGradleApp(KTS_APP, 'android/app/build.gradle.kts'), KTS_APP));
    expect(await undo(io('yes'), { yes: false, dryRun: false })).toBe(0);
    expect(existsSync(rootFile)).toBe(true);
    expect(readFileSync(rootFile, 'utf8')).toBe(KTS_ROOT);
    expect(readFileSync(appFile, 'utf8')).toBe(KTS_APP);
  });
});
