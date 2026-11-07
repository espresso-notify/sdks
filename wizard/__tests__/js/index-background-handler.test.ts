import { CALL_TAG, IMPORT_TAG, planIndexBackground } from '../../src/js/index-background-handler';
import { findBlocks } from '../../src/engine/marks';
import { removeBlocks } from '../../src/engine/markers';
import { applySplices, diffFromSplices, type EditResult } from '../../src/engine/splice';
import { rig } from '../helpers/io';
import { RN_VERSIONS, addedLines, onlyAddsLines, rnFixture } from '../helpers/rn';
import { VARIANT_NAMES, variantOf } from '../helpers/variants';

const ROOT = '/work/app';
const IMPORT = "import notifyKit from 'react-native-notify-kit';";
const CALL = 'notifyKit.onBackgroundEvent(async () => {});';

function plan(text: string, main?: string) {
  const files: Record<string, string> = { [`${ROOT}/package.json`]: JSON.stringify({ name: 'app', ...(main ? { main } : {}) }), [`${ROOT}/${main ?? 'index.js'}`]: text };
  return planIndexBackground(rig({ files }).io, ROOT);
}

function edit(result: EditResult, before: string): string {
  if (result.kind !== 'edit') throw new Error(`not an edit: ${result.kind} ${'why' in result ? result.why : ''}`);
  return applySplices(Buffer.from(before), result.splices).toString('utf8');
}

describe.each(RN_VERSIONS)('index.js of the template %s (SW2-05.2, SW2-06.1)', (version) => {
  const before = rnFixture(version, 'index.js');

  it('the import goes after the last import and the call right before AppRegistry.registerComponent, each in a block of marks', () => {
    const after = edit(plan(before).result, before);
    const added = addedLines(before, after);
    expect(added).toHaveLength(7);
    expect(added[0]).toMatch(new RegExp(`^// @espresso-notify begin ${IMPORT_TAG} sha:[0-9a-f]{12}$`));
    expect(added[1]).toBe(IMPORT);
    expect(added[2]).toBe(`// @espresso-notify end ${IMPORT_TAG}`);
    expect(added[3]).toMatch(new RegExp(`^// @espresso-notify begin ${CALL_TAG} sha:[0-9a-f]{12}$`));
    expect(added[4]).toMatch(/^\/\/ Must run before AppRegistry\.registerComponent/);
    expect(added[5]).toBe(CALL);
    expect(added[6]).toBe(`// @espresso-notify end ${CALL_TAG}`);
    const lines = after.split('\n');
    const lastImport = lines.map((l, i) => (l.startsWith('import ') ? i : -1)).filter((i) => i >= 0 && !lines[i].includes('notify-kit')).pop()!;
    expect(lines[lastImport + 1]).toContain(`begin ${IMPORT_TAG}`);
    const registration = lines.findIndex((l) => l.startsWith('AppRegistry.registerComponent'));
    expect(lines[registration - 1]).toBe(`// @espresso-notify end ${CALL_TAG}`);
    expect(lines.indexOf(CALL)).toBeLessThan(registration);
  });

  it('the diff only has + lines, and a second run is "already"', () => {
    const result = plan(before).result;
    if (result.kind !== 'edit') throw new Error('expected an edit');
    const changed = diffFromSplices('index.js', Buffer.from(before), result.splices).split('\n').filter((l) => /^[+-]/.test(l) && !/^(\+\+\+|---) /.test(l));
    expect(changed).toHaveLength(7);
    expect(changed.every((l) => l.startsWith('+'))).toBe(true);
    const after = edit(result, before);
    expect(onlyAddsLines(before, after)).toBe(true);
    expect(plan(after).result.kind).toBe('already');
  });

  it.each(['plain', ...VARIANT_NAMES] as const)('variant %s: removeBlocks gives back the bytes of the file', (name) => {
    const text = variantOf(before, name);
    const after = edit(plan(text).result, text);
    const { blocks, malformed } = findBlocks(after, '//');
    expect(malformed).toEqual([]);
    expect(blocks.map((b) => b.tag).sort()).toEqual([CALL_TAG, IMPORT_TAG].sort());
    expect(applySplices(Buffer.from(after), removeBlocks(after, blocks).splices).equals(Buffer.from(text))).toBe(true);
    if (name === 'crlf') expect(after.replace(/\r\n/g, '')).not.toContain('\n');
    if (name === 'bom') expect(after.startsWith('﻿')).toBe(true);
  });
});

describe('the style of the file is kept (SW2-05.2)', () => {
  it('no semicolons and double quotes', () => {
    const text = 'import { AppRegistry } from "react-native"\nimport App from "./App"\n\nAppRegistry.registerComponent("app", () => App)\n';
    const added = addedLines(text, edit(plan(text).result, text));
    expect(added[1]).toBe('import notifyKit from "react-native-notify-kit"');
    expect(added[5]).toBe('notifyKit.onBackgroundEvent(async () => {})');
  });

  it('the call takes the indentation of the line of the registration', () => {
    const text = "import { AppRegistry } from 'react-native';\n\n  AppRegistry.registerComponent('app', () => App);\n";
    const added = addedLines(text, edit(plan(text).result, text));
    expect(added[3]).toBe('  // @espresso-notify begin bg-handler sha:' + /sha:([0-9a-f]{12})/.exec(added[3])![1]);
    expect(added[5]).toBe(`  ${CALL}`);
  });

  it('an import that is right above the registration gives two blocks in order', () => {
    const text = "import { AppRegistry } from 'react-native';\nAppRegistry.registerComponent('app', () => App);\n";
    const after = edit(plan(text).result, text);
    const lines = after.split('\n');
    expect(lines.findIndex((l) => l.includes(`begin ${IMPORT_TAG} `))).toBeLessThan(lines.findIndex((l) => l.includes(`begin ${CALL_TAG} `)));
    expect(lines.findIndex((l) => l.startsWith('AppRegistry.registerComponent'))).toBeGreaterThan(lines.findIndex((l) => l.includes(`end ${CALL_TAG}`)));
    const { blocks } = findBlocks(after, '//');
    expect(applySplices(Buffer.from(after), removeBlocks(after, blocks).splices).equals(Buffer.from(text))).toBe(true);
  });

  it('the entry file is the main of package.json when it names one', () => {
    const text = rnFixture('0.79.7', 'index.js');
    const found = plan(text, 'src/entry.js');
    expect(found.rel).toBe('src/entry.js');
    expect(found.result.kind).toBe('edit');
  });
});

describe('what the entry file may already have (SW2-05.2)', () => {
  const base = rnFixture('0.79.7', 'index.js');

  it.each([
    ['notifyKit.onBackgroundEvent with the import', "import notifyKit from 'react-native-notify-kit';\nnotifyKit.onBackgroundEvent(async ({ type }) => {});"],
    ['another name for the module', "import kit from 'react-native-notify-kit';\nkit.onBackgroundEvent(async () => {});"],
    ['a named import that calls it', "import { onBackgroundEvent } from 'x';\nfoo.onBackgroundEvent(async () => {});"],
  ])('%s: "already", no bytes', (_name, lines) => {
    const text = base.replace('AppRegistry.registerComponent', `${lines}\n\nAppRegistry.registerComponent`);
    const result = plan(text).result;
    expect(result.kind).toBe('already');
    expect('splices' in result).toBe(false);
  });

  it('a handler named only in a comment does not count', () => {
    const text = base.replace('AppRegistry.registerComponent', '// notifyKit.onBackgroundEvent(async () => {});\nAppRegistry.registerComponent');
    expect(plan(text).result.kind).toBe('edit');
  });

  it('a default import of the module under another name is reused: only the call is written', () => {
    const text = base.replace("import App from './App';", "import App from './App';\nimport kit from 'react-native-notify-kit';");
    const added = addedLines(text, edit(plan(text).result, text));
    expect(added).toHaveLength(4);
    expect(added[2]).toBe('kit.onBackgroundEvent(async () => {});');
  });

  it('when the name notifyKit belongs to something else, another name is used', () => {
    const text = base.replace('AppRegistry.registerComponent', 'const notifyKit = 1;\nAppRegistry.registerComponent');
    const added = addedLines(text, edit(plan(text).result, text));
    expect(added[1]).toBe("import espressoNotifyKit from 'react-native-notify-kit';");
    expect(added).toContain('espressoNotifyKit.onBackgroundEvent(async () => {});');
  });

  it.each([
    ['no AppRegistry.registerComponent', "import { AppRegistry } from 'react-native';\nexport default 1;\n"],
    ['two registrations', "AppRegistry.registerComponent('a', () => A);\nAppRegistry.registerComponent('b', () => B);\n"],
    ['a registration inside a function', "function go() {\n  AppRegistry.registerComponent('a', () => A);\n}\n"],
    ['a registration that shares its line', "const x = 1; AppRegistry.registerComponent('a', () => A);\n"],
    ['a syntax error', "AppRegistry.registerComponent('a', () => {\n"],
  ])('%s: a manual step with the lines and no bytes', (_name, text) => {
    const found = plan(text);
    expect(found.result.kind).toBe('manual');
    if (found.result.kind !== 'manual') return;
    expect(found.result.snippet).toContain(IMPORT);
    expect(found.result.snippet).toContain(CALL);
    expect(found.result.snippet).toContain('AppRegistry.registerComponent');
    expect('splices' in found.result).toBe(false);
  });

  it('no entry file at all is a manual step too', () => {
    const found = planIndexBackground(rig({ files: { [`${ROOT}/package.json`]: '{}' } }).io, ROOT);
    expect(found.file).toBeNull();
    expect(found.result.kind).toBe('manual');
  });
});
