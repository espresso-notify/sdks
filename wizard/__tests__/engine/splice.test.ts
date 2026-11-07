import { execFileSync } from 'child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import {
  applySplices,
  detectEol,
  diffFromSplices,
  insertionAt,
  neighborEol,
  SpliceError,
  verifySplices,
  type Splice,
} from '../../src/engine/splice';

/** A small seeded generator, so a failing case can be run again. */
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

const ALPHABET = ['a', 'b', ' ', '\t', '\n', '\r\n', '\r', 'é', '日', '😀', '{', '"', '﻿', ''];

function randomText(next: () => number): string {
  let text = '';
  const length = Math.floor(next() * 60);
  for (let i = 0; i < length; i += 1) text += ALPHABET[Math.floor(next() * ALPHABET.length)];
  return text;
}

/** Byte offsets that fall between two characters of `text`. */
function boundaries(text: string): number[] {
  const points = [0];
  let bytes = 0;
  for (const char of text) {
    bytes += Buffer.byteLength(char, 'utf8');
    points.push(bytes);
  }
  return points;
}

function randomSplices(next: () => number, text: string): Splice[] {
  const points = boundaries(text);
  const count = Math.floor(next() * 4);
  const picked = Array.from({ length: count * 2 }, () => points[Math.floor(next() * points.length)]).sort((a, b) => a - b);
  const splices: Splice[] = [];
  for (let i = 0; i < count; i += 1) {
    const replace = next() < 0.3;
    const start = picked[i * 2];
    const end = replace ? picked[i * 2 + 1] : start;
    if (i > 0 && start < splices[i - 1].end) continue;
    splices.push({ start, end, text: randomText(next).slice(0, 12), why: 'random' });
  }
  return splices;
}

// feature: platform.installer
describe('applySplices (SW2-03.3, .16)', () => {
  it('keeps every byte outside the ranges, over 200 random texts, and never throws', () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      const next = random(seed);
      const original = Buffer.from(randomText(next), 'utf8');
      const splices = randomSplices(next, original.toString('utf8'));
      let result: Buffer | undefined;
      expect(() => {
        result = applySplices(original, splices);
        diffFromSplices('f.txt', original, splices);
      }).not.toThrow();
      // the bytes before the first range and after the last one are the ones the file had
      const sorted = [...splices].sort((a, b) => a.start - b.start);
      const firstStart = sorted.length ? sorted[0].start : original.length;
      expect(result!.subarray(0, firstStart).equals(original.subarray(0, firstStart))).toBe(true);
      const lastEnd = sorted.length ? sorted[sorted.length - 1].end : 0;
      const tail = original.subarray(lastEnd);
      expect(result!.subarray(result!.length - tail.length).equals(tail)).toBe(true);
      // and the result is exactly the pieces in order
      const expected = Buffer.concat([
        ...sorted.flatMap((s, i) => [original.subarray(i === 0 ? 0 : sorted[i - 1].end, s.start), Buffer.from(s.text, 'utf8')]),
        tail,
      ]);
      expect(result!.equals(expected)).toBe(true);
    }
  });

  it('refuses ranges that cross, with a typed error', () => {
    const original = Buffer.from('0123456789');
    const crossing: Splice[] = [
      { start: 2, end: 5, text: 'x', why: 'a' },
      { start: 4, end: 6, text: 'y', why: 'b' },
    ];
    expect(() => applySplices(original, crossing)).toThrow(SpliceError);
    try {
      applySplices(original, crossing);
    } catch (error) {
      expect((error as SpliceError).code).toBe('Overlap');
    }
    // an insertion inside a replaced range crosses it too
    expect(() =>
      applySplices(original, [
        { start: 2, end: 6, text: 'x', why: 'a' },
        { start: 4, end: 4, text: 'y', why: 'b' },
      ]),
    ).toThrow(SpliceError);
  });

  it('refuses a range outside the file or reversed', () => {
    const original = Buffer.from('abc');
    for (const bad of [{ start: 0, end: 4 }, { start: -1, end: 0 }, { start: 2, end: 1 }, { start: 1.5, end: 2 }]) {
      expect(() => applySplices(original, [{ ...bad, text: 'x', why: 'bad' }])).toThrow(expect.objectContaining({ code: 'OutOfRange' }));
    }
  });

  it('accepts ranges that only touch and keeps the order of insertions at one point', () => {
    const result = applySplices(Buffer.from('abcdef'), [
      { start: 3, end: 3, text: '1', why: 'a' },
      { start: 3, end: 3, text: '2', why: 'b' },
      { start: 1, end: 3, text: 'X', why: 'c' },
    ]);
    expect(result.toString()).toBe('aX12def');
  });

  it('checks the bytes outside the ranges: a result that changed one is refused', () => {
    const original = Buffer.from('keep this line\ninsert here\nkeep that line\n');
    const splices: Splice[] = [{ start: 15, end: 15, text: 'NEW\n', why: 'x' }];
    const good = applySplices(original, splices);
    expect(() => verifySplices(original, good, splices)).not.toThrow();
    const tampered = Buffer.from(good);
    tampered[2] = 0x5a; // a byte before the insertion
    expect(() => verifySplices(original, tampered, splices)).toThrow(expect.objectContaining({ code: 'Mismatch' }));
    const tamperedTail = Buffer.from(good);
    tamperedTail[tamperedTail.length - 2] = 0x5a;
    expect(() => verifySplices(original, tamperedTail, splices)).toThrow(expect.objectContaining({ code: 'Mismatch' }));
    expect(() => verifySplices(original, good.subarray(0, good.length - 1), splices)).toThrow(expect.objectContaining({ code: 'Mismatch' }));
  });
});

describe('line endings, byte order mark and the end of the file (SW2-03.13)', () => {
  const insert = (text: string, at: number, block: string): string => {
    const original = Buffer.from(text, 'utf8');
    return applySplices(original, [insertionAt(text, at, block, 'test')]).toString('utf8');
  };

  it('writes CRLF into a CRLF file and keeps what was around', () => {
    const text = 'line one\r\nline two\r\n';
    expect(insert(text, 10, 'a\nb')).toBe('line one\r\na\r\nb\r\nline two\r\n');
  });

  it('keeps the byte order mark and puts the block after it when asked for the top', () => {
    const text = '﻿first\nsecond\n';
    const result = insert(text, 0, 'top');
    expect(result).toBe('﻿top\nfirst\nsecond\n');
    expect(Buffer.from(result)[0]).toBe(0xef);
  });

  it('keeps a file without a final line break without one', () => {
    expect(insert('a\r\nb', 4, 'x\ny')).toBe('a\r\nb\r\nx\r\ny');
    expect(insert('a\nb', 3, 'x')).toBe('a\nb\nx');
  });

  it('gives an insertion in a mixed file the line ending of its neighbor', () => {
    const text = 'one\ntwo\r\nthree\nfour\r\n';
    // after "one\n" (LF) and after "two\r\n" (CRLF)
    expect(insert(text, 4, 'A')).toBe('one\nA\ntwo\r\nthree\nfour\r\n');
    expect(insert(text, 9, 'B')).toBe('one\ntwo\r\nB\r\nthree\nfour\r\n');
    expect(neighborEol(text, 4)).toBe('\n');
    expect(neighborEol(text, 9)).toBe('\r\n');
    // inside the first line, the line it is in decides
    expect(neighborEol(text, 1)).toBe('\n');
  });

  it('falls back to the dominant ending and refuses a point inside a line', () => {
    expect(detectEol('a\r\nb\r\nc\n')).toBe('\r\n');
    expect(detectEol('no break')).toBe('\n');
    expect(neighborEol('', 0)).toBe('\n');
    expect(() => insertionAt('abc\ndef\n', 2, 'x', 'mid')).toThrow(expect.objectContaining({ code: 'MidLine' }));
    expect(() => insertionAt('abc', 9, 'x', 'far')).toThrow(expect.objectContaining({ code: 'OutOfRange' }));
    // a bare CR at the end would become a CRLF with the break added after it, and the bytes before could not come back
    expect(() => insertionAt('abc\r', 4, 'x', 'cr')).toThrow(expect.objectContaining({ code: 'LoneCr' }));
  });

  it('is not thrown off by multi-byte characters before the point', () => {
    const text = 'é日😀\nrest\n';
    const at = text.indexOf('\n') + 1;
    expect(insert(text, at, 'x')).toBe('é日😀\nx\nrest\n');
  });
});

describe('diffFromSplices (SW2-03.1, .3)', () => {
  const twelve = Array.from({ length: 12 }, (_, i) => `line ${i + 1}`).join('\n') + '\n';

  it('has only + lines for an insertion of whole lines, with a/ b/ headers and 3 lines of context', () => {
    const original = Buffer.from(twelve);
    const splice = insertionAt(twelve, twelve.indexOf('line 6'), '// added\nconst x = 1;', 'add');
    expect(diffFromSplices('src/App.tsx', original, [splice])).toBe(
      [
        '--- a/src/App.tsx',
        '+++ b/src/App.tsx',
        '@@ -3,6 +3,8 @@',
        ' line 3',
        ' line 4',
        ' line 5',
        '+// added',
        '+const x = 1;',
        ' line 6',
        ' line 7',
        ' line 8',
        '',
      ].join('\n'),
    );
  });

  it('never has a - line for insertions of whole lines, in any of 200 random files', () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      const next = random(seed);
      const lines = Array.from({ length: 1 + Math.floor(next() * 20) }, (_, i) => `l${i}`);
      const text = lines.join('\n') + '\n';
      const at = text.split('\n').slice(0, Math.floor(next() * (lines.length + 1))).join('\n').length;
      const point = at === 0 ? 0 : at + 1;
      const diff = diffFromSplices('f', Buffer.from(text), [insertionAt(text, point, 'added', 'x')]);
      const body = diff.split('\n').filter((line) => !line.startsWith('--- a/') && !line.startsWith('+++ b/') && !line.startsWith('@@'));
      expect(body.some((line) => line.startsWith('-'))).toBe(false);
      expect(body.filter((line) => line.startsWith('+'))).toEqual(['+added']);
    }
  });

  it('is empty when nothing changes', () => {
    expect(diffFromSplices('f', Buffer.from('a\n'), [])).toBe('');
  });

  it('marks a file that has no final line break, like git', () => {
    const text = 'a\nb';
    const diff = diffFromSplices('f', Buffer.from(text), [insertionAt(text, 3, 'c', 'x')]);
    expect(diff).toBe(['--- a/f', '+++ b/f', '@@ -1,2 +1,3 @@', ' a', '-b', '\\ No newline at end of file', '+b', '+c', '\\ No newline at end of file', ''].join('\n'));
  });

  it('shows a replaced line as a - and a + line', () => {
    const text = 'const key = "pk_old";\nexport default key;\n';
    const start = text.indexOf('pk_old');
    const diff = diffFromSplices('c.ts', Buffer.from(text), [{ start, end: start + 6, text: 'pk_new', why: 'key' }]);
    expect(diff).toBe(['--- a/c.ts', '+++ b/c.ts', '@@ -1,2 +1,2 @@', '-const key = "pk_old";', '+const key = "pk_new";', ' export default key;', ''].join('\n'));
  });

  describe('against git', () => {
    const scratch = mkdtempSync(path.join(tmpdir(), 'wizard-diff-'));
    afterAll(() => rmSync(scratch, { recursive: true, force: true }));

    const gitHunks = (before: Buffer, after: Buffer): string => {
      const a = path.join(scratch, 'a.txt');
      const b = path.join(scratch, 'b.txt');
      writeFileSync(a, before);
      writeFileSync(b, after);
      let output = '';
      try {
        output = execFileSync('git', ['diff', '--no-index', '--no-color', '-U3', '--', a, b], { encoding: 'utf8' });
      } catch (error) {
        output = (error as { stdout: string }).stdout;
      }
      // git adds the nearest line that looks like a function after the second @@; the wizard has no such notion
      return output.slice(output.indexOf('@@')).replace(/^(@@ [^@]+ @@).*$/gm, '$1');
    };
    const ourHunks = (diff: string): string => diff.slice(diff.indexOf('@@'));

    it('writes the same hunks git writes, for insertions near the top, the middle, the end and two apart', () => {
      const text = Array.from({ length: 40 }, (_, i) => `row ${i + 1}`).join('\n') + '\n';
      const cases: Splice[][] = [
        [insertionAt(text, 0, 'top', 'x')],
        [insertionAt(text, text.indexOf('row 20\n'), 'mid1\nmid2', 'x')],
        [insertionAt(text, text.length, 'bottom', 'x')],
        [insertionAt(text, text.indexOf('row 5\n'), 'first', 'x'), insertionAt(text, text.indexOf('row 30\n'), 'second', 'x')],
        [insertionAt(text, text.indexOf('row 5\n'), 'first', 'x'), insertionAt(text, text.indexOf('row 9\n'), 'second', 'x')],
        [insertionAt(text, text.indexOf('row 5\n'), 'first', 'x'), insertionAt(text, text.indexOf('row 11\n'), 'second', 'x')],
      ];
      for (const splices of cases) {
        const original = Buffer.from(text);
        expect(ourHunks(diffFromSplices('a.txt', original, splices))).toBe(gitHunks(original, applySplices(original, splices)));
      }
    });

    it('writes the same hunks git writes for a replaced word and for the end of a file without a break', () => {
      const text = 'alpha\nbeta pk_old gamma\ndelta';
      const original = Buffer.from(text);
      const replace: Splice[] = [{ start: text.indexOf('pk_old'), end: text.indexOf('pk_old') + 6, text: 'pk_new', why: 'k' }];
      expect(ourHunks(diffFromSplices('a.txt', original, replace))).toBe(gitHunks(original, applySplices(original, replace)));
      const append: Splice[] = [insertionAt(text, text.length, 'omega', 'x')];
      expect(ourHunks(diffFromSplices('a.txt', original, append))).toBe(gitHunks(original, applySplices(original, append)));
    });
  });
});
