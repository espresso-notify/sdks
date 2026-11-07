import path from 'path';
import { parse } from '@babel/parser';
import { findBlocks } from '../../src/engine/marks';
import { removeBlocks } from '../../src/engine/markers';
import { applySplices, diffFromSplices, type EditResult } from '../../src/engine/splice';
import { planCodeConfig } from '../../src/js/app-config-plugin';
import { variantOf, VARIANT_NAMES, type VariantName } from '../helpers/variants';

const PLUGIN = '@espresso-notify/react-native';

function plan(name: string, code: string, json: { name: string; text: string } | null = null, platform = 'linux') {
  return planCodeConfig({ name, bytes: Buffer.from(code), json, platform, pathModule: platform === 'win32' ? path.win32 : path.posix });
}

const apply = (code: string, result: EditResult): string => (result.kind === 'edit' ? applySplices(Buffer.from(code), result.splices).toString('utf8') : code);
const removedLines = (name: string, code: string, result: EditResult): string[] =>
  result.kind === 'edit' ? diffFromSplices(name, Buffer.from(code), result.splices).split('\n').filter((l) => l.startsWith('-') && !l.startsWith('---')) : [];

const LISTED = "  plugins: [\n    'expo-router',\n    'expo-font',\n  ],\n";
const BODY = "  name: 'App',\n  slug: 'app',\n";

/** One config per extension and per shape the wizard edits. */
const FIXTURES: { label: string; name: string; code: string }[] = [
  { label: 'app.config.js: module.exports with a literal', name: 'app.config.js', code: `module.exports = {\n${BODY}${LISTED}};\n` },
  { label: 'app.config.cjs: module.exports returned by a function', name: 'app.config.cjs', code: `module.exports = ({ config }) => {\n  return {\n    name: 'App',\n    slug: 'app',\n    plugins: [\n      'expo-router',\n    ],\n  };\n};\n` },
  { label: 'app.config.mjs: export default with the plugins missing', name: 'app.config.mjs', code: `export default {\n${BODY}};\n` },
  { label: 'app.config.ts: object returned by an arrow function', name: 'app.config.ts', code: `import type { ExpoConfig } from 'expo/config';\n\nexport default (): ExpoConfig => ({\n  name: 'App',\n  slug: 'app',\n  plugins: [\n    "expo-router",\n  ],\n});\n` },
  { label: 'app.config.ts: plugins missing in a function that returns the object', name: 'app.config.ts', code: `export default function config() {\n  return {\n    name: 'App',\n    slug: 'app',\n  };\n}\n` },
  { label: 'app.config.js: the config inside "expo"', name: 'app.config.js', code: `module.exports = {\n  expo: {\n    name: 'App',\n    plugins: [\n      'expo-router',\n    ],\n  },\n};\n` },
  { label: 'app.config.js: an empty list on several lines', name: 'app.config.js', code: `module.exports = {\n  name: 'App',\n  plugins: [\n  ],\n};\n` },
  { label: 'app.config.js: no comma after the last item, no expo-notifications', name: 'app.config.js', code: `module.exports = {\n  name: 'App',\n  plugins: [\n    'expo-router',\n    'expo-font'\n  ],\n};\n` },
];

describe('the plugin in a config that is code (SW2-03.15)', () => {
  describe.each(FIXTURES)('$label', ({ name, code }) => {
    it.each(['plain', ...VARIANT_NAMES] as (VariantName | 'plain')[])('%s: the plugin goes in as whole lines of a config-plugin block, the diff only adds lines, the result parses and removing the block gives the bytes back', (variant) => {
      const text = variantOf(code, variant);
      const p = plan(name, text);
      expect(p.result.kind).toBe('edit');
      expect(p.checks).toEqual([]);
      expect(removedLines(name, text, p.result)).toEqual([]);
      const out = apply(text, p.result);
      expect(out).toMatch(/@espresso-notify begin config-plugin sha:[0-9a-f]{12}/);
      expect(out).toContain(PLUGIN);
      expect(() => parse(out, { sourceType: 'unambiguous', plugins: ['typescript'] })).not.toThrow();
      // a second plan finds the plugin there and inserts nothing
      expect(plan(name, out).result.kind).toBe('already');
      const found = findBlocks(out, '//');
      const undone = removeBlocks(out, found.blocks);
      expect(undone.edited).toEqual([]);
      expect(applySplices(Buffer.from(out), undone.splices).toString('utf8')).toBe(text);
    });
  });

  it('puts the plugin after the existing items when they end with a comma, so it comes after expo-notifications', () => {
    const code = "module.exports = {\n  plugins: [\n    ['expo-notifications', { color: '#fff' }],\n  ],\n};\n";
    const out = apply(code, plan('app.config.js', code).result);
    expect(out.indexOf('expo-notifications')).toBeLessThan(out.indexOf(PLUGIN));
    expect(out).toContain(`    '${PLUGIN}',`);
  });

  it('uses the quotes of the file', () => {
    const code = 'module.exports = {\n  plugins: [\n    "expo-router",\n  ],\n};\n';
    expect(apply(code, plan('app.config.js', code).result)).toContain(`    "${PLUGIN}",`);
  });

  it('a hand-written plugin (an item, or the first of a pair) is already there: no byte', () => {
    for (const entry of [`'${PLUGIN}'`, `['${PLUGIN}', {}]`, "'./node_modules/@espresso-notify/react-native/app.plugin.js'"]) {
      const code = `module.exports = {\n  plugins: [\n    ${entry},\n  ],\n};\n`;
      expect(plan('app.config.js', code).result.kind).toBe('already');
    }
  });

  describe('the cases kept as they were: the file is untouched, the line is printed, and the result is that of 0.1.0', () => {
    const untouched = (p: ReturnType<typeof plan>): void => {
      expect(p.result.kind === 'edit').toBe(false);
    };

    it('a plugins list that is not a literal (SSF-02.3): the line to add, a manual step', () => {
      const p = plan('app.config.js', 'const base = ["a"];\nmodule.exports = {\n  plugins: base,\n};\n');
      untouched(p);
      expect(p.result.kind).toBe('manual');
      if (p.result.kind === 'manual') {
        expect(p.result.why).toBe(`add "${PLUGIN}" to the "plugins" list of app.config.js`);
        expect(p.result.snippet).toBe(`"${PLUGIN}"`);
      }
      expect(p.lines.map((l) => l.text).join('\n')).toContain('is code, so the wizard does not edit it');
    });

    it('an object that is not a literal: the same manual step', () => {
      const p = plan('app.config.ts', 'import { make } from "./make";\nexport default make();\n');
      expect(p.result.kind).toBe('manual');
    });

    it('a config that spreads "config" next to an app.json that does not list the plugin (SSF-02.15): add the line or spread it', () => {
      const p = plan('app.config.ts', 'export default ({ config }) => ({ ...config, name: "A", slug: "a" });\n', { name: 'app.json', text: '{"expo":{"name":"A"}}' });
      expect(p.result.kind).toBe('manual');
      expect(p.result.kind === 'manual' && p.result.why).toBe(`add "${PLUGIN}" to the "plugins" list of app.config.ts`);
    });

    it('a spread of "config" next to an app.json that lists the plugin (SSF-02.16): no manual step, a request to check the file', () => {
      const p = plan('app.config.ts', 'export default ({ config }) => ({ ...config, name: "A", slug: "a" });\n', { name: 'app.json', text: `{"expo":{"plugins":["${PLUGIN}"]}}` });
      expect(p.result.kind).toBe('already');
      expect(p.checks).toHaveLength(1);
      expect(p.checks[0]).toMatch(/^Check that app\.config\.ts keeps "@espresso-notify\/react-native" in the "plugins" it returns/);
    });

    it('an app.json that lists the plugin and a config that does not pass it on: add the line, or return ...config', () => {
      const p = plan('app.config.js', 'module.exports = makeConfig();\n', { name: 'app.json', text: `{"expo":{"plugins":["${PLUGIN}"]}}` });
      untouched(p);
      expect(p.result.kind).toBe('manual');
      expect(p.result.kind === 'manual' && p.result.why).toMatch(/or spread "\.\.\.config" in it: Expo uses what app\.config\.js returns, not app\.json/);
    });

    it('a file that only names the package in a comment is not "already set up": a request to check, never a success', () => {
      const p = plan('app.config.js', `// remember to add ${PLUGIN} here\nmodule.exports = make();\n`);
      expect(p.result.kind).toBe('already');
      expect(p.checks.join(' ')).toMatch(/the name is in the file, but the wizard cannot tell code from a comment/);
    });

    it('the app.json beside it lists the plugin with a backslash: a manual step off Windows, a check on Windows', () => {
      const json = { name: 'app.json', text: '{"expo":{"plugins":["@espresso-notify\\\\react-native"]}}' };
      const linux = plan('app.config.js', 'module.exports = makeConfig();\n', json, 'linux');
      expect(linux.result.kind).toBe('manual');
      expect(linux.result.kind === 'manual' && linux.result.why).toMatch(/with "\/", not "\\"\) in the "plugins" list of app\.json/);
      expect(linux.lines.some((l) => l.stream === 'err')).toBe(true);
      const win = plan('app.config.js', 'module.exports = makeConfig();\n', json, 'win32');
      expect(win.checks.join(' ')).toMatch(/Check app\.json: the plugin is written with "\\"/);
    });
  });

  it('on Windows a backslash in the app.json beside a literal config is a check, and the plugin still goes into the code', () => {
    const json = { name: 'app.json', text: '{"expo":{"plugins":["@espresso-notify\\\\react-native"]}}' };
    const p = plan('app.config.js', `module.exports = {\n${BODY}};\n`, json, 'win32');
    expect(p.result.kind).toBe('edit');
    expect(p.checks.join(' ')).toMatch(/Check app\.json: the plugin is written with/);
  });

  describe('layouts a whole line cannot extend are manual, with no byte', () => {
    it.each([
      ['a list on one line', "module.exports = {\n  plugins: ['a', 'b'],\n};\n"],
      ['an object on one line', "module.exports = { name: 'A' };\n"],
      ['no comma after the last item with expo-notifications in the list', "module.exports = {\n  plugins: [\n    'expo-notifications'\n  ],\n};\n"],
    ])('%s', (_label, code) => {
      const p = plan('app.config.js', code);
      expect(p.result.kind).toBe('manual');
      expect(p.result.kind === 'manual' && p.result.snippet).toBe(`"${PLUGIN}"`);
    });
  });
});
