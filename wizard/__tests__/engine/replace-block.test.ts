import { findBlocks } from '../../src/engine/marks';
import { removeBlocks } from '../../src/engine/markers';
// The writer of 0.2.0 lives in the test helpers only: these tests check that its `was:` blocks are found and given back.
import { replaceWithBlock, type BlockSpec } from '../helpers/v020';
import { applySplices } from '../../src/engine/splice';
import { VARIANT_NAMES, variantOf } from '../helpers/variants';

const BEFORE = '<plist version="1.0">\n  <dict/>\n</plist>\n';
const BODY = ['  <dict>', '    <key>a</key>', '    <string>b</string>', '  </dict>'].join('\n');
const spec = (extra: Partial<BlockSpec> = {}): BlockSpec => ({ file: 'x.entitlements', tag: 'entitlements-aps', comment: '<!--', anchor: 0, body: BODY, indent: '  ', ...extra });

/** The range of the whole line of `<dict/>` in `text`. */
function lineOf(text: string): { start: number; end: number } {
  const at = text.indexOf('<dict/>');
  const start = text.lastIndexOf('\n', at - 1) + 1;
  const newline = text.indexOf('\n', at);
  return { start, end: newline < 0 ? text.length : newline + 1 };
}

function replace(text: string): string {
  const result = replaceWithBlock(text, spec(), lineOf(text));
  if (result.kind !== 'edit') throw new Error(`not an edit: ${result.kind}`);
  return applySplices(Buffer.from(text), result.splices).toString('utf8');
}

describe('a block that takes the place of lines keeps them in its begin mark (SW2-06.1, .3)', () => {
  it('the block holds the new lines and the mark names what it replaced, in hexadecimal', () => {
    const after = replace(BEFORE);
    const { blocks, malformed } = findBlocks(after, '<!--');
    expect(malformed).toEqual([]);
    expect(blocks).toHaveLength(1);
    expect(blocks[0].tag).toBe('entitlements-aps');
    expect(blocks[0].was).toBe('  <dict/>\n');
    expect(blocks[0].intact).toBe(true);
    expect(after).toContain(`was:${Buffer.from('  <dict/>\n').toString('hex')} -->`);
    expect(after).not.toContain('<dict/>');
    expect(after.split('\n').filter((l) => l.includes('<dict>'))).toHaveLength(1);
  });

  it.each(['plain', ...VARIANT_NAMES] as const)('variant %s: removeBlocks gives back the bytes, including the line it replaced', (name) => {
    const text = variantOf(BEFORE, name);
    const result = replaceWithBlock(text, spec(), lineOf(text));
    if (result.kind !== 'edit') throw new Error('expected an edit');
    const after = applySplices(Buffer.from(text), result.splices).toString('utf8');
    const { blocks } = findBlocks(after, '<!--');
    expect(blocks).toHaveLength(1);
    expect(applySplices(Buffer.from(after), removeBlocks(after, blocks).splices).equals(Buffer.from(text))).toBe(true);
    if (name === 'crlf') expect(after.replace(/\r\n/g, '')).not.toContain('\n');
  });

  it('a replaced line at the end of a file without a line break is given back without one', () => {
    const text = '<plist>\n  <dict/>';
    const after = replace(text);
    expect(after.endsWith('<!-- @espresso-notify end entitlements-aps -->')).toBe(true);
    const { blocks } = findBlocks(after, '<!--');
    expect(applySplices(Buffer.from(after), removeBlocks(after, blocks).splices).toString('utf8')).toBe(text);
  });

  it('a second call with the same body is "already"', () => {
    const after = replace(BEFORE);
    expect(replaceWithBlock(after, spec(), lineOf(BEFORE))).toMatchObject({ kind: 'already' });
  });

  it('a block the person edited is a step for the person and is not removed', () => {
    const after = replace(BEFORE).replace('<string>b</string>', '<string>c</string>');
    expect(replaceWithBlock(after, spec(), lineOf(BEFORE)).kind).toBe('manual');
    const { blocks } = findBlocks(after, '<!--');
    expect(blocks[0].intact).toBe(false);
    const removed = removeBlocks(after, blocks);
    expect(removed.splices).toEqual([]);
    expect(removed.edited).toHaveLength(1);
  });

  it('marks of the tag that are not well formed are a step for the person', () => {
    const broken = BEFORE.replace('<dict/>', '<!-- @espresso-notify begin entitlements-aps sha:000000000000 -->\n<dict/>');
    expect(replaceWithBlock(broken, spec(), lineOf(broken)).kind).toBe('manual');
  });

  it('a begin mark with a was that is not hexadecimal is a bad mark', () => {
    const bad = '<!-- @espresso-notify begin entitlements-aps sha:000000000000 was:zz -->\nx\n<!-- @espresso-notify end entitlements-aps -->\n';
    const found = findBlocks(bad, '<!--');
    expect(found.blocks).toEqual([]);
    expect(found.malformed.map((p) => p.kind)).toContain('bad-mark');
  });
});
