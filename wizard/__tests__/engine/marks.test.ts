import * as realFs from 'fs';
import { mkdirSync, mkdtempSync, readdirSync, realpathSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { nodeEngineIo, type EngineFs, type EngineIo } from '../../src/engine/io';
import {
  findBlocks,
  markHash,
  MarkError,
  MAX_SCAN_FILES,
  parseCreatedHeader,
  scanMarks,
  stripMarkLines,
} from '../../src/engine/marks';
import { applySplices } from '../../src/engine/splice';
import { commentLine, createdHeader } from '../helpers/v020';

// feature: platform.installer
describe('markHash (SW2-06.1)', () => {
  const body = `  const key = "pk_live_xxxxxxxxxxxx";\n  usePush({ projectId: key });\n`;

  it('is 12 hexadecimals', () => {
    expect(markHash(body)).toMatch(/^[0-9a-f]{12}$/);
  });

  it('is the same for the same body in LF, in CRLF, re-indented and with extra empty lines', () => {
    const reference = markHash(body);
    expect(markHash(body.replace(/\n/g, '\r\n'))).toBe(reference);
    expect(markHash('\t\tconst key = "pk_live_xxxxxxxxxxxx";\n\n\n        usePush({ projectId: key });\n\n')).toBe(reference);
  });

  it('is different when a quote changes or a line goes', () => {
    const reference = markHash(body);
    expect(markHash(body.replace(/"/g, "'"))).not.toBe(reference);
    expect(markHash('  usePush({ projectId: key });\n')).not.toBe(reference);
  });
});

describe('created header (SW2-06.2)', () => {
  const content = 'export const ESPRESSO_PUBLIC_KEY = "pk_live_xxxxxxxxxxxx";\n';

  it('is written in the three styles and read back with sha, dir and intact', () => {
    const sha = markHash(content);
    expect(createdHeader('//', content, true)).toBe(`// @espresso-notify created sha:${sha} dir:new`);
    expect(createdHeader('#', content, false)).toBe(`# @espresso-notify created sha:${sha} dir:existing`);
    expect(createdHeader('<!--', content, true)).toBe(`<!-- @espresso-notify created sha:${sha} dir:new -->`);
    for (const comment of ['//', '#', '<!--'] as const) {
      const file = `${createdHeader(comment, content, comment !== '#')}\n${content}`;
      expect(parseCreatedHeader(file)).toMatchObject({ sha, dir: comment === '#' ? 'existing' : 'new', intact: true });
    }
  });

  it('sits between the DOCTYPE and <plist in an XML file and still covers everything after it', () => {
    const body = '<plist version="1.0">\n<dict>\n  <key>aps-environment</key>\n  <string>development</string>\n</dict>\n</plist>\n';
    const doctype = '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n';
    const file = `${doctype}${createdHeader('<!--', body, false)}\n${body}`;
    expect(parseCreatedHeader(file)).toMatchObject({ dir: 'existing', intact: true });
  });

  it('says intact is false when the content after the header changed, and true when only the line endings did', () => {
    const file = `${createdHeader('//', content, true)}\n${content}`;
    expect(parseCreatedHeader(file.replace('xxxxxxxxxxxx', 'yyyyyyyyyyyy'))?.intact).toBe(false);
    expect(parseCreatedHeader(file.replace(/\n/g, '\r\n'))?.intact).toBe(true);
  });

  it('is null without a header and throws a typed error for a malformed one', () => {
    expect(parseCreatedHeader(content)).toBeNull();
    for (const bad of [
      '// @espresso-notify created sha:12345 dir:new',
      '// @espresso-notify created sha:0123456789ab dir:elsewhere',
      '// @espresso-notify created dir:new sha:0123456789ab',
      '<!-- @espresso-notify created sha:0123456789ab dir:new',
      '// @espresso-notify created sha:0123456789ab dir:new -->',
    ]) {
      expect(() => parseCreatedHeader(`${bad}\n${content}`)).toThrow(MarkError);
      expect(() => parseCreatedHeader(`${bad}\n${content}`)).toThrow(expect.objectContaining({ code: 'MalformedHeader' }));
    }
  });

  it('does not take a header written inside a string for a header', () => {
    expect(parseCreatedHeader(`const s = '// @espresso-notify created sha:0123456789ab dir:new';\n`)).toBeNull();
  });
});

describe('findBlocks, as far as the scan needs it', () => {
  const block = (tag: string, body: string, sha = markHash(body)): string => `${commentLine('//', `@espresso-notify begin ${tag} sha:${sha}`)}\n${body}${commentLine('//', `@espresso-notify end ${tag}`)}\n`;

  it('finds a block, with its range and its hash', () => {
    const text = `import a from "a";\n${block('root-hook', 'usePush();\n')}export {};\n`;
    const { blocks, malformed } = findBlocks(text);
    expect(malformed).toEqual([]);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({ tag: 'root-hook', intact: true, body: 'usePush();\n', line: 2 });
    expect(text.slice(blocks[0].start, blocks[0].end)).toBe(block('root-hook', 'usePush();\n'));
  });

  it('says intact is false for a body the person edited', () => {
    const text = block('root-hook', 'usePush();\n', markHash('usePush({});\n'));
    expect(findBlocks(text).blocks[0].intact).toBe(false);
  });

  it('keeps a tag with a problem out of the blocks', () => {
    const open = commentLine('//', '@espresso-notify begin a sha:0123456789ab');
    expect(findBlocks(`${open}\nx\n`)).toMatchObject({ blocks: [], malformed: [{ kind: 'unclosed', tag: 'a', line: 1 }] });
    expect(findBlocks(`${block('a', 'x\n')}${block('a', 'y\n')}`).blocks).toEqual([]);
    expect(findBlocks(`${block('a', 'x\n')}${block('a', 'y\n')}`).malformed.map((p) => p.kind)).toEqual(['duplicate-tag']);
  });
});

describe('scanMarks (SW2-06.3, .9)', () => {
  let root: string;
  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'wizard-marks-'));
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  const hook = '  usePush();\n';
  const marked = `// @espresso-notify begin root-hook sha:${markHash(hook)}\n${hook}// @espresso-notify end root-hook\n`;
  const put = (rel: string, content: string): string => {
    const file = path.join(root, rel);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, content);
    return file;
  };

  it('finds the marks of a file that was moved to another folder', async () => {
    put('src/deep/new-home/App.tsx', `export default function App() {\n${marked}}\n`);
    put('src/Other.tsx', 'export {};\n');
    const found = await scanMarks(nodeEngineIo(), root);
    expect(found).toHaveLength(1);
    expect(found[0].rel).toBe(path.join('src', 'deep', 'new-home', 'App.tsx'));
    expect(found[0].blocks[0]).toMatchObject({ tag: 'root-hook', intact: true });
  });

  it('finds a created header and a Podfile', async () => {
    const content = 'export const K = "pk_live_xxxxxxxxxxxx";\n';
    put('config/espresso-notify.ts', `${createdHeader('//', content, true)}\n${content}`);
    put('ios/Podfile', `# @espresso-notify begin podfile-frameworks sha:${markHash('use_frameworks! :linkage => :dynamic\n')}\nuse_frameworks! :linkage => :dynamic\n# @espresso-notify end podfile-frameworks\n`);
    const found = await scanMarks(nodeEngineIo(), root);
    expect(found.map((file) => file.rel)).toEqual([path.join('config', 'espresso-notify.ts'), path.join('ios', 'Podfile')]);
    expect(found[0].created).toMatchObject({ dir: 'new', intact: true });
    expect(found[1].blocks[0].tag).toBe('podfile-frameworks');
  });

  it('skips node_modules, .git, Pods, build, .gradle, DerivedData, .expo and dist', async () => {
    for (const folder of ['node_modules/pkg', '.git/hooks', 'ios/Pods/X', 'android/build', 'android/.gradle', 'DerivedData', '.expo', 'dist']) {
      put(`${folder}/Skipped.ts`, marked);
    }
    put('android/app/build.gradle', `// @espresso-notify begin gradle-app sha:${markHash('x\n')}\nx\n// @espresso-notify end gradle-app\n`);
    const found = await scanMarks(nodeEngineIo(), root);
    expect(found.map((file) => file.rel)).toEqual([path.join('android', 'app', 'build.gradle')]);
  });

  it('ignores a file over 1 MiB, an extension outside the list and a link out of the root', async () => {
    put('Big.ts', `${marked}${'// filler\n'.repeat(120_000)}`);
    expect(statSync(path.join(root, 'Big.ts')).size).toBeGreaterThan(1024 * 1024);
    put('notes.md', marked);
    put('data.json', marked);
    const outside = mkdtempSync(path.join(tmpdir(), 'wizard-outside-'));
    try {
      writeFileSync(path.join(outside, 'Outside.ts'), marked);
      symlinkSync(path.join(outside, 'Outside.ts'), path.join(root, 'Link.ts'));
      symlinkSync(outside, path.join(root, 'linked-folder'));
      expect(await scanMarks(nodeEngineIo(), root)).toEqual([]);
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });

  it('does not list a file twice when a link inside the root points to it', async () => {
    put('src/App.tsx', marked);
    symlinkSync(path.join(root, 'src', 'App.tsx'), path.join(root, 'Alias.tsx'));
    const found = await scanMarks(nodeEngineIo(), root);
    expect(found).toHaveLength(1);
  });

  it('returns the files sorted by path and reports a file that is not UTF-8 as not found', async () => {
    put('b/B.ts', marked);
    put('a/A.ts', marked);
    put('c.ts', marked);
    writeFileSync(path.join(root, 'Latin.ts'), Buffer.concat([Buffer.from(marked), Buffer.from([0xff, 0xfe, 0x0a])]));
    const found = await scanMarks(nodeEngineIo(), root);
    expect(found.map((file) => file.rel)).toEqual([path.join('a', 'A.ts'), path.join('b', 'B.ts'), 'c.ts']);
  });

  it('only reads: a spy on the file system sees no write, rename, delete, mkdir or chmod', async () => {
    put('src/App.tsx', marked);
    const calls: string[] = [];
    const spy = new Proxy(realFs, {
      get(target, property) {
        const value = (target as unknown as Record<string, unknown>)[property as string];
        if (typeof value !== 'function') return value;
        return (...args: unknown[]) => {
          calls.push(String(property));
          return (value as (...a: unknown[]) => unknown)(...args);
        };
      },
    }) as unknown as EngineFs;
    const before = readdirSync(root, { recursive: true });
    const found = await scanMarks({ ...nodeEngineIo(), fs: spy }, root);
    expect(found).toHaveLength(1);
    expect(calls.length).toBeGreaterThan(0);
    const writes = calls.filter((name) => /write|rename|unlink|rmdir|rm$|mkdir|chmod|chown|copy|symlink|link$|truncate|append|open$|utimes/i.test(name));
    expect(writes).toEqual([]);
    expect(readdirSync(root, { recursive: true })).toEqual(before);
    expect(readFileSync(path.join(root, 'src', 'App.tsx'), 'utf8')).toBe(marked);
  });

  it('stops with a typed error above 50 000 files', async () => {
    const entry = (name: string) => ({ name, isFile: () => true, isDirectory: () => false, isSymbolicLink: () => false });
    const fake = {
      realpathSync: (p: string) => p,
      readdirSync: () => Array.from({ length: MAX_SCAN_FILES + 1 }, (_, i) => entry(`f${i}.txt`)),
    } as unknown as EngineFs;
    const io: EngineIo = { ...nodeEngineIo(), fs: fake };
    await expect(scanMarks(io, '/app')).rejects.toMatchObject({ name: 'MarkError', code: 'TooManyFiles' });
    const fewer = { ...fake, readdirSync: () => Array.from({ length: MAX_SCAN_FILES }, (_, i) => entry(`f${i}.txt`)) } as unknown as EngineFs;
    await expect(scanMarks({ ...io, fs: fewer }, '/app')).resolves.toEqual([]);
  });

  it('reports a folder it cannot read instead of pretending there is nothing to find', async () => {
    const fake = {
      realpathSync: (p: string) => p,
      readdirSync: () => {
        throw Object.assign(new Error('denied'), { code: 'EACCES' });
      },
    } as unknown as EngineFs;
    await expect(scanMarks({ ...nodeEngineIo(), fs: fake }, '/app')).rejects.toMatchObject({ code: 'Unreadable' });
  });

  it('records a malformed header of a file instead of throwing', async () => {
    put('Bad.ts', '// @espresso-notify created sha:nothex dir:new\nexport {};\n');
    const found = await scanMarks(nodeEngineIo(), root);
    expect(found[0].malformed).toEqual([{ kind: 'bad-header', line: 1 }]);
  });
});

describe('what the package never writes (SW2-06.9)', () => {
  const root = path.join(__dirname, '..', '..');
  const sources: { file: string; text: string }[] = [];
  const walk = (folder: string): void => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.ts')) sources.push({ file: full, text: readFileSync(full, 'utf8') });
    }
  };
  walk(path.join(root, 'src'));
  const bundle = path.join(root, 'dist', 'wizard.js');
  sources.push({ file: bundle, text: readFileSync(bundle, 'utf8') });

  const withoutLegacyBackup = (text: string): string => text.replace(/\.espresso-notify-backup/g, '');

  it.each([
    ['a state folder', /\.espresso-notify(?![-\w])/],
    ['a manifest file', /manifest\.json/i],
    ['a backup copy', /backup/i],
    ['the .gitignore', /\.gitignore/],
  ])('has no mention of %s in the source or the bundle', (_name, pattern) => {
    expect(sources.length).toBeGreaterThan(3);
    const hits = sources.filter((source) => pattern.test(withoutLegacyBackup(source.text))).map((source) => path.relative(root, source.file));
    expect(hits).toEqual([]);
  });

  it('writes only the target of an edit and the temporary file that becomes it', async () => {
    // the one function that creates a file is writeFileAtomic; the writer test lists the folder after each call
    const { writeFileAtomic } = await import('../../src/engine/writer');
    const dir = realpathSync(mkdtempSync(path.join(tmpdir(), 'wizard-only-')));
    try {
      const created: string[] = [];
      const spy = { ...(realFs as unknown as EngineFs), writeFileSync: (file: string, data: Uint8Array, options?: { mode?: number; flag?: string }) => { created.push(file); realFs.writeFileSync(file, data, options); } } as EngineFs;
      await writeFileAtomic({ ...nodeEngineIo(), fs: spy }, path.join(dir, 'a.txt'), Buffer.from('x'), { root: dir });
      expect(created).toHaveLength(1);
      expect(path.dirname(created[0])).toBe(dir);
      expect(path.basename(created[0])).toMatch(/^\.espresso-[0-9a-f]+\.tmp$/);
      expect(readdirSync(dir)).toEqual(['a.txt']);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

// feature: platform.installer
describe('the JSX mark between the children of an element (SWW-03.4)', () => {
  it('is written as a comment in braces, read back as a block, and does not mix with the other styles', () => {
    expect(commentLine('{/*', '@espresso-notify end web-component', '  ')).toBe('  {/* @espresso-notify end web-component */}');
    expect(createdHeader('{/*', 'x', false)).toMatch(/^\{\/\* @espresso-notify created sha:[0-9a-f]{12} dir:existing \*\/\}$/);
    const begin = `{/* @espresso-notify begin web-component sha:${markHash('<A />\n')} */}`;
    const text = `<p>\n  ${begin}\n  <A />\n  {/* @espresso-notify end web-component */}\n</p>\n// @espresso-notify begin other sha:${markHash('x\n')}\nx\n// @espresso-notify end other\n`;
    expect(findBlocks(text).blocks.map((b) => [b.tag, b.intact])).toEqual([['web-component', true], ['other', true]]);
    expect(findBlocks(text, '{/*').blocks.map((b) => b.tag)).toEqual(['web-component']);
    expect(findBlocks(text, '//').blocks.map((b) => b.tag)).toEqual(['other']);
  });

  it('a JSX mark that is not closed is not a mark the wizard trusts', () => {
    const text = `{/* @espresso-notify begin web-component sha:${markHash('<A />\n')}\n<A />\n{/* @espresso-notify end web-component */}\n`;
    expect(findBlocks(text).blocks).toEqual([]);
    expect(findBlocks(text).malformed.length).toBeGreaterThan(0);
  });
});

describe('stripMarkLines (WNM-15, WNM-16)', () => {
  const strip = (text: string): string => applySplices(Buffer.from(text, 'utf8'), stripMarkLines(text).splices).toString('utf8');
  const hook = '  usePushNotifications({ projectId: ESPRESSO_PUBLIC_KEY });';

  it('drops the two marks of an intact block and keeps the body byte for byte', () => {
    const text = `function App() {\n  // @espresso-notify begin root-hook sha:${markHash(hook)}\n${hook}\n  // @espresso-notify end root-hook\n  return null;\n}\n`;
    expect(strip(text)).toBe(`function App() {\n${hook}\n  return null;\n}\n`);
  });

  it('drops the marks of a block the person edited and keeps the edited code', () => {
    const text = `// @espresso-notify begin root-import sha:000000000000\nimport x from 'y'; // edited\n// @espresso-notify end root-import\n`;
    expect(strip(text)).toBe("import x from 'y'; // edited\n");
  });

  it('drops the header of a created file and leaves the template', () => {
    const body = "export const ESPRESSO_PUBLIC_KEY = 'pk_live_x';\n";
    const text = `${createdHeader('//', body, true)}\n${body}`;
    expect(strip(text)).toBe(body);
  });

  it('reads the JSX and the XML comment styles, and the was: block keeps its body', () => {
    const jsx = `<body>\n  {/* @espresso-notify begin web-component sha:${markHash('  <A />')} */}\n  <A />\n  {/* @espresso-notify end web-component */}\n</body>\n`;
    expect(strip(jsx)).toBe('<body>\n  <A />\n</body>\n');
    const was = Buffer.from('\t<dict/>\n').toString('hex');
    const xml = `<plist>\n\t<!-- @espresso-notify begin entitlements-aps sha:${markHash('\t<dict>\n\t</dict>')} was:${was} -->\n\t<dict>\n\t</dict>\n\t<!-- @espresso-notify end entitlements-aps -->\n</plist>\n`;
    expect(strip(xml)).toBe('<plist>\n\t<dict>\n\t</dict>\n</plist>\n');
  });

  it('takes the break before a last mark line that has none, as 0.2.0 added both', () => {
    const body = "apply plugin: 'x'";
    const text = `android {}\n// @espresso-notify begin gradle-app sha:${markHash(body)}\n${body}\n// @espresso-notify end gradle-app`;
    expect(strip(text)).toBe(`android {}\n${body}`);
  });

  it('keeps a line that starts a mark but is not well formed, and reports it', () => {
    const text = 'a\n// @espresso-notify begin root-hook sha:nothex\nb\n';
    const result = stripMarkLines(text);
    expect(result.bad).toEqual([2]);
    expect(result.splices).toEqual([]);
  });

  it('does nothing to a text without marks', () => {
    expect(stripMarkLines('const a = 1;\n')).toEqual({ splices: [], bad: [] });
  });
});
