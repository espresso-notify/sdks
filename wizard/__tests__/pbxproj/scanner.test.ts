import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ESPRESSO_ID_PREFIX, hasPrefix, isIdOf, objectId } from '../../src/bare/ios/pbxproj/ids';
import * as scannerModule from '../../src/bare/ios/pbxproj/scanner';
import { PbxprojError, entryOf, objectsOf, parseTree, scan, stringOf, stringsOf, tokenize, type DictNode, type Node } from '../../src/bare/ios/pbxproj/scanner';
import { RN_APP, RN_IOS_FOUR, rnFixture } from '../helpers/rn';

const CORPUS = path.resolve(__dirname, '..', '..', 'fixtures', 'pbxproj');

interface XcodeLib {
  project(file: string): { parseSync(): { hash: { project: { objects: Record<string, Record<string, unknown>> } }; writeSync(): string } };
}
// eslint-disable-next-line @typescript-eslint/no-require-imports
const xcode = require('xcode') as XcodeLib;

/** Every `project.pbxproj` under `dir` (the corpus and the folders that WIZARD_PBXPROJ_DIR names, to try the same checks on any folder). */
function pbxprojFiles(dir: string): { name: string; text: string }[] {
  const out: { name: string; text: string }[] = [];
  const walk = (folder: string): void => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name === 'project.pbxproj' || entry.name.endsWith('.pbxproj')) out.push({ name: path.relative(dir, full), text: readFileSync(full, 'utf8') });
    }
  };
  walk(dir);
  return out;
}

const corpus = pbxprojFiles(path.join(CORPUS, 'corpus'));
const templates = RN_IOS_FOUR.map((version) => ({ name: `rn ${version}`, text: rnFixture(version, `ios/${RN_APP}.xcodeproj/project.pbxproj`) }));
const extra = process.env.WIZARD_PBXPROJ_DIR ? pbxprojFiles(process.env.WIZARD_PBXPROJ_DIR) : [];
const all = [...templates, ...corpus, ...extra];

describe('the corpus', () => {
  it('holds about a dozen real projects, under 600 KB, as corpus.json pins them (fetch.mjs --check, offline)', () => {
    expect(corpus.length).toBeGreaterThanOrEqual(12);
    expect(corpus.reduce((sum, file) => sum + Buffer.byteLength(file.text), 0)).toBeLessThan(600 * 1024);
    expect(() => execFileSync(process.execPath, [path.join(CORPUS, 'fetch.mjs'), '--check'], { stdio: 'pipe' })).not.toThrow();
  });

  it('carries the Apache-2.0 license and the notice with it', () => {
    expect(readFileSync(path.join(CORPUS, 'LICENSE'), 'utf8')).toContain('Apache License');
    expect(readFileSync(path.join(CORPUS, 'NOTICE.md'), 'utf8')).toContain('Apache License 2.0');
  });

  it('includes projects whose values other readers rewrite (LastUpgradeCheck = 0910;): xcode does not write some of them back unchanged', () => {
    expect(corpus.some((file) => /LastUpgradeCheck = 0\d+;/.test(file.text))).toBe(true);
    const dir = mkdtempSync(path.join(tmpdir(), 'wizard-xcode-rewrite-'));
    try {
      const rewritten = corpus.filter((file) => {
        const target = path.join(dir, 'project.pbxproj');
        writeFileSync(target, file.text);
        return xcode.project(target).parseSync().writeSync() !== file.text;
      });
      expect(rewritten.length).toBeGreaterThan(0);
      for (const file of rewritten) expect(scan(file.text).byId.size).toBeGreaterThan(5);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('the ranges of the tokens (SW2-05.4)', () => {
  it.each(all.map((file) => [file.name, file.text] as const))('%s: the tokens follow one another with no gap and cover the whole file', (_name, text) => {
    const tokens = tokenize(text);
    let at = 0;
    for (const token of tokens) {
      expect(token.start).toBe(at);
      expect(token.end).toBeGreaterThan(token.start);
      at = token.end;
    }
    expect(at).toBe(text.length);
    expect(tokens.map((token) => text.slice(token.start, token.end)).join('')).toBe(text);
  });

  it.each(all.map((file) => [file.name, file.text] as const))('%s: every dictionary, list and entry of the tree lies inside its parent, in order', (_name, text) => {
    const check = (node: Node, from: number, to: number): void => {
      expect(node.start).toBeGreaterThanOrEqual(from);
      expect(node.end).toBeLessThanOrEqual(to);
      if (node.kind === 'dict') {
        expect(text[node.start]).toBe('{');
        expect(text[node.end - 1]).toBe('}');
        let cursor = node.start + 1;
        for (const entry of node.entries) {
          expect(entry.start).toBeGreaterThanOrEqual(cursor);
          expect(text[entry.end - 1]).toBe(';');
          check(entry.value, entry.keyEnd, entry.end);
          cursor = entry.end;
        }
      } else if (node.kind === 'list') {
        expect(text[node.start]).toBe('(');
        expect(text[node.end - 1]).toBe(')');
        let cursor = node.start + 1;
        for (const item of node.items) {
          expect(item.start).toBeGreaterThanOrEqual(cursor);
          check(item.value, item.start, item.end);
          cursor = item.end;
        }
      }
    };
    const root = parseTree(text);
    check(root, 0, text.length);
  });

  it.each(all.map((file) => [file.name, file.text] as const))('%s: the objects by id are found, with the app target and the root object among them', (_name, text) => {
    const project = scan(text);
    expect(project.byId.size).toBeGreaterThan(5);
    expect(project.rootObject).toBeDefined();
    expect(project.byId.get(project.rootObject!)?.isa).toBe('PBXProject');
    expect(objectsOf(project, 'PBXNativeTarget').length).toBeGreaterThan(0);
    for (const object of project.byId.values()) expect(text.slice(object.entry.keyStart, object.entry.keyEnd)).toBe(object.id);
  });

  it('reads a value the way Xcode writes it: quotes, escapes, comments and an empty list', () => {
    const tree = parseTree('// !$*UTF8*$!\n{\n\ta = "x \\"y\\" \\n";\n\tb /* c */ = ( A /* a */, "B C", );\n\td = {};\n\te = <ab12>;\n}\n');
    expect(stringOf(entryOf(tree, 'a')?.value)).toBe('x "y" \n');
    expect(stringsOf(entryOf(tree, 'b')?.value)).toEqual(['A', 'B C']);
    expect((entryOf(tree, 'd')?.value as DictNode).entries).toEqual([]);
    expect(stringOf(entryOf(tree, 'e')?.value)).toBe('<ab12>');
  });

  it('keeps the value as the file writes it: 0910 stays 0910', () => {
    const text = '{\n\tobjects = {\n\t\tAAA = {isa = PBXProject; attributes = {LastUpgradeCheck = 0910; }; };\n\t};\n}\n';
    const project = scan(text);
    const attributes = entryOf(project.byId.get('AAA')!.dict, 'attributes')!.value as DictNode;
    expect(stringOf(entryOf(attributes, 'LastUpgradeCheck')?.value)).toBe('0910');
  });
});

describe('what is not a project (SW2-05.4)', () => {
  const projectText = templates[0].text;

  it('empty or blank text raises a typed error', () => {
    for (const text of ['', ' \n\t', '// !$*UTF8*$!\n', '/* only a comment */']) {
      expect(() => scan(text)).toThrow(PbxprojError);
      expect(() => scan(text)).toThrow(expect.objectContaining({ code: 'Empty' }));
    }
  });

  it('garbage raises a typed error with a code', () => {
    const cases: [string, string][] = [
      ['not a project at all', 'Garbage'],
      ['[1, 2]', 'Garbage'],
      ['{ a = ; }', 'Garbage'],
      ['{ a = b }', 'Garbage'],
      ['{ = b; }', 'Garbage'],
      ['{ a = b; } trailing', 'Garbage'],
      ['{ a = (b c); }', 'Garbage'],
      ['{ a = b; }}', 'Garbage'],
      ['{ objects = x; }', 'NoObjects'],
    ];
    for (const [text, code] of cases) expect(() => scan(text)).toThrow(expect.objectContaining({ name: 'PbxprojError', code }));
  });

  it('a file cut anywhere raises a typed error and never anything else', () => {
    for (let cut = 0; cut < projectText.length; cut += 97) {
      try {
        scan(projectText.slice(0, cut));
      } catch (error) {
        expect(error).toBeInstanceOf(PbxprojError);
      }
    }
    expect(() => scan(projectText.slice(0, projectText.length - 3))).toThrow(expect.objectContaining({ code: 'Truncated' }));
  });

  it('a file with its lines shuffled or its bytes damaged raises a typed error or reads, and never throws anything else', () => {
    let seed = 12345;
    const random = (): number => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    const lines = projectText.split('\n');
    for (let round = 0; round < 60; round += 1) {
      const copy = [...lines];
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      const damaged = Array.from(copy.join('\n'));
      for (let n = 0; n < 5; n += 1) damaged[Math.floor(random() * damaged.length)] = '{}();="/*<\\'[Math.floor(random() * 11)];
      for (const text of [copy.join('\n'), damaged.join('')]) {
        try {
          scan(text);
        } catch (error) {
          expect(error).toBeInstanceOf(PbxprojError);
        }
      }
    }
  });

  it('dictionaries nested too deep are refused, without a stack overflow', () => {
    const deep = `{ a = ${'('.repeat(5000)}${')'.repeat(5000)}; }`;
    expect(() => scan(deep)).toThrow(expect.objectContaining({ code: 'TooDeep' }));
  });
});

describe('the module reads and never writes (SW2-05.4)', () => {
  it('exports only readers: no function that returns the file printed again', () => {
    expect(Object.keys(scannerModule).sort()).toEqual(
      ['MAX_DEPTH', 'PbxprojError', 'entryOf', 'objectsOf', 'parseTree', 'scan', 'stringOf', 'stringsOf', 'tokenize'].sort(),
    );
  });
});

describe('the ids of the wizard (SW2-06.13)', () => {
  it('the prefix is 8 hexadecimals and no id of the templates or of the 14 real projects starts with it', () => {
    expect(ESPRESSO_ID_PREFIX).toMatch(/^[0-9A-F]{8}$/);
    let ids = 0;
    for (const file of all) {
      for (const object of scan(file.text).byId.values()) {
        ids += 1;
        expect(object.id.startsWith(ESPRESSO_ID_PREFIX)).toBe(false);
      }
    }
    expect(ids).toBeGreaterThan(1000);
  });

  it('an id is 24 uppercase hexadecimals: the prefix and 16 from the hash of the kind and the path, the same every time', () => {
    const id = objectId('PBXFileReference', 'HelloWorld/HelloWorld.entitlements');
    expect(id).toMatch(/^C0FFEE01[0-9A-F]{16}$/);
    expect(id).toBe(objectId('PBXFileReference', 'HelloWorld/HelloWorld.entitlements'));
    expect(objectId('PBXBuildFile', 'HelloWorld/HelloWorld.entitlements')).not.toBe(id);
    expect(objectId('PBXFileReference', 'Other/Other.entitlements')).not.toBe(id);
    expect(hasPrefix(id)).toBe(true);
    expect(hasPrefix('13B07F961A680F5B00A75B9A')).toBe(false);
    expect(hasPrefix('C0FFEE01xyz')).toBe(false);
    expect(isIdOf(id, 'PBXFileReference', 'HelloWorld/HelloWorld.entitlements')).toBe(true);
    expect(isIdOf(id, 'PBXFileReference', 'HelloWorld/Changed.entitlements')).toBe(false);
  });
});

describe('the graph of objects against two other readers (oracles) (SW2-05.4)', () => {
  // `xcode` is a devDependency of the wizard; @bacons/xcode lives in __tests__/oracle (see the package.json there), because
  // only alphas of it exist and the package of the wizard pins every tool to a release.
  const baconsPath = require.resolve('@bacons/xcode/json', { paths: [path.resolve(__dirname, '..', 'oracle')] });
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const bacons = require(baconsPath) as { parse(text: string): { objects: Record<string, Record<string, unknown>> } };

  const FIELDS: Record<string, string[]> = {
    PBXNativeTarget: ['name', 'productType', 'buildConfigurationList', 'buildPhases', 'dependencies', 'productReference'],
    XCConfigurationList: ['buildConfigurations', 'defaultConfigurationName'],
    XCBuildConfiguration: ['name'],
    PBXGroup: ['children', 'path', 'name', 'sourceTree'],
    PBXSourcesBuildPhase: ['files'],
    PBXResourcesBuildPhase: ['files'],
    PBXFrameworksBuildPhase: ['files'],
    PBXFileReference: ['path', 'name', 'sourceTree', 'lastKnownFileType'],
    PBXBuildFile: ['fileRef'],
  };
  type Graph = Record<string, Record<string, string | string[]>>;

  const plain = (value: unknown): string | string[] | undefined => {
    if (value === undefined || value === null) return undefined;
    if (Array.isArray(value)) return value.map((item) => String(typeof item === 'object' && item !== null && 'value' in item ? (item as { value: unknown }).value : item).replace(/^"(.*)"$/s, '$1'));
    return String(value).replace(/^"(.*)"$/s, '$1');
  };

  function graphOf(objects: Iterable<{ id: string; isa: string; field(name: string): unknown }>): Graph {
    const graph: Graph = {};
    for (const object of objects) {
      if (!(object.isa in FIELDS)) continue;
      const record: Record<string, string | string[]> = {};
      for (const name of FIELDS[object.isa]) {
        const value = plain(object.field(name));
        if (value !== undefined) record[name] = value;
      }
      graph[`${object.isa}:${object.id}`] = record;
    }
    return graph;
  }

  const mine = (text: string): Graph =>
    graphOf(
      [...scan(text).byId.values()].map((object) => ({
        id: object.id,
        isa: object.isa,
        field: (name: string) => {
          const value = entryOf(object.dict, name)?.value;
          return value?.kind === 'list' ? stringsOf(value) : stringOf(value);
        },
      })),
    );
  const viaXcode = (name: string, text: string): Graph => {
    const dir = mkdtempSync(path.join(tmpdir(), 'wizard-oracle-'));
    const file = path.join(dir, `${name.replace(/[^A-Za-z0-9]/g, '_')}.pbxproj`);
    writeFileSync(file, text);
    try {
      const objects = xcode.project(file).parseSync().hash.project.objects;
      return graphOf(
        Object.entries(objects).flatMap(([isa, section]) =>
          Object.entries(section)
            .filter(([id, value]) => !id.endsWith('_comment') && typeof value === 'object')
            .map(([id, value]) => ({ id, isa, field: (field: string) => (value as Record<string, unknown>)[field] })),
        ),
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
  const viaBacons = (text: string): Graph =>
    graphOf(Object.entries(bacons.parse(text).objects).map(([id, value]) => ({ id, isa: String(value.isa), field: (field: string) => value[field] })));

  it.each(all.map((file) => [file.name, file.text] as const))('%s: targets, configuration lists, groups and phases are the same as in xcode', (name, text) => {
    const expected = viaXcode(name, text);
    expect(Object.keys(expected).length).toBeGreaterThan(5);
    expect(mine(text)).toEqual(expected);
  });

  it.each(all.map((file) => [file.name, file.text] as const))('%s: and the same as in @bacons/xcode/json', (_name, text) => {
    const expected = viaBacons(text);
    expect(Object.keys(expected).length).toBeGreaterThan(5);
    expect(mine(text)).toEqual(expected);
  });

  it('the oracles are only development tools: not a dependency of the wizard and not in the bundle', () => {
    const pkg = JSON.parse(readFileSync(path.resolve(__dirname, '..', '..', 'package.json'), 'utf8')) as { dependencies?: unknown; devDependencies: Record<string, string> };
    expect(pkg.dependencies).toBeUndefined();
    expect(pkg.devDependencies.xcode).toBe('3.0.1');
    const dist = readFileSync(path.resolve(__dirname, '..', '..', 'dist', 'wizard.js'), 'utf8');
    expect(dist).not.toMatch(/@bacons\/xcode|require\(["']xcode["']\)/);
  });
});
