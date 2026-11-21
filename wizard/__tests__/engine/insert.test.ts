import { insertSnippet, MARK_TEXT, replaceRange, type SnippetSpec } from '../../src/engine/insert';
import { applySplices, type EditResult } from '../../src/engine/splice';

const apply = (text: string, result: EditResult): string => {
  if (result.kind !== 'edit') throw new Error(`not an edit: ${result.kind}`);
  return applySplices(Buffer.from(text, 'utf8'), result.splices).toString('utf8');
};
const spec = (over: Partial<SnippetSpec> = {}): SnippetSpec => ({ file: 'App.tsx', anchor: 0, body: '  usePush({ projectId });', ...over });
const noMark = (text: string): void => expect(MARK_TEXT.test(text)).toBe(false);

// feature: platform.installer
describe('insertSnippet (WNM-01, WNM-02, WNM-05)', () => {
  const file = 'import a from "a";\nexport default function App() {\n  return null;\n}\n';
  const anchor = file.indexOf('  return null;');

  it('puts only the lines of the snippet at the start of a line', () => {
    const out = apply(file, insertSnippet(file, spec({ anchor })));
    expect(out).toBe('import a from "a";\nexport default function App() {\n  usePush({ projectId });\n  return null;\n}\n');
    noMark(out);
  });

  it('adds a line at the end of a text without a final line break, keeping it without one', () => {
    const text = 'a\nb';
    const out = apply(text, insertSnippet(text, spec({ anchor: text.length, body: 'c' })));
    expect(out).toBe('a\nb\nc');
  });

  it('writes the line ending of a CRLF file', () => {
    const text = 'a\r\nb\r\n';
    const out = apply(text, insertSnippet(text, spec({ anchor: 3, body: 'x\ny' })));
    expect(out).toBe('a\r\nx\r\ny\r\nb\r\n');
    noMark(out);
  });

  it('inserts inline at an exact point, without a line break', () => {
    const text = 'plugins: ["a"],\n';
    const at = text.indexOf(']');
    const out = apply(text, insertSnippet(text, spec({ anchor: at, body: ', "b"', inline: true })));
    expect(out).toBe('plugins: ["a", "b"],\n');
  });

  it('answers already when present() finds the item, and writes nothing', () => {
    const text = 'usePush({ projectId });\n';
    expect(insertSnippet(text, spec({ present: (t) => t.includes('usePush(') })).kind).toBe('already');
  });

  it('is a step by hand, with the snippet, when the place is missing or inside a line', () => {
    const missing = insertSnippet(file, spec({ anchor: null }));
    expect(missing).toMatchObject({ kind: 'manual', snippet: '  usePush({ projectId });', file: 'App.tsx' });
    expect(insertSnippet(file, spec({ anchor: 3 })).kind).toBe('manual');
  });

  it('refuses a body that is empty or holds a mark', () => {
    expect(insertSnippet(file, spec({ body: '   ' })).kind).toBe('manual');
    expect(insertSnippet(file, spec({ body: '// @espresso-notify begin x sha:000000000000' })).kind).toBe('manual');
  });
});

describe('replaceRange (WNM-02)', () => {
  it('puts the lines in the place of whole lines, with no comment', () => {
    const text = '<plist>\n<dict/>\n</plist>\n';
    const start = text.indexOf('<dict/>');
    const out = apply(text, replaceRange(text, spec({ body: '<dict>\n\t<key>k</key>\n</dict>' }), { start, end: start + '<dict/>\n'.length }));
    expect(out).toBe('<plist>\n<dict>\n\t<key>k</key>\n</dict>\n</plist>\n');
    noMark(out);
  });

  it('answers already when present() finds the item', () => {
    expect(replaceRange('x\n', spec({ present: () => true }), { start: 0, end: 2 }).kind).toBe('already');
  });
});
