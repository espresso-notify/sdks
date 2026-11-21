import { markHash, type Comment } from '../../src/engine/marks';
import { findBlocks, removeBlocks } from '../../src/engine/markers';
// The writer of 0.2.0 lives in the test helpers only: these tests check that the blocks it built are found and removed.
import { commentLine, mergeBlock, type BlockSpec } from '../helpers/v020';
import { applySplices, type EditResult } from '../../src/engine/splice';

function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const spec = (over: Partial<BlockSpec> = {}): BlockSpec => ({ file: 'App.tsx', tag: 'root-hook', comment: '//', anchor: 0, body: '  usePush({ projectId });', ...over });
const apply = (text: string, result: EditResult): string => {
  if (result.kind !== 'edit') throw new Error(`not an edit: ${result.kind}`);
  return applySplices(Buffer.from(text, 'utf8'), result.splices).toString('utf8');
};
const block = (tag: string, body: string, sha = markHash(body), comment: Comment = '//'): string =>
  `${commentLine(comment, `@espresso-notify begin ${tag} sha:${sha}`)}\n${body}${commentLine(comment, `@espresso-notify end ${tag}`)}\n`;

// feature: platform.installer
describe('mergeBlock (SW2-06.1, SW2-05.7, .8)', () => {
  const file = 'import a from "a";\nexport default function App() {\n  return null;\n}\n';
  const anchor = file.indexOf('  return null;');

  it('writes the block with its marks and the hash of the body', () => {
    const result = apply(file, mergeBlock(file, spec({ anchor, indent: '  ' })));
    const sha = markHash('  usePush({ projectId });');
    expect(result).toBe(
      `import a from "a";\nexport default function App() {\n  // @espresso-notify begin root-hook sha:${sha}\n  usePush({ projectId });\n  // @espresso-notify end root-hook\n  return null;\n}\n`,
    );
  });

  it('answers already on the second call, whatever the anchor', () => {
    const once = apply(file, mergeBlock(file, spec({ anchor })));
    expect(mergeBlock(once, spec({ anchor })).kind).toBe('already');
    expect(mergeBlock(once, spec({ anchor: null })).kind).toBe('already');
  });

  it('replaces an intact block of an old text', () => {
    const once = apply(file, mergeBlock(file, spec({ anchor, body: '  usePush({ old: 1 });' })));
    const next = mergeBlock(once, spec({ anchor, body: '  usePush({ projectId });' }));
    expect(next.kind).toBe('edit');
    const updated = apply(once, next);
    expect(updated).toContain('usePush({ projectId });');
    expect(updated).not.toContain('old: 1');
    const found = findBlocks(updated);
    expect(found.blocks).toHaveLength(1);
    expect(found.blocks[0]).toMatchObject({ tag: 'root-hook', intact: true, sha: markHash('  usePush({ projectId });') });
    expect(updated.replace(/\/\/ @espresso-notify begin.*\n[\s\S]*?\/\/ @espresso-notify end root-hook\n/, '')).toBe(file.slice(0, anchor) + file.slice(anchor));
  });

  it('returns manual and does not touch a block whose body the person edited', () => {
    const once = apply(file, mergeBlock(file, spec({ anchor })));
    const edited = once.replace('projectId', 'myOwnId');
    const result = mergeBlock(edited, spec({ anchor, body: '  usePush({ other });' }));
    expect(result).toMatchObject({ kind: 'manual', file: 'App.tsx' });
    if (result.kind === 'manual') expect(result.snippet).toContain('usePush({ other });');
  });

  it('returns manual with the snippet when the anchor is missing, never a silent success', () => {
    const result = mergeBlock(file, spec({ anchor: null, body: '  usePush({ projectId });' }));
    expect(result.kind).toBe('manual');
    if (result.kind === 'manual') {
      expect(result.why).toContain('was not found');
      expect(result.snippet).toBe(`// @espresso-notify begin root-hook sha:${markHash('  usePush({ projectId });')}\n  usePush({ projectId });\n// @espresso-notify end root-hook`);
    }
    // an anchor inside a line is as good as missing
    expect(mergeBlock(file, spec({ anchor: 5 })).kind).toBe('manual');
  });

  it('refuses a tag that is not a lowercase word list, in an XML comment too, and a body that holds a mark', () => {
    expect(mergeBlock('<dict>\n</dict>\n', spec({ comment: '<!--', tag: 'a--b', anchor: 0 })).kind).toBe('manual');
    expect(mergeBlock('<dict>\n</dict>\n', spec({ comment: '<!--', tag: 'Bad_Tag', anchor: 0 })).kind).toBe('manual');
    expect(mergeBlock(file, spec({ body: '// @espresso-notify end x' })).kind).toBe('manual');
    expect(mergeBlock(file, spec({ body: '  \n' })).kind).toBe('manual');
  });

  it('returns manual for a tag whose marks are malformed and leaves the other tags alone', () => {
    const broken = `${commentLine('//', '@espresso-notify begin root-hook sha:0123456789ab')}\nx\n`;
    expect(mergeBlock(broken, spec({ anchor: 0 })).kind).toBe('manual');
    expect(mergeBlock(broken, spec({ anchor: 0, tag: 'bg-handler' })).kind).toBe('edit');
  });
});

describe('findBlocks and removeBlocks (SW2-06.4)', () => {
  it('finds as malformed a begin without an end, a tag written twice and marks inside each other', () => {
    const open = commentLine('//', '@espresso-notify begin a sha:0123456789ab');
    expect(findBlocks(`${open}\nx\n`).malformed).toEqual([{ kind: 'unclosed', tag: 'a', line: 1 }]);

    const twice = block('a', 'x\n') + block('a', 'y\n');
    expect(findBlocks(twice)).toMatchObject({ blocks: [], malformed: [{ kind: 'duplicate-tag', tag: 'a' }] });

    const inner = commentLine('//', `@espresso-notify begin b sha:${markHash('z\n')}`);
    const nested = `${open}\n${inner}\nz\n${commentLine('//', '@espresso-notify end b')}\n${commentLine('//', '@espresso-notify end a')}\n`;
    const found = findBlocks(nested);
    expect(found.blocks).toEqual([]);
    expect(found.malformed.map((p) => p.kind)).toContain('nested');

    expect(findBlocks(`${commentLine('//', '@espresso-notify end a')}\n`).malformed).toEqual([{ kind: 'orphan-end', tag: 'a', line: 1 }]);
  });

  it('removes a well-formed block whose hash matches and returns the edited ones apart', () => {
    const good = block('a', 'x\n');
    const edited = block('b', 'y\n', markHash('something else\n'));
    const text = `top\n${good}middle\n${edited}bottom\n`;
    const { blocks } = findBlocks(text);
    const { splices, edited: left } = removeBlocks(text, blocks);
    expect(left.map((b) => b.tag)).toEqual(['b']);
    expect(splices).toHaveLength(1);
    expect(applySplices(Buffer.from(text), splices).toString()).toBe(`top\nmiddle\n${edited}bottom\n`);
  });

  it('does not take a block of the other comment style when asked for one', () => {
    const text = block('a', 'x\n') + block('b', '<k/>\n', undefined, '<!--');
    expect(findBlocks(text, '//').blocks.map((b) => b.tag)).toEqual(['a']);
    expect(findBlocks(text, '<!--').blocks.map((b) => b.tag)).toEqual(['b']);
  });
});

interface Variant {
  eol: '\n' | '\r\n';
  indent: string;
  bom: boolean;
  finalBreak: boolean;
}

/** A file of `count` lines the way a variant writes it. */
function makeFile(count: number, v: Variant, comment: Comment): string {
  const lines = Array.from({ length: count }, (_, i) => (comment === '<!--' ? `${v.indent}<key>k${i}</key>` : comment === '#' ? `${v.indent}pod 'p${i}'` : `${v.indent}const v${i} = ${i};`));
  return (v.bom ? '﻿' : '') + lines.join(v.eol) + (v.finalBreak && count > 0 ? v.eol : '');
}

/** The char offsets where a block can go: the start of every line and the end of the text. */
function anchors(text: string): number[] {
  const points = [text.startsWith('﻿') ? 1 : 0];
  for (let i = 0; i < text.length; i += 1) if (text[i] === '\n') points.push(i + 1);
  if (points[points.length - 1] !== text.length) points.push(text.length);
  return points;
}

describe('insert then remove (SW2-06.1, SW2-03.3, .16)', () => {
  const variants: Variant[] = [];
  for (const eol of ['\n', '\r\n'] as const)
    for (const indent of ['  ', '\t', ''])
      for (const bom of [false, true])
        for (const finalBreak of [true, false]) variants.push({ eol, indent, bom, finalBreak });

  const bodyFor = (comment: Comment): string => (comment === '<!--' ? '\t<key>x</key>\n\t<string>y</string>' : comment === '#' ? "  pod 'espresso'" : '  usePush({ projectId });\n  other();');

  it.each(['//', '#', '<!--'] as Comment[])('gives back the bytes of before, in the %s style, for CRLF, tabs, BOM and no final break, at every line', (comment) => {
    for (const v of variants) {
      for (const count of [0, 1, 3]) {
        const text = makeFile(count, v, comment);
        for (const anchor of anchors(text)) {
          const s = spec({ comment, tag: 'some-tag', anchor, body: bodyFor(comment), indent: v.indent });
          const result = mergeBlock(text, s);
          expect(result.kind).toBe('edit');
          const inserted = apply(text, result);
          const { blocks, malformed } = findBlocks(inserted);
          expect(malformed).toEqual([]);
          expect(blocks).toHaveLength(1);
          const { splices } = removeBlocks(inserted, blocks);
          expect(applySplices(Buffer.from(inserted), splices).equals(Buffer.from(text))).toBe(true);
          // applied twice is applied once
          expect(mergeBlock(inserted, s).kind).toBe('already');
        }
      }
    }
  });

  it('puts no inserted byte outside the mark lines and the lines of the body, over 200 random files', () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      const next = random(seed);
      const comment = (['//', '#', '<!--'] as Comment[])[Math.floor(next() * 3)];
      const mixed = Array.from({ length: Math.floor(next() * 8) }, (_, i) => `line ${i}${next() < 0.5 ? '\r\n' : '\n'}`).join('');
      const text = (next() < 0.2 ? '﻿' : '') + mixed.slice(0, next() < 0.3 ? Math.max(0, mixed.length - 1) : mixed.length);
      const points = anchors(text);
      const anchor = points[Math.floor(next() * points.length)];
      const body = bodyFor(comment);
      const result = mergeBlock(text, spec({ comment, anchor, body, tag: 't' }));
      if (text.endsWith('\r') && anchor === text.length) {
        expect(result.kind).toBe('manual');
        continue;
      }
      if (result.kind !== 'edit') throw new Error(`seed ${seed}: ${result.kind}`);
      const lines = result.splices[0].text.replace(/^\r?\n/, '').split(/\r?\n/);
      if (lines[lines.length - 1] === '') lines.pop();
      const expectedLines = [commentLine(comment, `@espresso-notify begin t sha:${markHash(body)}`), ...body.split('\n'), commentLine(comment, '@espresso-notify end t')];
      expect(lines).toEqual(expectedLines);
      // and the mark lines are the first and the last of the inserted text
      expect(result.splices[0].start).toBe(result.splices[0].end);
      const reverted = apply(apply(text, result), { kind: 'edit', splices: removeBlocks(apply(text, result), findBlocks(apply(text, result)).blocks).splices });
      expect(reverted).toBe(text);
    }
  });

  it('uses the line ending of the neighbor in a file with mixed endings', () => {
    const text = 'a\nb\r\nc\n';
    const atB = text.indexOf('b');
    const atC = text.indexOf('c');
    // the line above decides: "a" ends with LF, "b" ends with CRLF
    expect(apply(text, mergeBlock(text, spec({ anchor: atB, body: 'X' })))).toMatch(/^a\n\/\/ @espresso-notify begin root-hook sha:[0-9a-f]{12}\nX\n\/\/ @espresso-notify end root-hook\nb\r\nc\n$/);
    expect(apply(text, mergeBlock(text, spec({ anchor: atC, body: 'X' })))).toMatch(/b\r\n\/\/ @espresso-notify begin root-hook sha:[0-9a-f]{12}\r\nX\r\n\/\/ @espresso-notify end root-hook\r\nc\n$/);
  });
});
