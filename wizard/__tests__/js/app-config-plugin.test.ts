// feature: platform.installer
// WAC-01..10, WAC-12, WAC-13: the plugins written into an Expo config that is code, by a splice at the offsets of the AST.
import path from 'path';
import { parse } from '@babel/parser';
import { ownedIn, undoOwned } from '../helpers/owned';
import { applySplices, diffFromSplices, type EditResult } from '../../src/engine/splice';
import { planCodeConfig } from '../../src/js/app-config-plugin';
import { variantOf, VARIANT_NAMES, type VariantName } from '../helpers/variants';

const PLUGIN = '@espresso-notify/react-native';

function plan(name: string, code: string, json: { name: string; text: string } | null = null, platform = 'linux', plugins?: string[]) {
  return planCodeConfig({ name, bytes: Buffer.from(code), json, platform, pathModule: platform === 'win32' ? path.win32 : path.posix, plugins });
}

const apply = (code: string, result: EditResult): string => (result.kind === 'edit' ? applySplices(Buffer.from(code), result.splices).toString('utf8') : code);
const removedLines = (name: string, code: string, result: EditResult): string[] =>
  result.kind === 'edit' ? diffFromSplices(name, Buffer.from(code), result.splices).split('\n').filter((l) => l.startsWith('-') && !l.startsWith('---')) : [];
const parses = (code: string): void => void parse(code, { sourceType: 'unambiguous', plugins: ['typescript', 'jsx'] });

/** Edit, check the exact bytes, run again (nothing), undo (the bytes of before). */
function roundTrip(name: string, code: string, expected: string, json: { name: string; text: string } | null = null, undone = code): void {
  const p = plan(name, code, json);
  expect(p.result.kind).toBe('edit');
  const out = apply(code, p.result);
  expect(out).toBe(expected);
  expect(() => parses(out)).not.toThrow();
  expect(out).not.toMatch(/@espresso-notify (?:begin|end|created)/);
  expect(plan(name, out, json).result.kind).toBe('already');
  expect(ownedIn(name, out).every((o) => o.id === 'config-plugin' && o.class === 'distinctive')).toBe(true);
  expect(undoOwned(out, name)).toBe(undone);
}

const LISTED = "  plugins: [\n    'expo-router',\n    'expo-font',\n  ],\n";
const BODY = "  name: 'App',\n  slug: 'app',\n";

/** One config per extension and per shape the wizard edits as whole lines. */
const FIXTURES: { label: string; name: string; code: string }[] = [
  { label: 'app.config.js: module.exports with a literal', name: 'app.config.js', code: `module.exports = {\n${BODY}${LISTED}};\n` },
  { label: 'app.config.cjs: module.exports returned by a function', name: 'app.config.cjs', code: `module.exports = ({ config }) => {\n  return {\n    name: 'App',\n    slug: 'app',\n    plugins: [\n      'expo-router',\n    ],\n  };\n};\n` },
  { label: 'app.config.mjs: export default with the plugins missing', name: 'app.config.mjs', code: `export default {\n${BODY}};\n` },
  { label: 'app.config.ts: object returned by an arrow function', name: 'app.config.ts', code: `import type { ExpoConfig } from 'expo/config';\n\nexport default (): ExpoConfig => ({\n  name: 'App',\n  slug: 'app',\n  plugins: [\n    "expo-router",\n  ],\n});\n` },
  { label: 'app.config.ts: plugins missing in a function that returns the object', name: 'app.config.ts', code: `export default function config() {\n  return {\n    name: 'App',\n    slug: 'app',\n  };\n}\n` },
  { label: 'app.config.js: the config inside "expo"', name: 'app.config.js', code: `module.exports = {\n  expo: {\n    name: 'App',\n    plugins: [\n      'expo-router',\n    ],\n  },\n};\n` },
];

describe('the plugin in a config that is code (SW2-03.15, WAC-01, WAC-09)', () => {
  describe.each(FIXTURES)('$label', ({ name, code }) => {
    it.each(['plain', ...VARIANT_NAMES] as (VariantName | 'plain')[])('%s: whole lines with no marker comment, only added lines, it parses, a second run writes nothing, --undo gives the bytes back', (variant) => {
      const text = variantOf(code, variant);
      const p = plan(name, text);
      expect(p.result.kind).toBe('edit');
      expect(p.checks).toEqual([]);
      expect(removedLines(name, text, p.result)).toEqual([]);
      const out = apply(text, p.result);
      expect(out).not.toMatch(/@espresso-notify (?:begin|end|created)/);
      expect(out).toContain(PLUGIN);
      expect(() => parses(out)).not.toThrow();
      expect(plan(name, out).result.kind).toBe('already');
      expect(ownedIn(name, out).map((o) => `${o.id}:${o.class}`)).toEqual(['config-plugin:distinctive']);
      expect(undoOwned(out, name)).toBe(text);
      if (variant === 'crlf') expect(out.replace(/\r\n/g, '')).not.toContain('\n');
    });
  });

  it('puts the plugin after the existing items, so it comes after expo-notifications', () => {
    const code = "module.exports = {\n  plugins: [\n    ['expo-notifications', { color: '#fff' }],\n  ],\n};\n";
    const out = apply(code, plan('app.config.js', code).result);
    expect(out.indexOf('expo-notifications')).toBeLessThan(out.indexOf(PLUGIN));
    expect(out).toContain(`    '${PLUGIN}',`);
  });

  it('uses the quotes of the file', () => {
    const code = 'module.exports = {\n  plugins: [\n    "expo-router",\n  ],\n};\n';
    expect(apply(code, plan('app.config.js', code).result)).toContain(`    "${PLUGIN}",`);
  });

  it('a hand-written plugin (an item, or the first of a pair, or the path of its plugin file) is already there: no byte (WNM-05)', () => {
    for (const entry of [`'${PLUGIN}'`, `['${PLUGIN}', {}]`, "'./node_modules/@espresso-notify/react-native/app.plugin.js'"]) {
      const code = `module.exports = {\n  plugins: [\n    ${entry},\n  ],\n};\n`;
      expect(plan('app.config.js', code).result.kind).toBe('already');
    }
  });

  it('the name in a comment or in an unrelated string is not the plugin (AST, not text)', () => {
    const code = `// add ${PLUGIN} here\nconst note = '${PLUGIN}';\nmodule.exports = {\n  plugins: [\n    'expo-router',\n  ],\n};\n`;
    const p = plan('app.config.js', code);
    expect(p.result.kind).toBe('edit');
    expect(ownedIn('app.config.js', code)).toEqual([]);
  });
});

describe('every common shape (WAC-01..07)', () => {
  it('a list with no comma after the last item: a comma goes after it and the plugin on a line of its own', () => {
    const code = "module.exports = {\n  name: 'App',\n  plugins: [\n    'expo-router',\n    'expo-font'\n  ],\n};\n";
    roundTrip('app.config.js', code, "module.exports = {\n  name: 'App',\n  plugins: [\n    'expo-router',\n    'expo-font',\n    '@espresso-notify/react-native'\n  ],\n};\n");
  });

  it('a list on one line: inline, before the bracket (WAC-09)', () => {
    roundTrip('app.config.js', "module.exports = {\n  plugins: ['a', 'b'],\n};\n", "module.exports = {\n  plugins: ['a', 'b', '@espresso-notify/react-native'],\n};\n");
  });

  it('an empty list on one line: inline', () => {
    roundTrip('app.config.js', "module.exports = {\n  name: 'A',\n  plugins: [],\n};\n", "module.exports = {\n  name: 'A',\n  plugins: ['@espresso-notify/react-native'],\n};\n");
  });

  it('an empty list on several lines: a line of its own (undo takes the member it reads as the wizard\'s)', () => {
    const code = "module.exports = {\n  name: 'App',\n  plugins: [\n  ],\n};\n";
    roundTrip('app.config.js', code, "module.exports = {\n  name: 'App',\n  plugins: [\n    '@espresso-notify/react-native',\n  ],\n};\n", null, "module.exports = {\n  name: 'App',\n};\n");
  });

  it('an object on one line with no plugins: a member inline', () => {
    roundTrip('app.config.js', "module.exports = { name: 'A' };\n", "module.exports = { plugins: ['@espresso-notify/react-native'], name: 'A' };\n");
  });

  it('the template of create-expo-app turned into a function: ({ config }) => ({ ...config, ... }) with app.json beside goes to app.json (WAC-06)', () => {
    const code = "import { ExpoConfig, ConfigContext } from 'expo/config';\n\nexport default ({ config }: ConfigContext): ExpoConfig => ({\n  ...config,\n  name: 'my-app',\n  slug: 'my-app',\n});\n";
    const p = plan('app.config.ts', code, { name: 'app.json', text: '{"expo":{"name":"A"}}' });
    expect(p.route).toBe('json');
    expect(p.result.kind).toBe('already');
  });

  it('the same function with no app.json: a member after the spread that keeps the plugins of the config (WAC-07)', () => {
    const code = "import { ExpoConfig, ConfigContext } from 'expo/config';\n\nexport default ({ config }: ConfigContext): ExpoConfig => ({\n  ...config,\n  name: 'my-app',\n  slug: 'my-app',\n});\n";
    roundTrip(
      'app.config.ts',
      code,
      "import { ExpoConfig, ConfigContext } from 'expo/config';\n\nexport default ({ config }: ConfigContext): ExpoConfig => ({\n  ...config,\n  plugins: [\n    ...(config.plugins ?? []),\n    '@espresso-notify/react-native',\n  ],\n  name: 'my-app',\n  slug: 'my-app',\n});\n",
    );
  });

  it('a spread after the spread of the config may replace plugins: the member goes after the last spread, even with app.json (WAC-07)', () => {
    const code = 'const extra = { name: "B" };\nexport default ({ config }) => ({\n  ...config,\n  ...extra\n});\n';
    roundTrip('app.config.js', code, 'const extra = { name: "B" };\nexport default ({ config }) => ({\n  ...config,\n  ...extra,\n  plugins: [\n    ...(config.plugins ?? []),\n    "@espresso-notify/react-native",\n  ]\n});\n', { name: 'app.json', text: '{"expo":{}}' });
  });

  it('a context parameter: ctx.config', () => {
    const code = "module.exports = (ctx) => {\n  return { ...ctx.config, name: 'A' };\n};\n";
    roundTrip('app.config.js', code, "module.exports = (ctx) => {\n  return { ...ctx.config, plugins: [...(ctx.config.plugins ?? []), '@espresso-notify/react-native'], name: 'A' };\n};\n");
  });

  it('an async function with a block body', () => {
    const code = "export default async function ({ config }) {\n  const name = 'A';\n  return {\n    name,\n    plugins: [\n      'expo-router',\n    ],\n  };\n}\n";
    roundTrip('app.config.mjs', code, "export default async function ({ config }) {\n  const name = 'A';\n  return {\n    name,\n    plugins: [\n      'expo-router',\n      '@espresso-notify/react-native',\n    ],\n  };\n}\n");
  });

  it('several returns: each object gets the plugin', () => {
    const code = "export default ({ config }) => {\n  if (process.env.X) {\n    return {\n      name: 'A',\n      plugins: [\n        'a',\n      ],\n    };\n  }\n  return {\n    name: 'B',\n    plugins: [\n      'b',\n    ],\n  };\n};\n";
    const p = plan('app.config.js', code);
    const out = apply(code, p.result);
    expect(out.split(PLUGIN)).toHaveLength(3);
    expect(plan('app.config.js', out).result.kind).toBe('already');
    expect(undoOwned(out, 'app.config.js')).toBe(code);
  });

  it('satisfies and as', () => {
    const code = "import type { ExpoConfig } from 'expo/config';\n\nconst config = {\n  name: 'A',\n  plugins: [\n    'expo-router',\n  ],\n} satisfies ExpoConfig;\n\nexport default config as ExpoConfig;\n";
    roundTrip('app.config.ts', code, code.replace("    'expo-router',\n", "    'expo-router',\n    '@espresso-notify/react-native',\n"));
  });

  it('a helper call around the object: withX({...}) and defineConfig(...) (WAC-03)', () => {
    const code = "import { withSentry } from '@sentry/react-native/expo';\n\nexport default withSentry({\n  name: 'A',\n  plugins: [\n    'expo-router',\n  ],\n});\n";
    roundTrip('app.config.ts', code, code.replace("    'expo-router',\n", "    'expo-router',\n    '@espresso-notify/react-native',\n"));
    const define = "const defineConfig = (c) => c;\nexport default defineConfig(({ config }) => ({\n  ...config,\n  name: 'A',\n}));\n";
    expect(plan('app.config.js', define, { name: 'app.json', text: '{}' }).route).toBe('json');
  });

  it('plugins bound to a list in the same file: the list gets the plugin (WAC-04)', () => {
    const code = "const plugins = [\n  'expo-router',\n];\n\nmodule.exports = {\n  name: 'A',\n  plugins,\n};\n";
    roundTrip('app.config.js', code, "const plugins = [\n  'expo-router',\n  '@espresso-notify/react-native',\n];\n\nmodule.exports = {\n  name: 'A',\n  plugins,\n};\n");
  });

  it('a conditional plugins: [...(EXPR ?? []), ...] with EXPR byte for byte (WAC-05)', () => {
    const code = "const dev = process.env.DEV === '1';\nmodule.exports = {\n  name: 'A',\n  plugins: dev ? ['expo-dev-client'] : [],\n};\n";
    roundTrip('app.config.js', code, "const dev = process.env.DEV === '1';\nmodule.exports = {\n  name: 'A',\n  plugins: [...((dev ? ['expo-dev-client'] : []) ?? []), '@espresso-notify/react-native'],\n};\n");
  });

  it('a .filter(Boolean) list and a call of another file (WAC-05)', () => {
    const filtered = "module.exports = {\n  plugins: ['a', process.env.X && 'b'].filter(Boolean),\n};\n";
    roundTrip('app.config.js', filtered, "module.exports = {\n  plugins: [...(['a', process.env.X && 'b'].filter(Boolean) ?? []), '@espresso-notify/react-native'],\n};\n");
    const imported = "import { plugins } from './plugins';\nexport default {\n  name: 'A',\n  plugins,\n};\n";
    roundTrip('app.config.ts', imported, "import { plugins } from './plugins';\nexport default {\n  name: 'A',\n  plugins: [...(plugins ?? []), '@espresso-notify/react-native'],\n};\n");
  });

  it('a conditional export: both objects get the plugin', () => {
    const code = "export default process.env.CI\n  ? { name: 'A', plugins: ['a'] }\n  : { name: 'B', plugins: ['b'] };\n";
    roundTrip('app.config.ts', code, "export default process.env.CI\n  ? { name: 'A', plugins: ['a', '@espresso-notify/react-native'] }\n  : { name: 'B', plugins: ['b', '@espresso-notify/react-native'] };\n");
  });

  it('one branch spreads the config of app.json and the other does not: both get a plugins member, the first one keeping the plugins of app.json', () => {
    const code = 'export default ({ config }) => (process.env.CI ? { ...config, name: "A" } : { name: "B" });\n';
    roundTrip(
      'app.config.ts',
      code,
      'export default ({ config }) => (process.env.CI ? { ...config, plugins: [...(config.plugins ?? []), "@espresso-notify/react-native"], name: "A" } : { plugins: ["@espresso-notify/react-native"], name: "B" });\n',
      { name: 'app.json', text: '{"expo":{}}' },
    );
  });

  it('a list of names given by the caller: the missing ones only, in order', () => {
    const code = "module.exports = {\n  plugins: [\n    'expo-localization',\n  ],\n};\n";
    const p = plan('app.config.js', code, null, 'linux', ['expo-localization', 'expo-secure-store', PLUGIN]);
    expect(apply(code, p.result)).toBe("module.exports = {\n  plugins: [\n    'expo-localization',\n    'expo-secure-store',\n    '@espresso-notify/react-native',\n  ],\n};\n");
  });
});

// WAC-11: --undo takes the element of the SDK back (and the member or the wrapper the wizard added when nothing else is left in
// it). The plugins Expo would have added stay, as they do in app.json: the result is the edit with those names only.
describe('undo of the plugin written with the Expo plugins (WAC-11)', () => {
  const EXPO = ['expo-localization', 'expo-secure-store'];
  const SHAPES: [string, string, string, string?][] = [
    ...FIXTURES.map((f): [string, string, string] => [f.label, f.name, f.code]),
    ['a function that spreads the config, with no app.json', 'app.config.ts', 'export default ({ config }) => ({\n  ...config,\n  name: "A",\n});\n'],
    ['an object on one line with no plugins', 'app.config.ts', 'export default { name: "A" };\n'],
    // `plugins: ["<sdk>"]` reads as the member the wizard adds to an empty object, so it goes as a whole (no plugin either way)
    ['an empty list on one line', 'app.config.js', 'module.exports = { plugins: [] };\n', 'module.exports = {};\n'],
    ['a conditional plugins', 'app.config.js', "module.exports = {\n  plugins: process.env.X ? ['a'] : [],\n};\n"],
    ['a conditional export', 'app.config.ts', "export default process.env.CI\n  ? { name: 'A', plugins: ['a'] }\n  : { name: 'B' };\n"],
    ['plugins bound to a list', 'app.config.js', "const plugins = [\n  'expo-router',\n];\n\nmodule.exports = {\n  name: 'A',\n  plugins,\n};\n"],
  ];

  it.each(SHAPES)('%s: undo leaves the file as the edit with the Expo plugins only would have made it; with the SDK alone, the bytes of before', (_label, name, code, undoneAlone = code) => {
    const withExpo = plan(name, code, null, 'linux', [PLUGIN, ...EXPO]);
    const expoOnly = plan(name, code, null, 'linux', EXPO);
    const edited = apply(code, withExpo.result);
    expect(edited).toContain(PLUGIN);
    expect(undoOwned(edited, name)).toBe(apply(code, expoOnly.result));
    const alone = apply(code, plan(name, code).result);
    expect(undoOwned(alone, name)).toBe(undoneAlone);
  });
});

describe('a shape with no safe edit is left alone, with the exact line and why (WAC-12, WAC-13)', () => {
  it.each([
    ['a require of another file', "module.exports = require('./config.base');\n", 'a require of another file'],
    ['a function imported from another file', "import { make } from './make';\nexport default make;\n", 'comes from another file'],
    ['a call with nothing written in the file', "import { make } from './make';\nexport default make();\n", 'the result of a call'],
    ['nothing exported', "const a = 1;\n", 'exports nothing'],
    ['code Babel cannot read', 'export default {\n  plugins: [\n', 'cannot read it'],
    ['options given to a function of another file', "import { makeConfig } from './make';\nexport default makeConfig({ variant: process.env.V });\n", 'the result of a call'],
    ['a list given to a call', "export default makeConfig(['@espresso-notify/react-native']);\n", 'a list, not an object'],
    ['a value chosen with ||', "import base from './base';\nexport default base || {};\n", 'chosen with && or ||'],
  ])('%s', (_label, code, why) => {
    const p = plan('app.config.js', code);
    expect(p.result.kind).toBe('manual');
    if (p.result.kind !== 'manual') return;
    expect(p.result.why).toContain(why);
    expect(p.result.why).toContain(`"${PLUGIN}"`);
    expect(p.result.snippet).toBe(`"${PLUGIN}"`);
    expect(p.lines.map((l) => l.text).join('\n')).toContain(`"${PLUGIN}"`);
  });

  it('a file over the size cap is not parsed', () => {
    const p = plan('app.config.js', `module.exports = { plugins: [] };\n//${'x'.repeat(1024 * 1024)}\n`);
    expect(p.result.kind).toBe('manual');
  });
});

describe('the backslash rule of the JSON beside the code (kept)', () => {
  it('a manual step off Windows, a check on Windows', () => {
    const json = { name: 'app.json', text: '{"expo":{"plugins":["@espresso-notify\\\\react-native"]}}' };
    const linux = plan('app.config.js', 'module.exports = makeConfig();\n', json, 'linux');
    expect(linux.result.kind).toBe('manual');
    expect(linux.result.kind === 'manual' && linux.result.why).toMatch(/with "\/", not "\\"\) in the "plugins" list of app\.json/);
    expect(linux.lines.some((l) => l.stream === 'err')).toBe(true);
    const win = plan('app.config.js', `module.exports = {\n${BODY}};\n`, json, 'win32');
    expect(win.result.kind).toBe('edit');
    expect(win.checks.join(' ')).toMatch(/Check app\.json: the plugin is written with "\\"/);
  });
});
