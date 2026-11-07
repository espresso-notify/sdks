// feature: platform.installer
// SWF-05.1, .2: the import in src/entry-client of a SolidStart app; without it, a step by hand.
import { planEntry } from '../../src/web/entry';
import { applyPlan, ROOT, setupApp, undoBlocks } from '../helpers/entry-plan';

const planOf = (extra: Parameters<typeof setupApp>[1] = {}) => {
  const app = setupApp('solidstart', extra);
  return { ...app, entry: planEntry(app.io, ROOT, app.web, app.client.moduleFile, app.language) };
};

describe('SWF-05.1: the block goes after the last import of entry-client', () => {
  it('golden on the solidstart fixture', () => {
    const { entry, files, web } = planOf();
    expect(web.framework).toBe('solidstart');
    expect(entry).toMatchObject({ file: `${ROOT}/src/entry-client.tsx`, rel: 'src/entry-client.tsx', create: false });
    const original = files[`${ROOT}/src/entry-client.tsx`];
    const next = applyPlan(original, entry);
    const lines = next.split('\n');
    expect(lines[0]).toBe('// @refresh reload');
    const at = lines.findIndex((l) => l.startsWith('import { mount, StartClient }'));
    expect(lines[at + 1]).toMatch(/^\/\/ @espresso-notify begin web-import sha:[0-9a-f]{12}$/);
    expect(lines[at + 2]).toMatch(/^import "\.\/(?:lib\/)?espresso-notify";$/);
    expect(lines[at + 3]).toBe('// @espresso-notify end web-import');
    expect(next.slice(next.indexOf('mount(()'))).toBe(original.slice(original.indexOf('mount(()')));
    expect(undoBlocks(next)).toBe(original);
  });

  it('entry-client.jsx is the entry of a JavaScript app', () => {
    const jsx = 'import { mount, StartClient } from "@solidjs/start/client";\nmount(() => <StartClient />, document.getElementById("app"));\n';
    const { entry } = planOf({ 'src/entry-client.tsx': null, 'src/entry-client.jsx': jsx });
    expect(entry).toMatchObject({ rel: 'src/entry-client.jsx', create: false });
    expect(entry.result.kind).toBe('edit');
  });

  it('applying again says already', () => {
    const first = planOf();
    const next = applyPlan(first.files[`${ROOT}/src/entry-client.tsx`], first.entry);
    expect(planOf({ 'src/entry-client.tsx': next }).entry.result.kind).toBe('already');
  });
});

describe('SWF-05.2: no entry-client', () => {
  it('is a step by hand with the line, and no file is created', () => {
    const { entry, fs } = planOf({ 'src/entry-client.tsx': null });
    expect(entry.file).toBeNull();
    expect(entry.create).toBe(false);
    expect(entry.result.kind).toBe('manual');
    expect(entry.result).toMatchObject({ why: expect.stringContaining('entry-client'), snippet: expect.stringMatching(/^import '.*espresso-notify';$/) });
    expect(fs.writes).toEqual([]);
    expect([...fs.files.keys()].filter((f) => f.includes('entry-client'))).toEqual([]);
  });

  it('entry-client.tsx and entry-client.jsx together are a step by hand', () => {
    const { entry } = planOf({ 'src/entry-client.jsx': 'mount();\n' });
    expect(entry.result.kind).toBe('manual');
    expect(entry.result).toMatchObject({ why: expect.stringContaining('more than one file') });
  });
});
