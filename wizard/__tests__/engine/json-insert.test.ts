import path from 'path';
import {
  addPluginsToJsonText,
  detectEol,
  findFile,
  findFolder,
  formatJson,
  insertPluginsIntoJsonBytes,
  isEspressoPlugin,
  isJson5Like,
  jsonStyle,
  majorFromRange,
  PLUGIN,
  pluginCounts,
  removePluginFromJsonText,
  scanJson,
} from '../../src/engine/json-insert';
import { applySplices, type EditResult } from '../../src/engine/splice';

const NAME = `"${PLUGIN}"`;
const add = (text: string): string => {
  const result = addPluginsToJsonText(text);
  if ('problem' in result) throw new Error(result.problem);
  return result.text;
};
const apply = (text: string, result: EditResult): string => {
  if (result.kind !== 'edit') throw new Error(`not an edit: ${result.kind} ${'why' in result ? result.why : ''}`);
  return applySplices(Buffer.from(text, 'utf8'), result.splices).toString('utf8');
};

// feature: platform.installer
describe('addPluginsToJsonText inserts one piece of text (SSF-02.12, SW2-07.3)', () => {
  it('keeps 1.0, an integer above 2^53, \\u escapes, \\/ and a repeated key as the person wrote them', () => {
    const before =
      '{\n  "expo": {\n    "name": "caf\\u00e9 \\/ x",\n    "version": 1.0,\n    "extra": {\n      "big": 12345678901234567890,\n      "dup": 1,\n      "dup": 2,\n      "exp": 1E3\n    }\n  }\n}\n';
    const after = add(before);
    expect(after).toBe(before.replace('\n  }\n}\n', `,\n    "plugins": [\n      ${NAME}\n    ]\n  }\n}\n`));
    for (const kept of ['1.0', '\\u00e9', '\\/', '12345678901234567890', '"dup": 1', '"dup": 2', '1E3']) expect(after).toContain(kept);
  });

  it('appends to a list written over several lines with CRLF and tabs, and touches nothing else', () => {
    const before = '{\r\n\t"expo": {\r\n\t\t"name": "A",\r\n\t\t"plugins": [\r\n\t\t\t"expo-router"\r\n\t\t],\r\n\t\t"slug": "a"\r\n\t}\r\n}\r\n';
    expect(add(before)).toBe(before.replace('"expo-router"', `"expo-router",\r\n\t\t\t${NAME}`));
  });

  it.each([
    ['a compact list', '{"expo":{"plugins":["a","b"]}}', `{"expo":{"plugins":["a","b",${NAME}]}}`],
    ['a list with spaces inside the brackets', '{ "expo": { "plugins": [ "a", "b" ] } }', `{ "expo": { "plugins": [ "a", "b", ${NAME} ] } }`],
    ['a list with one entry', '{"expo":{"plugins":["a"]}}', `{"expo":{"plugins":["a", ${NAME}]}}`],
    ['an empty list', '{"expo":{"plugins":[]}}', `{"expo":{"plugins":[${NAME}]}}`],
    ['an empty list on several lines', '{\n  "expo": {\n    "plugins": [\n    ]\n  }\n}', `{\n  "expo": {\n    "plugins": [\n      ${NAME}\n    ]\n  }\n}`],
    ['an entry that is a [name, options] pair', '{"expo":{"plugins":[["a",{"x":1}]]}}', `{"expo":{"plugins":[["a",{"x":1}], ${NAME}]}}`],
    ['a string with brackets, quotes and the word plugins inside', '{"expo":{"name":"a \\"plugins\\": [ ] ]","plugins":["a"]}}', `{"expo":{"name":"a \\"plugins\\": [ ] ]","plugins":["a", ${NAME}]}}`],
  ])('%s', (_label, before, expected) => {
    expect(add(before)).toBe(expected);
  });

  it.each([
    ['2 spaces', '{\n  "expo": {\n    "name": "A"\n  }\n}\n', `{\n  "expo": {\n    "name": "A",\n    "plugins": [\n      ${NAME}\n    ]\n  }\n}\n`],
    ['4 spaces and no final newline', '{\n    "expo": {\n        "name": "A"\n    }\n}', `{\n    "expo": {\n        "name": "A",\n        "plugins": [\n            ${NAME}\n        ]\n    }\n}`],
    ['tabs and CRLF', '{\r\n\t"expo": {\r\n\t\t"name": "A"\r\n\t}\r\n}\r\n', `{\r\n\t"expo": {\r\n\t\t"name": "A",\r\n\t\t"plugins": [\r\n\t\t\t${NAME}\r\n\t\t]\r\n\t}\r\n}\r\n`],
    ['a compact file', '{"expo":{"name":"A"}}', `{"expo":{"name":"A","plugins":[${NAME}]}}`],
    ['a space before the colon', '{ "expo" : { "name" : "A" } }', `{ "expo" : { "name" : "A", "plugins" : [${NAME}] } }`],
    ['no "expo" wrapper', '{\n  "name": "Flat"\n}\n', `{\n  "name": "Flat",\n  "plugins": [\n    ${NAME}\n  ]\n}\n`],
    ['an empty "expo" object (no style to copy: the usual ": ")', '{"expo":{}}', `{"expo":{"plugins": [${NAME}]}}`],
    ['an empty "expo" object over several lines', '{\n  "expo": {\n  }\n}\n', `{\n  "expo": {\n    "plugins": [\n      ${NAME}\n    ]\n  }\n}\n`],
    ['a byte order mark', '\uFEFF{\r\n  "expo": {\r\n    "name": "A"\r\n  }\r\n}\r\n', `\uFEFF{\r\n  "expo": {\r\n    "name": "A",\r\n    "plugins": [\r\n      ${NAME}\r\n    ]\r\n  }\r\n}\r\n`],
  ])('adds the "plugins" key, in the style of the file: %s', (_label, before, expected) => {
    expect(add(before)).toBe(expected);
  });

  it('puts the key in the object that Expo reads: "expo" when it is an object, else the file itself', () => {
    const wrapped = add('{"name":"outside","expo":{"name":"inside"}}');
    expect(JSON.parse(wrapped).expo.plugins).toEqual([PLUGIN]);
    expect(JSON.parse(wrapped).plugins).toBeUndefined();
    expect(add('{"expo":null,"name":"flat"}')).toBe(`{"expo":null,"name":"flat","plugins":[${NAME}]}`);
  });

  it.each([0, 1, 2, 3, 4, '\t'])('changes only the plugins list of every layout (indent %j)', (indent) => {
    const bases: object[] = [
      { expo: { name: 'A', slug: 'a', version: '1.0.0', ios: { bundleIdentifier: 'x.y' }, extra: { eas: { projectId: 'p' } } } },
      { expo: { name: 'A', plugins: ['expo-router', ['expo-build-properties', { ios: { useFrameworks: 'static' } }]], scheme: 'a' } },
      { expo: { plugins: [] } },
      { name: 'Flat', slug: 'flat', plugins: ['x'], extra: {} },
      { expo: { name: 'A', list: [1, [2, { a: [] }], {}], empty: {}, plugins: ['a'], tail: [] } },
    ];
    for (const base of bases) {
      const before = JSON.stringify(base, null, indent) + (indent ? '\n' : '');
      const expected = JSON.parse(before);
      const target = expected.expo && typeof expected.expo === 'object' ? expected.expo : expected;
      target.plugins = [...(target.plugins || []), PLUGIN];
      expect(JSON.parse(add(before))).toEqual(expected);
    }
  });

  it('adds several plugins as one piece of text', () => {
    const result = addPluginsToJsonText('{\n  "expo": {\n    "plugins": [\n      "a"\n    ]\n  }\n}\n', ['b', PLUGIN]);
    expect(result).toEqual({ text: `{\n  "expo": {\n    "plugins": [\n      "a",\n      "b",\n      ${NAME}\n    ]\n  }\n}\n` });
  });
});

describe('what is left alone (SSF-02.8, .9, .13)', () => {
  it.each([
    ['a line comment', '{\n  "expo": {\n    // the name\n    "name": "A"\n  }\n}\n'],
    ['a block comment', '{ /* app */ "expo": { "name": "A" } }\n'],
    ['a trailing comma', '{\n  "expo": {\n    "name": "A",\n  },\n}\n'],
  ])('%s: returns a problem and the bytes stay, with a manual step from the bytes entry point', (_label, text) => {
    expect(addPluginsToJsonText(text)).toEqual({ problem: 'is not valid JSON' });
    const result = insertPluginsIntoJsonBytes(Buffer.from(text), [PLUGIN], 'app.json');
    expect(result).toMatchObject({ kind: 'manual', file: 'app.json', snippet: NAME });
    if (result.kind === 'manual') expect(result.why).toMatch(/comments or a trailing comma, which Expo accepts/);
  });

  it('says "not valid JSON" for a file that is broken even without its comments', () => {
    const result = insertPluginsIntoJsonBytes(Buffer.from('{ "expo": { "name": }'), [PLUGIN], 'app.json');
    expect(result).toMatchObject({ kind: 'manual' });
    if (result.kind === 'manual') expect(result.why).toBe('app.json is not valid JSON');
  });

  it('keeps a comment marker inside a string out of the way', () => {
    const before = '{ "expo": { "name": "http://example.test // not a comment", "slug": "a" } }';
    expect(JSON.parse(add(before)).expo.name).toBe('http://example.test // not a comment');
  });

  it('isJson5Like is true for comments and trailing commas only', () => {
    expect(isJson5Like('{"a": 1, // x\n}')).toBe(true);
    expect(isJson5Like('{"a": [1, 2,],}')).toBe(true);
    expect(isJson5Like('{"a": }')).toBe(false);
    expect(isJson5Like('{"a": "x // y",}')).toBe(true);
  });

  it.each([
    ['a JSON array at the root', '[]\n', /array/],
    ['a JSON array with content', '[{"expo":{}}]\n', /array/],
    ['null', 'null\n', /object/],
    ['a number', '7\n', /object/],
    ['"plugins" that is a string', '{"expo":{"plugins":"other"}}', /"plugins".*not a list/],
    ['"plugins" that is null', '{"expo":{"plugins":null}}', /"plugins".*not a list/],
    ['"plugins" that is an object', '{"expo":{"plugins":{"a":1}}}', /"plugins".*not a list/],
    ['"expo" that is a list', '{"expo":[1]}', /"expo".*not an object/],
    ['"expo" that is a string', '{"expo":"text"}', /"expo".*not an object/],
    ['"expo" that is false', '{"expo":false}', /"expo".*not an object/],
    ['"expo" that is 0', '{"expo":0}', /"expo".*not an object/],
    ['"expo" written twice', '{"expo":{"name":"a"},"expo":{"name":"b"}}', /"expo".*twice/],
    ['"plugins" written twice', '{"expo":{"plugins":["a"],"plugins":["b"]}}', /"plugins".*twice/],
  ])('%s: a problem that names the reason, and no bytes', (_label, text, reason) => {
    const result = addPluginsToJsonText(text);
    expect(result).toHaveProperty('problem');
    expect((result as { problem: string }).problem).toMatch(reason);
    expect(insertPluginsIntoJsonBytes(Buffer.from(text), [PLUGIN], 'app.config.json').kind).toBe('manual');
  });

  it('leaves a file that is not UTF-8 with the same bytes and says so (SSF-02.18)', () => {
    const latin1 = Buffer.from('{"expo":{"name":"caf\xe9"}}', 'latin1');
    const utf16 = Buffer.from('\uFEFF{"expo":{}}', 'utf16le');
    for (const bytes of [latin1, utf16]) {
      const copy = Buffer.from(bytes);
      const result = insertPluginsIntoJsonBytes(bytes, [PLUGIN], 'app.json');
      expect(result).toMatchObject({ kind: 'manual', file: 'app.json', snippet: NAME });
      if (result.kind === 'manual') expect(result.why).toMatch(/is not valid UTF-8/);
      expect(bytes.equals(copy)).toBe(true);
    }
  });
});

describe('insertPluginsIntoJsonBytes writes one insertion in the bytes of the file (SSF-02.12, .18)', () => {
  it('changes no byte but the inserted ones, with a BOM and characters that take several bytes', () => {
    const before = Buffer.from('\uFEFF{\r\n  "expo": {\r\n    "name": "café 日本 😀",\r\n    "version": 1.0\r\n  }\r\n}\r\n', 'utf8');
    const result = insertPluginsIntoJsonBytes(before, [PLUGIN], 'app.json');
    if (result.kind !== 'edit') throw new Error(result.kind);
    expect(result.splices).toHaveLength(1);
    expect(result.splices[0].start).toBe(result.splices[0].end);
    const after = applySplices(before, result.splices);
    expect(after.subarray(0, 3)).toEqual(Buffer.from([0xef, 0xbb, 0xbf]));
    expect(after.toString('utf8')).toBe(add(before.toString('utf8')));
    expect(after.toString('utf8')).toContain('"version": 1.0,\r\n    "plugins": [');
  });
});

describe('the plugin written another way is the same plugin (SSF-02.6, .7)', () => {
  const entries = [
    PLUGIN,
    `${PLUGIN}/app.plugin.js`,
    `${PLUGIN}/app.plugin`,
    `./node_modules/${PLUGIN}/app.plugin.js`,
    `node_modules/${PLUGIN}/app.plugin.js`,
    '.\\node_modules\\@espresso-notify\\react-native\\app.plugin.js',
    '@espresso-notify\\react-native\\app.plugin.js',
    'C:\\Users\\João Silva\\meu app\\node_modules\\@espresso-notify\\react-native\\app.plugin.js',
    '/home/ana/meu app/node_modules/@espresso-notify/react-native/app.plugin.js',
  ];
  const notThePlugin = ['@espresso-notify/react-native-extra', '@espresso-notify/web', 'react-native', './plugins/@espresso-notify/react-native.js', '', 7, null];

  it.each([['path.posix', path.posix], ['path.win32', path.win32]])('isEspressoPlugin gives the same answer under %s', (_name, pathModule) => {
    for (const entry of entries) expect(isEspressoPlugin(entry, pathModule)).toBe(true);
    for (const entry of entries) expect(isEspressoPlugin([entry, { apsEnvironment: 'production' }], pathModule)).toBe(true);
    for (const entry of notThePlugin) expect(isEspressoPlugin(entry, pathModule)).toBe(false);
  });

  it.each(['linux', 'darwin'])('a spelling with a backslash does not count on %s, and the ones with / do', (platform) => {
    for (const entry of entries) {
      expect(pluginCounts(entry, platform)).toBe(!entry.includes('\\'));
      expect(pluginCounts([entry, {}], platform)).toBe(!entry.includes('\\'));
    }
  });

  it('every spelling counts on Windows, and a similar name never does', () => {
    for (const entry of entries) expect(pluginCounts(entry, 'win32', path.win32)).toBe(true);
    for (const entry of notThePlugin) expect(pluginCounts(entry, 'win32', path.win32)).toBe(false);
  });
});

describe('file and folder names with another case (SW2-07.4)', () => {
  it.each([['path.posix', path.posix], ['path.win32', path.win32]])('findFile and findFolder find them under %s', (_name, p) => {
    const entries = [
      { name: p.basename(p.join('proj', 'App.JSON')), directory: false },
      { name: p.basename(p.join('proj', 'iOS')), directory: true },
      { name: 'ANDROID', directory: false },
    ];
    expect(findFile(entries, ['app.config.json', 'app.json'])).toBe('App.JSON');
    expect(findFile(entries, ['app.config.json'])).toBeUndefined();
    expect(findFolder(entries, 'ios')).toBe('iOS');
    expect(findFolder(entries, 'android')).toBeUndefined();
  });

  it('prefers the exact name over a case variant', () => {
    expect(findFile([{ name: 'App.json', directory: false }, { name: 'app.json', directory: false }], ['app.json'])).toBe('app.json');
  });
});

describe('the helpers kept from the setup command', () => {
  it('majorFromRange reads a range that names one major and refuses the rest', () => {
    for (const [range, major] of [['^53.0.0', 53], ['57.x', 57], ['53', 53], ['~57.0.26', 57], ['v54.1', 54]] as const) expect(majorFromRange(range)).toBe(major);
    for (const range of ['>=52 <58', '>=53', 'latest', '*', '^53.0.0 || ^54.0.0', '', undefined]) expect(majorFromRange(range)).toBeNull();
  });

  it('detectEol, jsonStyle and formatJson round-trip both endings', () => {
    expect(detectEol('a\r\nb\r\n')).toBe('\r\n');
    expect(detectEol('a\nb\n')).toBe('\n');
    expect(detectEol('a\r\nb\nc\n')).toBe('\n');
    expect(detectEol('{}')).toBe('\n');
    const style = jsonStyle('\uFEFF{\r\n    "a": 1\r\n}\r\n');
    expect(style).toEqual({ indent: '    ', newline: true, eol: '\r\n', bom: '\uFEFF' });
    expect(formatJson({ a: [1] }, style)).toBe('\uFEFF{\r\n    "a": [\r\n        1\r\n    ]\r\n}\r\n');
  });

  it('scanJson reads the places of members and elements', () => {
    const text = '{"a": [1, {"b": 2}], "c": "x"}';
    const root = scanJson(text);
    expect(root.members.map((m) => m.key)).toEqual(['a', 'c']);
    expect(text.slice(root.members[0].value.start, root.members[0].value.end)).toBe('[1, {"b": 2}]');
    expect(root.members[0].value.elements).toHaveLength(2);
  });
});

describe('removePluginFromJsonText is the inverse of the insertion (SW2-06.11, SW2-07.4)', () => {
  type Maker = (indent: number | string) => object | string;
  const bases: [string, Maker][] = [
    ['plugins key missing, other members', () => ({ expo: { name: 'A', slug: 'a', version: '1.0.0' } })],
    ['plugins key missing, flat file', () => ({ name: 'Flat', slug: 'flat' })],
    ['plugins key missing, wrapper empty of members but for one', () => ({ expo: { name: 'A' }, extra: 1 })],
    ['plugins list with entries', () => ({ expo: { name: 'A', plugins: ['expo-router', ['expo-build-properties', { ios: { useFrameworks: 'static' } }]], scheme: 'a' } })],
    ['plugins list with one entry', () => ({ expo: { plugins: ['expo-router'] } })],
    ['plugins last member of the object', () => ({ expo: { name: 'A', plugins: ['a', 'b', 'c'] } })],
    ['empty list written with a space', (indent) => JSON.stringify({ expo: { name: 'A', plugins: [] } }, null, indent).replace('[]', '[ ]')],
    ['empty list written over blank lines', (indent) => JSON.stringify({ expo: { name: 'A', plugins: [] } }, null, indent).replace('[]', `[\n\n${indent === '\t' ? '\t\t' : ' '.repeat(Number(indent) * 2)}]`)],
  ];
  const layouts: (number | string)[] = [2, 4, '\t'];

  const variants: { label: string; build(text: string): string }[] = [
    { label: 'LF with a final newline', build: (t) => t + '\n' },
    { label: 'LF without a final newline', build: (t) => t },
    { label: 'CRLF with a final newline', build: (t) => t.replace(/\n/g, '\r\n') + '\r\n' },
    { label: 'CRLF without a final newline', build: (t) => t.replace(/\n/g, '\r\n') },
    { label: 'BOM and CRLF', build: (t) => '\uFEFF' + t.replace(/\n/g, '\r\n') + '\r\n' },
    { label: 'BOM and LF', build: (t) => '\uFEFF' + t + '\n' },
  ];

  it.each(bases.flatMap(([label, make]) => layouts.map((indent) => [label, make, indent] as const)))('gives back the bytes of before: %s, indent %j', (_label, make, indent) => {
    const made = make(indent);
    const text = typeof made === 'string' ? made : JSON.stringify(made, null, indent);
    for (const variant of variants) {
      const before = variant.build(text);
      const inserted = add(before);
      expect(inserted).not.toBe(before);
      const removed = apply(inserted, removePluginFromJsonText(inserted));
      expect(removed).toBe(before);
    }
  });

  it.each([
    ['a compact file', '{"expo":{"name":"A"}}'],
    ['a compact list', '{"expo":{"plugins":["a","b"]}}'],
    ['a list of one in a compact file', '{"expo":{"plugins":["a"]}}'],
    ['a flat compact file', '{"name":"Flat"}'],
    ['an empty object', '{"expo":{}}'],
    ['an empty object over several lines', '{\n  "expo": {\n  }\n}\n'],
    ['an empty list with a space', '{ "expo": { "plugins": [ ] } }'],
  ])('gives back the bytes of before: %s', (_label, before) => {
    expect(apply(add(before), removePluginFromJsonText(add(before)))).toBe(before);
  });

  it('removes the exact bytes with a byte order mark and characters that take several bytes before the element', () => {
    const before = '\uFEFF{\r\n  "expo": {\r\n    "name": "café 日本 😀",\r\n    "plugins": ["é"]\r\n  }\r\n}\r\n';
    const inserted = add(before);
    const result = removePluginFromJsonText(inserted);
    if (result.kind !== 'edit') throw new Error(result.kind);
    expect(applySplices(Buffer.from(inserted), result.splices).equals(Buffer.from(before))).toBe(true);
    expect(result.splices).toHaveLength(1);
    expect(result.splices[0].text).toBe('');
  });

  it('removes the whole "plugins" member only when it has the shape of a key the wizard created', () => {
    const created = add('{\n  "expo": {\n    "name": "A"\n  }\n}\n');
    expect(apply(created, removePluginFromJsonText(created))).not.toContain('plugins');
    // the same list with the element after another one: the key stays, the element goes
    const other = '{\n  "expo": {\n    "plugins": [\n      "a",\n      ' + NAME + '\n    ]\n  }\n}\n';
    expect(apply(other, removePluginFromJsonText(other))).toBe('{\n  "expo": {\n    "plugins": [\n      "a"\n    ]\n  }\n}\n');
  });

  it('records as a known limit that an empty list the person wrote on one line of a one-line object is removed with its key', () => {
    // `[]` becomes `["name"]`, which is the shape of a key the wizard created: the two cannot be told apart
    const before = '{"expo":{"name":"A","plugins":[]}}';
    const removed = apply(add(before), removePluginFromJsonText(add(before)));
    expect(removed).not.toBe(before);
    expect(JSON.parse(removed)).toEqual({ expo: { name: 'A' } });
    // in a file with a line per member the same empty list comes back as it was
    const spread = '{\n  "expo": {\n    "name": "A",\n    "plugins": []\n  }\n}\n';
    expect(apply(add(spread), removePluginFromJsonText(add(spread)))).toBe(spread);
  });

  it('leaves an entry with options, another spelling, and a "plugins" that is not a list untouched', () => {
    for (const text of [
      `{"expo":{"plugins":[["${PLUGIN}",{"apsEnvironment":"production"}]]}}`,
      `{"expo":{"plugins":["${PLUGIN}/app.plugin.js"]}}`,
      `{"expo":{"plugins":["./node_modules/${PLUGIN}/app.plugin.js"]}}`,
      `{"expo":{"plugins":["${PLUGIN}-extra"]}}`,
      `{"expo":{"plugins":"${PLUGIN}"}}`,
      '{"expo":{"plugins":[]}}',
      '{"expo":{}}',
    ]) {
      const result = removePluginFromJsonText(text);
      expect(['already', 'manual']).toContain(result.kind);
    }
    // the first four say "not there", never an edit
    expect(removePluginFromJsonText(`{"expo":{"plugins":[["${PLUGIN}",{"x":1}]]}}`).kind).toBe('already');
  });

  it('touches no other entry and no identical element in another place', () => {
    const text = `{"expo":{"plugins":["a",${NAME},"b"],"android":{"plugins":[${NAME}]},"list":[${NAME}]}}`;
    const after = apply(text, removePluginFromJsonText(text));
    expect(after).toBe(`{"expo":{"plugins":["a","b"],"android":{"plugins":[${NAME}]},"list":[${NAME}]}}`);
    // an element only in another place is not ours to remove
    expect(removePluginFromJsonText(`{"expo":{"plugins":["a"],"android":{"plugins":[${NAME}]}}}`).kind).toBe('already');
    // two identical entries: the last one, the one the insertion would have appended
    const twice = `{"expo":{"plugins":[${NAME},"x",${NAME}]}}`;
    expect(apply(twice, removePluginFromJsonText(twice))).toBe(`{"expo":{"plugins":[${NAME},"x"]}}`);
    // the first of two when it stands alone before another entry
    const first = `{"expo":{"plugins":[${NAME},"x"]}}`;
    expect(apply(first, removePluginFromJsonText(first))).toBe('{"expo":{"plugins":["x"]}}');
  });

  it('gives a manual step, with the exact line, for a file it cannot read', () => {
    for (const text of ['{ // c\n "expo": {} }', '{"expo":', '[]', '{"expo":[1]}', '{"expo":{"plugins":["a"],"plugins":["b"]}}', '{"expo":{"plugins":"x","plugins":[]}}']) {
      const result = removePluginFromJsonText(text, 'app.json');
      expect(result).toMatchObject({ kind: 'manual', file: 'app.json', snippet: NAME });
    }
  });

  it('the removal of a nonexistent plugin on an unrelated file says it is not there', () => {
    expect(removePluginFromJsonText('{"name":"x"}').kind).toBe('already');
  });
});
