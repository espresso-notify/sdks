import { createHash } from 'crypto';
import * as realFs from 'fs';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { nodeEngineIo, type EngineFs } from '../../src/engine/io';
import { markHash, type Comment } from '../../src/engine/marks';
import { createdHeader, mergeBlock } from '../helpers/v020';
import { PLUGIN } from '../../src/engine/json-insert';
import { configContent } from '../../src/js/config-file';
import '../../src/js/owned';
import { addPluginsToJsonText } from '../../src/engine/json-insert';
import { applySplices } from '../../src/engine/splice';
import { registerUndoHandler, undo, type UndoArgs, type UndoFile, type UndoIo } from '../../src/engine/undo';
import { writeFileAtomic } from '../../src/engine/writer';

let scratch: string;
let tmpBefore: string | undefined;
beforeEach(() => {
  scratch = realpathSync(mkdtempSync(path.join(tmpdir(), 'wizard-undo-')));
  tmpBefore = process.env.TMPDIR;
  process.env.TMPDIR = mkdtempSync(path.join(scratch, 'sys-tmp-'));
});
afterEach(() => {
  if (tmpBefore === undefined) delete process.env.TMPDIR;
  else process.env.TMPDIR = tmpBefore;
  rmSync(scratch, { recursive: true, force: true });
});

const NAME = JSON.stringify(PLUGIN);

/** The project: a folder with these files. */
let projects = 0;
function project(files: Record<string, string>, name = `app-${(projects += 1)}`): string {
  const root = path.join(scratch, name);
  for (const [rel, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFileSync(path.join(root, rel), content);
  }
  mkdirSync(root, { recursive: true });
  return root;
}

/** The sha256 of every file under `root`, by relative path. Debris of a killed write (`.espresso-*.tmp`) is not part of the app. */
function tree(root: string): Record<string, string> {
  const result: Record<string, string> = {};
  const walk = (folder: string): void => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) {
        result[`${path.relative(root, full)}/`] = 'dir';
        walk(full);
      } else if (!/^\.espresso-[0-9a-f]+\.tmp$/.test(entry.name)) {
        result[path.relative(root, full)] = createHash('sha256').update(readFileSync(full)).digest('hex');
      }
    }
  };
  walk(root);
  return result;
}

interface Harness {
  io: UndoIo;
  out: string[];
  err: string[];
  questions: { question: string; defaultYes: boolean; allowAll?: boolean }[];
}

function harness(root: string, over: { tty?: boolean; answers?: ('yes' | 'no' | 'all')[]; fs?: EngineFs; cwd?: string } = {}): Harness {
  const out: string[] = [];
  const err: string[] = [];
  const questions: Harness['questions'] = [];
  const answers = [...(over.answers ?? [])];
  const io: UndoIo = {
    ...nodeEngineIo(),
    ...(over.fs ? { fs: over.fs } : {}),
    cwd: over.cwd ?? root,
    isTTY: over.tty ?? false,
    out: (text) => void out.push(text),
    err: (text) => void err.push(text),
    confirm: async (question, options) => {
      questions.push({ question, ...options });
      const next = answers.shift();
      if (!next) throw new Error(`unexpected question: ${question}`);
      return next;
    },
  };
  return { io, out, err, questions };
}

const args = (over: Partial<UndoArgs> = {}): UndoArgs => ({ yes: false, dryRun: false, ...over });
const text = (h: Harness): string => h.out.join('');

/** Inserts a block the way a flow does: mergeBlock, then the atomic write. */
async function install(root: string, rel: string, comment: Comment, tag: string, body: string, anchorOf: (content: string) => number, indent = ''): Promise<void> {
  const file = path.join(root, rel);
  const before = readFileSync(file, 'utf8');
  const result = mergeBlock(before, { file: rel, tag, comment, anchor: anchorOf(before), body, indent });
  if (result.kind !== 'edit') throw new Error(`${rel}: ${result.kind}`);
  await writeFileAtomic(nodeEngineIo(), file, applySplices(Buffer.from(before), result.splices), { root });
}

const TSX = 'import React from "react";\nexport default function App() {\n  return null;\n}\n';
const PODFILE = "platform :ios, '15.1'\ntarget 'App' do\n  use_react_native!\nend\n";
const PLIST =
  '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n<dict>\n\t<key>CFBundleName</key>\n\t<string>App</string>\n</dict>\n</plist>\n';

const installHook = (root: string) => install(root, 'src/App.tsx', '//', 'root-hook', '  usePush({ projectId });', (c) => c.indexOf('  return null;'), '  ');
const installPods = (root: string) => install(root, 'ios/Podfile', '#', 'podfile-frameworks', "  pod 'Espresso'", (c) => c.indexOf('  use_react_native!'), '  ');
const installPlist = (root: string) =>
  install(root, 'ios/App/Info.plist', '<!--', 'plist-bg-modes', '\t<key>UIBackgroundModes</key>\n\t<array>\n\t\t<string>remote-notification</string>\n\t</array>', (c) => c.indexOf('</dict>'));

async function appWithMarks(): Promise<{ root: string; initial: Record<string, string> }> {
  const root = project({ 'src/App.tsx': TSX, 'ios/Podfile': PODFILE, 'ios/App/Info.plist': PLIST, 'package.json': '{ "name": "app" }\n' });
  const initial = tree(root);
  await installHook(root);
  await installPods(root);
  await installPlist(root);
  expect(tree(root)).not.toEqual(initial);
  return { root, initial };
}

// feature: platform.installer
describe('undo removes the intact blocks, one file per mark style (SW2-06.3, .5)', () => {
  it('gives back the bytes of before in a // file, a # file and a <!-- --> file, lists them and exits 0', async () => {
    const { root, initial } = await appWithMarks();
    const h = harness(root);
    expect(await undo(h.io, args())).toBe(0);
    expect(tree(root)).toEqual(initial);
    const report = text(h);
    expect(report).toContain('Changed:');
    for (const rel of [path.join('src', 'App.tsx'), path.join('ios', 'Podfile'), path.join('ios', 'App', 'Info.plist')]) expect(report).toContain(`  ${rel}\n`);
    expect(report).toContain(`--- a/${path.join('src', 'App.tsx')}`);
    expect(report).not.toContain('left for you');
    expect(h.questions).toEqual([]);
  });

  it('asks per file when a person can answer, and a no keeps that file and exits 2', async () => {
    const { root } = await appWithMarks();
    const h = harness(root, { tty: true, answers: ['no', 'yes', 'yes'] });
    expect(await undo(h.io, args())).toBe(2);
    expect(h.questions).toHaveLength(3);
    expect(h.questions.every((q) => q.defaultYes)).toBe(true);
    // files go in path order: ios/App/Info.plist, ios/Podfile, src/App.tsx; the first answer was no
    expect(readFileSync(path.join(root, 'ios', 'App', 'Info.plist'), 'utf8')).toContain('@espresso-notify begin');
    expect(readFileSync(path.join(root, 'ios', 'Podfile'), 'utf8')).not.toContain('@espresso-notify');
    expect(readFileSync(path.join(root, 'src', 'App.tsx'), 'utf8')).not.toContain('@espresso-notify');
  });

  it('takes "all" as a yes for the next intact files', async () => {
    const { root, initial } = await appWithMarks();
    const h = harness(root, { tty: true, answers: ['all'] });
    expect(await undo(h.io, args())).toBe(0);
    expect(h.questions).toHaveLength(1);
    expect(tree(root)).toEqual(initial);
  });

  it('finds the marks of a file that moved to another folder', async () => {
    const { root, initial } = await appWithMarks();
    mkdirSync(path.join(root, 'src', 'screens'));
    realFs.renameSync(path.join(root, 'src', 'App.tsx'), path.join(root, 'src', 'screens', 'Home.tsx'));
    const h = harness(root);
    expect(await undo(h.io, args())).toBe(0);
    const moved = { ...initial };
    delete moved[path.join('src', 'App.tsx')];
    moved[path.join('src', 'screens', 'Home.tsx')] = initial[path.join('src', 'App.tsx')];
    moved[`${path.join('src', 'screens')}/`] = 'dir';
    expect(tree(root)).toEqual(moved);
  });

  it('resolves --app against the current folder', async () => {
    const { root, initial } = await appWithMarks();
    const h = harness(root, { cwd: scratch });
    expect(await undo(h.io, args({ app: path.relative(scratch, root) }))).toBe(0);
    expect(tree(root)).toEqual(initial);
  });
});

describe('a block the person edited, marks that are not well formed, a mark that is gone (SW2-06.4)', () => {
  const editedApp = async (): Promise<{ root: string; file: string; edited: string }> => {
    const root = project({ 'src/App.tsx': TSX });
    await installHook(root);
    const file = path.join(root, 'src', 'App.tsx');
    const edited = readFileSync(file, 'utf8').replace('projectId', 'myOwnId');
    writeFileSync(file, edited);
    return { root, file, edited };
  };

  it('with a person at the terminal shows the diff of the removal and asks, the default being no', async () => {
    const { root, file, edited } = await editedApp();
    const h = harness(root, { tty: true, answers: ['no'] });
    expect(await undo(h.io, args())).toBe(2);
    expect(h.questions).toHaveLength(1);
    expect(h.questions[0]).toMatchObject({ defaultYes: false });
    expect(h.questions[0].question).toContain('was edited after the wizard wrote it');
    expect(text(h)).toContain('-  // @espresso-notify begin root-hook');
    expect(text(h)).toContain('-  usePush({ myOwnId });');
    expect(readFileSync(file, 'utf8')).toBe(edited);
    expect(text(h)).toContain('1 thing left for you');
  });

  it('removes it after a yes', async () => {
    const { root, file } = await editedApp();
    const h = harness(root, { tty: true, answers: ['yes'] });
    expect(await undo(h.io, args())).toBe(0);
    expect(readFileSync(file, 'utf8')).toBe(TSX);
  });

  it('without a terminal leaves the file, lists it as a manual step and exits 2', async () => {
    const { root, file, edited } = await editedApp();
    const h = harness(root);
    expect(await undo(h.io, args())).toBe(2);
    expect(readFileSync(file, 'utf8')).toBe(edited);
    expect(text(h)).toContain('was edited after the wizard wrote it');
    expect(text(h)).toContain('left for you');
  });

  it('with --yes never removes an edited block, even at a terminal, and asks nothing', async () => {
    const { root, file, edited } = await editedApp();
    const h = harness(root, { tty: true });
    expect(await undo(h.io, args({ yes: true }))).toBe(2);
    expect(readFileSync(file, 'utf8')).toBe(edited);
    expect(h.questions).toEqual([]);
  });

  it('removes the intact block of a file and asks only about the edited one', async () => {
    const root = project({ 'src/App.tsx': TSX });
    await installHook(root);
    await install(root, 'src/App.tsx', '//', 'bg-handler', "  onBackground('x');", (c) => c.indexOf('export default'));
    const file = path.join(root, 'src', 'App.tsx');
    writeFileSync(file, readFileSync(file, 'utf8').replace('projectId', 'myOwnId'));
    const h = harness(root, { tty: true, answers: ['yes', 'no'] });
    expect(await undo(h.io, args())).toBe(2);
    const after = readFileSync(file, 'utf8');
    expect(after).not.toContain('bg-handler');
    expect(after).toContain('root-hook');
    expect(after).toContain('myOwnId');
  });

  it.each([
    ['a begin without an end', '// @espresso-notify begin root-hook sha:0123456789ab\nusePush();\n', /never ends/],
    ['an end without a begin', '// @espresso-notify end root-hook\n', /has no start/],
    ['a tag written twice', '// @espresso-notify begin a sha:' + markHash('x\n') + '\nx\n// @espresso-notify end a\n// @espresso-notify begin a sha:' + markHash('y\n') + '\ny\n// @espresso-notify end a\n', /written twice/],
    ['blocks inside each other', '// @espresso-notify begin a sha:0123456789ab\n// @espresso-notify begin b sha:0123456789ab\n// @espresso-notify end b\n// @espresso-notify end a\n', /inside another block/],
  ])('%s: the file is left as it is, in every mode, and exit is 2', async (_label, content, why) => {
    const original = `const before = 1;\n${content}const after = 2;\n`;
    for (const mode of [{ tty: false }, { tty: true }]) {
      for (const yes of [false, true]) {
        const root = project({ 'src/App.ts': original }, `malformed-${mode.tty}-${yes}`);
        const h = harness(root, { tty: mode.tty });
        expect(await undo(h.io, args({ yes }))).toBe(2);
        expect(readFileSync(path.join(root, 'src', 'App.ts'), 'utf8')).toBe(original);
        expect(text(h)).toMatch(why);
        expect(h.questions).toEqual([]);
      }
    }
  });

  it('does not pretend to remove what has no mark: a file a tool stripped of its comments stays as it is', async () => {
    const { root, initial } = await appWithMarks();
    const plist = path.join(root, 'ios', 'App', 'Info.plist');
    const stripped = readFileSync(plist, 'utf8').replace(/\t?<!-- @espresso-notify [^>]*-->\n/g, '');
    writeFileSync(plist, stripped);
    const h = harness(root);
    expect(await undo(h.io, args())).toBe(0);
    expect(readFileSync(plist, 'utf8')).toBe(stripped);
    const after = tree(root);
    expect(after[path.join('src', 'App.tsx')]).toBe(initial[path.join('src', 'App.tsx')]);
    expect(after[path.join('ios', 'Podfile')]).toBe(initial[path.join('ios', 'Podfile')]);
  });
});

describe('files the wizard created (SW2-06.2, .3, .4)', () => {
  const CONFIG = 'export const ESPRESSO_PUBLIC_KEY = "pk_live_xxxxxxxxxxxx";\n';
  const created = (root: string, rel: string, dirNew: boolean, content = CONFIG): string => {
    const file = path.join(root, rel);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, `${createdHeader('//', content, dirNew)}\n${content}`);
    return file;
  };

  it('deletes a file whose hash matches and the folder it created when the folder is empty', async () => {
    const root = project({ 'package.json': '{}' });
    created(root, 'src/config/espresso-notify.ts', true);
    const h = harness(root);
    expect(await undo(h.io, args())).toBe(0);
    expect(existsSync(path.join(root, 'src', 'config'))).toBe(false);
    expect(existsSync(path.join(root, 'src'))).toBe(true);
    expect(text(h)).toContain(`Deleted:\n  ${path.join('src', 'config', 'espresso-notify.ts')}\n`);
    expect(text(h)).toContain('Removed the empty folder');
  });

  it('keeps a folder that has another file in it, and a folder that already existed', async () => {
    const root = project({ 'src/config/other.ts': 'export {};\n', 'lib/keep.ts': 'export {};\n' });
    created(root, 'src/config/espresso-notify.ts', true);
    created(root, 'lib/espresso-notify.ts', false);
    const h = harness(root);
    expect(await undo(h.io, args())).toBe(0);
    expect(existsSync(path.join(root, 'src', 'config', 'espresso-notify.ts'))).toBe(false);
    expect(existsSync(path.join(root, 'src', 'config', 'other.ts'))).toBe(true);
    expect(existsSync(path.join(root, 'lib', 'espresso-notify.ts'))).toBe(false);
    expect(existsSync(path.join(root, 'lib', 'keep.ts'))).toBe(true);
    expect(text(h)).not.toContain('Removed the empty folder');
  });

  it('SW2-06.3: keeps a dir:existing folder even when deleting the file left it empty, and removes a dir:new folder only when it is empty', async () => {
    const root = project({ 'package.json': '{}', 'other/keep.ts': 'export {};\n' });
    created(root, 'lib/espresso-notify.ts', false); // lib held only this file, and it existed before the wizard
    created(root, 'fresh/espresso-notify.ts', true); // fresh was made by the wizard
    created(root, 'other/espresso-notify.ts', true); // made by the wizard, but the person put a file in it since
    const h = harness(root);
    expect(await undo(h.io, args())).toBe(0);
    expect(existsSync(path.join(root, 'lib', 'espresso-notify.ts'))).toBe(false);
    expect(existsSync(path.join(root, 'lib'))).toBe(true);
    expect(readdirSync(path.join(root, 'lib'))).toEqual([]);
    expect(existsSync(path.join(root, 'fresh'))).toBe(false);
    expect(existsSync(path.join(root, 'other', 'keep.ts'))).toBe(true);
    expect(existsSync(path.join(root, 'other'))).toBe(true);
  });

  it('a file whose content changed asks (default no) or, without a terminal, stays', async () => {
    const root = project({ 'package.json': '{}' });
    const file = created(root, 'config/espresso-notify.ts', true);
    writeFileSync(file, readFileSync(file, 'utf8').replace('xxxxxxxxxxxx', 'yyyyyyyyyyyy'));
    const quiet = harness(root);
    expect(await undo(quiet.io, args())).toBe(2);
    expect(existsSync(file)).toBe(true);

    const no = harness(root, { tty: true, answers: ['no'] });
    expect(await undo(no.io, args())).toBe(2);
    expect(no.questions[0]).toMatchObject({ defaultYes: false });
    expect(existsSync(file)).toBe(true);

    const yes = harness(root, { tty: true, answers: ['yes'] });
    expect(await undo(yes.io, args())).toBe(0);
    expect(existsSync(file)).toBe(false);
    expect(existsSync(path.join(root, 'config'))).toBe(false);
  });

  it('with --yes does not delete a file the person changed', async () => {
    const root = project({ 'package.json': '{}' });
    const file = created(root, 'config/espresso-notify.ts', false);
    writeFileSync(file, `${readFileSync(file, 'utf8')}// mine\n`);
    expect(await undo(harness(root).io, args({ yes: true }))).toBe(2);
    expect(existsSync(file)).toBe(true);
  });
});

describe('the plugin element in app.json (SW2-06.11, .12)', () => {
  const APP = '{\n  "expo": {\n    "name": "App",\n    "plugins": [\n      "expo-router"\n    ]\n  }\n}\n';
  const withPlugin = (base: string): string => {
    const result = addPluginsToJsonText(base);
    if ('problem' in result) throw new Error(result.problem);
    return result.text;
  };

  it('takes out the exact element when another mark of the wizard exists', async () => {
    const root = project({ 'src/App.tsx': TSX, 'app.json': APP });
    await installHook(root);
    writeFileSync(path.join(root, 'app.json'), withPlugin(APP));
    const h = harness(root);
    expect(await undo(h.io, args())).toBe(0);
    expect(readFileSync(path.join(root, 'app.json'), 'utf8')).toBe(APP);
    expect(readFileSync(path.join(root, 'src', 'App.tsx'), 'utf8')).toBe(TSX);
  });

  it('alone, it is shown and asked with default yes (only the wizard\'s setup names it, owner answer B); a no keeps it and exits 2', async () => {
    const root = project({ 'app.json': withPlugin(APP) });
    const h = harness(root, { tty: true, answers: ['no'] });
    expect(await undo(h.io, args())).toBe(2);
    expect(h.questions).toHaveLength(1);
    expect(h.questions[0]).toMatchObject({ defaultYes: true });
    expect(text(h)).toContain(`+      ${NAME}`.replace('+', '-'));
    expect(readFileSync(path.join(root, 'app.json'), 'utf8')).toBe(withPlugin(APP));
  });

  it('alone, a yes removes it', async () => {
    const root = project({ 'app.json': withPlugin(APP) });
    const h = harness(root, { tty: true, answers: ['yes'] });
    expect(await undo(h.io, args())).toBe(0);
    expect(readFileSync(path.join(root, 'app.json'), 'utf8')).toBe(APP);
  });

  it.each([
    ['without a terminal', { tty: false }, false],
    ['with --yes at a terminal', { tty: true }, true],
  ])('alone, %s, it is removed (distinctive) and the exit is 0 (WNM-09)', async (_label, mode, yes) => {
    const root = project({ 'app.json': withPlugin(APP) });
    const h = harness(root, mode);
    expect(await undo(h.io, args({ yes }))).toBe(0);
    expect(readFileSync(path.join(root, 'app.json'), 'utf8')).toBe(APP);
    expect(h.questions).toEqual([]);
  });

  it('handles app.config.json like app.json, and leaves a json that does not list the plugin out of it', async () => {
    const root = project({ 'app.config.json': withPlugin(APP), 'app.json': APP, 'src/App.tsx': TSX });
    await installHook(root);
    expect(await undo(harness(root).io, args())).toBe(0);
    expect(readFileSync(path.join(root, 'app.config.json'), 'utf8')).toBe(APP);
    expect(readFileSync(path.join(root, 'app.json'), 'utf8')).toBe(APP);
  });
});

describe('the plugin in a config written as code (WAC-11)', () => {
  it.each(['app.config.ts', 'app.config.js', 'app.config.mjs', 'app.config.cjs'])('%s: --undo removes the element of the SDK only, without a question with --yes, and keeps the plugins Expo added; a second --undo finds nothing there', async (name) => {
    const before = 'export default ({ config }) => ({\n  ...config,\n  plugins: [\n    ...(config.plugins ?? []),\n    "expo-localization",\n  ],\n});\n';
    const edited = before.replace('    "expo-localization",\n', `    ${NAME},\n    "expo-localization",\n`);
    const root = project({ [name]: edited, 'package.json': '{ "name": "app" }\n' });
    const h = harness(root, { tty: true });
    expect(await undo(h.io, args({ yes: true }))).toBe(0);
    expect(readFileSync(path.join(root, name), 'utf8')).toBe(before);
    expect(h.questions).toEqual([]);
    expect(text(h)).toContain(name);
  });

  it('the plugins member the wizard added goes as a whole when the SDK was all it held', async () => {
    const before = 'export default {\n  name: "A",\n};\n';
    const root = project({ 'app.config.ts': `export default {\n  plugins: [\n    ${NAME},\n  ],\n  name: "A",\n};\n` });
    expect(await undo(harness(root).io, args())).toBe(0);
    expect(readFileSync(path.join(root, 'app.config.ts'), 'utf8')).toBe(before);
  });
});

describe('the wizard\'s code without marks, found from the code (WNM-08, WNM-09, WNM-11, WNM-12)', () => {
  const KEY_FILE = configContent('pk_live_xxxxxxxxxxxx');
  const HOOKED = [
    'import React from "react";',
    "import { usePushNotifications } from '@espresso-notify/react-native/hooks';",
    "import { ESPRESSO_PUBLIC_KEY } from '../config/espresso-notify';",
    'export default function App() {',
    '  usePushNotifications({ projectId: ESPRESSO_PUBLIC_KEY });',
    '  return null;',
    '}',
    '',
  ].join('\n');

  it('shows the removal, takes the hook and its imports out after a yes, deletes the key file (its template) and its folder', async () => {
    const root = project({ 'src/App.tsx': HOOKED, 'config/espresso-notify.ts': KEY_FILE });
    const h = harness(root, { tty: true, answers: ['yes', 'yes'] });
    expect(await undo(h.io, args())).toBe(0);
    expect(h.questions.map((q) => q.defaultYes)).toEqual([true, true]);
    expect(text(h)).toContain("-  usePushNotifications({ projectId: ESPRESSO_PUBLIC_KEY });");
    expect(readFileSync(path.join(root, 'src', 'App.tsx'), 'utf8')).toBe(TSX);
    expect(existsSync(path.join(root, 'config'))).toBe(false);
  });

  it('with --yes does the same and asks nothing', async () => {
    const root = project({ 'src/App.tsx': HOOKED, 'config/espresso-notify.ts': KEY_FILE });
    const h = harness(root, { tty: true });
    expect(await undo(h.io, args({ yes: true }))).toBe(0);
    expect(h.questions).toEqual([]);
    expect(readFileSync(path.join(root, 'src', 'App.tsx'), 'utf8')).toBe(TSX);
  });

  it('a hook call the person changed is not removed, even with --yes: it is listed as a line to remove by hand and the exit is 2', async () => {
    const edited = HOOKED.replace('usePushNotifications({ projectId: ESPRESSO_PUBLIC_KEY });', 'usePushNotifications({ projectId: ESPRESSO_PUBLIC_KEY, debug: true });');
    const root = project({ 'src/App.tsx': edited });
    const h = harness(root, { tty: true });
    expect(await undo(h.io, args({ yes: true }))).toBe(2);
    expect(readFileSync(path.join(root, 'src', 'App.tsx'), 'utf8')).toBe(edited);
    expect(text(h)).toContain('remove this line by hand: usePushNotifications({ projectId: ESPRESSO_PUBLIC_KEY, debug: true });');
    expect(text(h)).toContain("remove this line by hand: import { usePushNotifications } from '@espresso-notify/react-native/hooks';");
  });

  it('the same text inside a comment is nothing to undo', async () => {
    const root = project({ 'src/App.tsx': `// usePushNotifications({ projectId: ESPRESSO_PUBLIC_KEY });\n${TSX}` });
    expect(await undo(harness(root).io, args())).toBe(1);
  });
});

describe('nothing to undo (SW2-06.6)', () => {
  it('says so, suggests git status and git checkout, and exits 1', async () => {
    const root = project({ 'src/App.tsx': TSX, 'app.json': '{ "expo": { "name": "App" } }\n' });
    const h = harness(root);
    expect(await undo(h.io, args())).toBe(1);
    expect(text(h)).toContain('nothing to undo');
    expect(text(h)).toContain('git status');
    expect(text(h)).toContain('git checkout -- <files>');
    expect(tree(root)).toEqual(tree(root));
  });

  it('a second --undo after a complete one says the same', async () => {
    const root = project({ 'src/App.tsx': TSX });
    await installHook(root);
    expect(await undo(harness(root).io, args())).toBe(0);
    const second = harness(root);
    expect(await undo(second.io, args())).toBe(1);
    expect(text(second)).toContain('git checkout -- <files>');
  });
});

describe('what the undo says at the end (SW2-06.7, .8)', () => {
  const closing = async (files: Record<string, string>, over: Partial<UndoArgs> = {}, git = true): Promise<string> => {
    const root = project({ 'src/App.tsx': TSX, ...files });
    if (git) mkdirSync(path.join(root, '.git'));
    await installHook(root);
    const h = harness(root);
    await undo(h.io, args(over));
    return text(h);
  };
  const pkg = JSON.stringify({ dependencies: { '@espresso-notify/react-native': '^0.2.0', 'expo-notifications': '~0.31.0', 'left-pad': '1.0.0' }, devDependencies: { 'react-native-notify-kit': '1.0.0' } });

  it('says what it did not touch, prints the uninstall command for the packages that are in package.json and what stays', async () => {
    const report = await closing({ 'package.json': pkg, 'yarn.lock': '' });
    expect(report).toContain('Not touched: package.json, the lock file, Podfile.lock, node_modules and Pods.');
    expect(report).toContain('yarn remove @espresso-notify/react-native expo-notifications react-native-notify-kit\n');
    expect(report).not.toContain('left-pad');
    expect(report).not.toContain('expo-secure-store');
    expect(report).toContain('`git diff package.json` shows which of them you already had.');
    expect(report).toContain('ios.bundleIdentifier, android.package, googleServicesFile and extra.eas.projectId');
  });

  it.each([
    ['package-lock.json', 'npm uninstall'],
    ['pnpm-lock.yaml', 'pnpm remove'],
    ['bun.lock', 'bun remove'],
  ])('uses the manager of %s', async (lock, command) => {
    expect(await closing({ 'package.json': pkg, [lock]: '' })).toContain(`${command} @espresso-notify/react-native`);
  });

  it('uses npm when no lock file or several of them say nothing, and --pm when given', async () => {
    expect(await closing({ 'package.json': pkg })).toContain('npm uninstall @espresso');
    expect(await closing({ 'package.json': pkg, 'yarn.lock': '', 'pnpm-lock.yaml': '' })).toContain('npm uninstall @espresso');
    expect(await closing({ 'package.json': pkg, 'yarn.lock': '', 'pnpm-lock.yaml': '' }, { pm: 'pnpm' })).toContain('pnpm remove @espresso');
  });

  it('adds pod install when there is an ios/Podfile, and prints no command when no package is listed', async () => {
    expect(await closing({ 'package.json': pkg, 'ios/Podfile': PODFILE })).toContain('then run `pod install` in the ios folder.');
    const none = await closing({ 'package.json': '{ "dependencies": { "left-pad": "1.0.0" } }' });
    expect(none).not.toContain('uninstall');
    expect(none).not.toContain('remove ');
  });

  it('names the files git can put back inside a repository, and says nothing about git outside one', async () => {
    const inside = await closing({ 'package.json': pkg });
    expect(inside).toContain('`git diff` shows what changed');
    expect(inside).toContain(`\`git checkout -- ${path.join('src', 'App.tsx')}\``);
    const outside = await closing({ 'package.json': pkg }, {}, false);
    expect(outside).not.toContain('git diff`');
  });
});

describe('--dry-run (SW2-06.10)', () => {
  /** A fs that records every call that could change the disk. */
  function spied(): { fs: EngineFs; writes: string[] } {
    const writes: string[] = [];
    const fs = new Proxy(realFs, {
      get(target, property) {
        const value = (target as unknown as Record<string, unknown>)[property as string];
        if (typeof value !== 'function') return value;
        return (...a: unknown[]) => {
          if (/write|rename|unlink|rmdir|rm$|mkdir|chmod|copy|symlink|truncate|append/i.test(String(property))) writes.push(String(property));
          return (value as (...x: unknown[]) => unknown)(...a);
        };
      },
    }) as unknown as EngineFs;
    return { fs, writes };
  }

  const scenarios: [string, () => Promise<string>, number][] = [
    ['intact blocks and a created file', async () => {
      const { root } = await appWithMarks();
      writeFileSync(path.join(root, 'config.ts'), `${createdHeader('//', 'export const A = 1;\n', false)}\nexport const A = 1;\n`);
      return root;
    }, 0],
    ['an edited block', async () => {
      const root = project({ 'src/App.tsx': TSX });
      await installHook(root);
      const file = path.join(root, 'src', 'App.tsx');
      writeFileSync(file, readFileSync(file, 'utf8').replace('projectId', 'mine'));
      return root;
    }, 2],
    ['the plugin line alone', async () => {
      const result = addPluginsToJsonText('{ "expo": { "name": "A" } }\n');
      return project({ 'app.json': 'text' in result ? result.text : '' });
    }, 0],
    ['no mark at all', async () => project({ 'src/App.tsx': TSX }), 1],
  ];

  it.each(scenarios)('writes, creates and deletes nothing, and exits with the code the real run exits with: %s', async (_label, build, code) => {
    const root = await build();
    const before = tree(root);
    const dry = spied();
    const h = harness(root, { fs: dry.fs, tty: true });
    expect(await undo(h.io, args({ dryRun: true }))).toBe(code);
    expect(dry.writes).toEqual([]);
    expect(tree(root)).toEqual(before);
    expect(h.questions).toEqual([]);
    if (code !== 1) expect(text(h)).toContain('Dry run: nothing was written.');

    const real = harness(root);
    expect(await undo(real.io, args())).toBe(code);
  });
});

describe('the result is checked before it is written (SW2-06.5, R22)', () => {
  const TS_BEFORE = 'export function f() {\n  return 1;\n}\nexport const x = 2;\n';
  const handler = (file: string, rel: string, extra: Partial<UndoFile>): { collect: () => Promise<UndoFile[]>; name: string } => ({
    name: 'test',
    collect: async () => [{ file, rel, auto: [], asks: [], manual: [], check: 'js', ...extra }],
  });

  it('refuses a removal that leaves a file that no longer parses, and the file keeps its bytes', async () => {
    const root = project({ 'src/f.ts': TS_BEFORE });
    const file = path.join(root, 'src', 'f.ts');
    const close = TS_BEFORE.indexOf('}');
    const stop = registerUndoHandler(handler(file, 'src/f.ts', { auto: [{ start: close, end: close + 1, text: '', why: 'defective' }] }));
    try {
      const h = harness(root);
      expect(await undo(h.io, args())).toBe(2);
      expect(readFileSync(file, 'utf8')).toBe(TS_BEFORE);
      expect(text(h)).toContain('would no longer parse');
    } finally {
      stop();
    }
  });

  it('refuses a plist or manifest that would no longer be well formed', async () => {
    const root = project({ 'ios/Info.plist': PLIST });
    const file = path.join(root, 'ios', 'Info.plist');
    const close = PLIST.indexOf('</dict>');
    const stop = registerUndoHandler(handler(file, 'ios/Info.plist', { check: 'xml', auto: [{ start: close, end: close + 7, text: '', why: 'defective' }] }));
    try {
      const h = harness(root);
      expect(await undo(h.io, args())).toBe(2);
      expect(readFileSync(file, 'utf8')).toBe(PLIST);
      expect(text(h)).toContain('no longer be well formed');
    } finally {
      stop();
    }
  });

  it('refuses a removal after which the mark would still be there', async () => {
    // a file the scan does not read, so only the handler speaks for it
    const block = `// @espresso-notify begin x sha:${markHash('body\n')}\nbody\n// @espresso-notify end x\n`;
    const content = `before\n${block}after\n`;
    const root = project({ 'src/notes.txt': content });
    const file = path.join(root, 'src', 'notes.txt');
    const begin = content.indexOf('// @espresso-notify begin');
    const stop = registerUndoHandler(handler(file, 'src/notes.txt', { check: 'none', tags: ['x'], auto: [{ start: begin, end: content.indexOf('\n', begin) + 1, text: '', why: 'half a block' }] }));
    try {
      const h = harness(root);
      expect(await undo(h.io, args())).toBe(2);
      expect(readFileSync(file, 'utf8')).toBe(content);
      expect(text(h)).toContain('would still be there');
    } finally {
      stop();
    }
  });

  it('leaves a file alone when two removals cross', async () => {
    const root = project({ 'src/f.ts': TS_BEFORE });
    const file = path.join(root, 'src', 'f.ts');
    const stop = registerUndoHandler(
      handler(file, 'src/f.ts', {
        auto: [
          { start: 0, end: 10, text: '', why: 'a' },
          { start: 5, end: 15, text: '', why: 'b' },
        ],
      }),
    );
    try {
      const h = harness(root);
      expect(await undo(h.io, args())).toBe(2);
      expect(readFileSync(file, 'utf8')).toBe(TS_BEFORE);
    } finally {
      stop();
    }
  });

  it('puts the file back when what was written does not read back as expected', async () => {
    const root = project({ 'src/App.tsx': TSX });
    await installHook(root);
    const file = path.join(root, 'src', 'App.tsx');
    const marked = readFileSync(file, 'utf8');
    let writes = 0;
    const faulty = {
      ...(realFs as unknown as EngineFs),
      writeFileSync: (target: string, data: Uint8Array, options?: { mode?: number; flag?: string }) => {
        writes += 1;
        realFs.writeFileSync(target, writes === 1 ? Buffer.from('corrupted') : data, options);
      },
    } as EngineFs;
    const h = harness(root, { fs: faulty });
    expect(await undo(h.io, args())).toBe(2);
    expect(readFileSync(file, 'utf8')).toBe(marked);
    expect(text(h)).toContain('did not read back as expected, so it was put back as it was');
  });

  it('says how to restore a file when it could not be put back either', async () => {
    const root = project({ 'src/App.tsx': TSX });
    await installHook(root);
    const faulty = {
      ...(realFs as unknown as EngineFs),
      writeFileSync: (target: string, _data: Uint8Array, options?: { mode?: number; flag?: string }) => realFs.writeFileSync(target, Buffer.from('corrupted'), options),
    } as EngineFs;
    const h = harness(root, { fs: faulty });
    expect(await undo(h.io, args())).toBe(2);
    expect(text(h)).toContain(`git checkout -- ${path.join('src', 'App.tsx')}`);
  });

  // SWS-15: the line that tells the person how to restore a file is pasted into a terminal, and a file name is not theirs to trust.
  describe('the restore hint of a file that could not be put back (SWS-15)', () => {
    const corrupting = {
      ...(realFs as unknown as EngineFs),
      writeFileSync: (target: string, _data: Uint8Array, options?: { mode?: number; flag?: string }) => realFs.writeFileSync(target, Buffer.from('corrupted'), options),
    } as EngineFs;
    const unrestorable = async (rel: string): Promise<string> => {
      const root = project({ [rel]: TSX });
      await install(root, rel, '//', 'root-hook', '  usePush({ projectId });', (content) => content.indexOf('  return null;'), '  ');
      const h = harness(root, { fs: corrupting });
      expect(await undo(h.io, args())).toBe(2);
      return text(h);
    };

    it.each(['src/a*.ts', 'src/a\u001b[2Jb.ts', 'src/a\\b.ts', 'src/a?.ts', 'src/a[1].ts'])('the name %j gets no git checkout line, only the Git client', async (rel) => {
      const output = await unrestorable(rel);
      expect(output).not.toMatch(/git checkout --/);
      expect(output).toContain('could not be put back: restore it with your Git client');
    });

    it.each(['src/a$(curl x).ts', 'src/a`id`.ts', 'src/a;b.ts'])('the name %j is never pasted bare: the line holds it in single quotes, where a shell expands nothing', async (rel) => {
      const output = await unrestorable(rel);
      expect(output).toContain(`could not be put back: run \`git checkout -- '${rel}'\``);
      expect(output).not.toContain(`-- ${rel}`);
    });

    it('a plain name gets the git checkout line, unquoted', async () => {
      expect(await unrestorable('src/a.ts')).toContain('could not be put back: run `git checkout -- src/a.ts`');
    });

    it('a name with a space gets the line in quotes', async () => {
      expect(await unrestorable('src/a b.ts')).toContain("could not be put back: run `git checkout -- 'src/a b.ts'`");
    });

    it('no control character of a file name reaches the terminal (SWS-15.2)', async () => {
      const output = await unrestorable('src/a\u001b[2Jb.ts');
      expect(output).not.toContain('\u001b');
      expect(output).toContain('src/a?[2Jb.ts');
    });
  });

  it('counts a write that fails as a step left, with the file as it was', async () => {
    const root = project({ 'src/App.tsx': TSX });
    await installHook(root);
    const file = path.join(root, 'src', 'App.tsx');
    const marked = readFileSync(file, 'utf8');
    const failing = {
      ...(realFs as unknown as EngineFs),
      renameSync: () => {
        throw Object.assign(new Error('io'), { code: 'EIO' });
      },
    } as EngineFs;
    const h = harness(root, { fs: failing });
    expect(await undo(h.io, args())).toBe(2);
    expect(readFileSync(file, 'utf8')).toBe(marked);
    expect(text(h)).toContain('Could not write');
  });
});

describe('an interrupted run and a state-free undo (SW2-06.9)', () => {
  /** The install of three files, written the way a flow writes them: whole files, one after the other. */
  async function installAll(root: string, io = nodeEngineIo()): Promise<void> {
    const edits: [string, Comment, string, string, number, string][] = [
      ['src/App.tsx', '//', 'root-hook', '  usePush({ projectId });', TSX.indexOf('  return null;'), '  '],
      ['ios/Podfile', '#', 'podfile-frameworks', "  pod 'Espresso'", PODFILE.indexOf('  use_react_native!'), '  '],
      ['ios/App/Info.plist', '<!--', 'plist-bg-modes', '\t<key>UIBackgroundModes</key>\n\t<array>\n\t\t<string>remote-notification</string>\n\t</array>', PLIST.indexOf('</dict>'), ''],
    ];
    for (const [rel, comment, tag, body, anchor, indent] of edits) {
      const file = path.join(root, rel);
      const before = readFileSync(file, 'utf8');
      const result = mergeBlock(before, { file: rel, tag, comment, anchor, body, indent });
      if (result.kind !== 'edit') throw new Error(result.kind);
      await writeFileAtomic(io, file, applySplices(Buffer.from(before), result.splices), { root });
    }
    const config = 'export const ESPRESSO_PUBLIC_KEY = "pk_live_xxxxxxxxxxxx";\n';
    mkdirSync(path.join(root, 'src', 'config'), { recursive: true });
    await writeFileAtomic(io, path.join(root, 'src', 'config', 'espresso-notify.ts'), Buffer.from(`${createdHeader('//', config, true)}\n${config}`), { root });
  }

  it.each([1, 2, 3, 4])('after the run is killed at write %i, --undo gives back the tree of hashes of the start', async (kill) => {
    const root = project({ 'src/App.tsx': TSX, 'ios/Podfile': PODFILE, 'ios/App/Info.plist': PLIST, 'package.json': '{}\n' }, `killed-${kill}`);
    const initial = tree(root);
    let renames = 0;
    let dead = false;
    const dying = {
      ...(realFs as unknown as EngineFs),
      renameSync: (from: string, to: string) => {
        renames += 1;
        if (renames === kill) {
          dead = true;
          throw new Error('killed');
        }
        realFs.renameSync(from, to);
      },
      // a dead process cleans up nothing
      unlinkSync: (target: string) => {
        if (!dead) realFs.unlinkSync(target);
      },
    } as EngineFs;
    await expect(installAll(root, { ...nodeEngineIo(), fs: dying })).rejects.toBeInstanceOf(Error);
    if (kill > 1) expect(tree(root)).not.toEqual(initial);

    const h = harness(root);
    const code = await undo(h.io, args());
    expect(code === 0 || code === 1).toBe(true);
    const restored = tree(root);
    // the folder the killed run created before its file was written is the only thing a file-level undo cannot know about
    for (const key of Object.keys(restored)) if (key === `${path.join('src', 'config')}/`) delete restored[key];
    expect(restored).toEqual(initial);
  });

  it('writes nothing but the files it changes: no state folder, manifest, backup or .gitignore, in the app or in the system temporary folder', async () => {
    const { root } = await appWithMarks();
    const touched: string[] = [];
    const watching = new Proxy(realFs, {
      get(target, property) {
        const value = (target as unknown as Record<string, unknown>)[property as string];
        if (typeof value !== 'function') return value;
        return (...a: unknown[]) => {
          if (/write|rename|unlink|rmdir|mkdir|chmod|copy|symlink/i.test(String(property))) touched.push(...a.filter((x): x is string => typeof x === 'string'));
          return (value as (...x: unknown[]) => unknown)(...a);
        };
      },
    }) as unknown as EngineFs;
    const h = harness(root, { fs: watching });
    expect(await undo(h.io, args())).toBe(0);
    expect(touched.length).toBeGreaterThan(0);
    for (const target of touched) {
      expect(target.startsWith(root)).toBe(true);
      expect(target).not.toMatch(/\.espresso-notify(?![-\w])|manifest\.json|backup|\.gitignore/);
    }
    expect(readdirSync(process.env.TMPDIR!)).toEqual([]);
    expect(Object.keys(tree(root)).filter((key) => /espresso|manifest|backup|gitignore/i.test(key))).toEqual([]);
  });
});
