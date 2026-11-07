// feature: platform.installer
// SWF-02, SWF-03.3: the import in the entry of a Vite app of every interface library and of Vue CLI.
import { planEntry, editsEntry } from '../../src/web/entry';
import { applyPlan, ROOT, setupApp, undoBlocks } from '../helpers/entry-plan';

const planOf = (template: Parameters<typeof setupApp>[0], extra: Parameters<typeof setupApp>[1] = {}) => {
  const app = setupApp(template, extra);
  return { ...app, entry: planEntry(app.io, ROOT, app.web, app.client.moduleFile, app.language) };
};

const CASES: { template: Parameters<typeof setupApp>[0]; file: string; after: string }[] = [
  { template: 'vite-react-ts', file: 'src/main.tsx', after: "import App from './App.tsx'" },
  { template: 'vite-preact-ts', file: 'src/main.tsx', after: "import { App } from './app.tsx'" },
  { template: 'vite-vue-ts', file: 'src/main.ts', after: "import App from './App.vue'" },
  { template: 'vite-svelte-ts', file: 'src/main.ts', after: "import App from './App.svelte'" },
  { template: 'vite-solid-ts', file: 'src/index.tsx', after: "import App from './App.tsx'" },
  { template: 'vue-cli', file: 'src/main.js', after: "import App from './App.vue'" },
];

describe('SWF-02.1, SWF-03.3: the block goes after the last import and no component is touched', () => {
  it.each(CASES)('$template: $file', ({ template, file, after }) => {
    const { entry, files, fs } = planOf(template);
    expect(entry).toMatchObject({ file: `${ROOT}/${file}`, rel: file, create: false });
    expect(entry.result.kind).toBe('edit');
    const original = files[`${ROOT}/${file}`];
    const next = applyPlan(original, entry);
    const lines = next.split('\n');
    const at = lines.findIndex((l) => l.startsWith(after));
    expect(lines[at + 1]).toMatch(/^\/\/ @espresso-notify begin web-import sha:[0-9a-f]{12}$/);
    expect(lines[at + 2]).toMatch(/^import '\.\/(?:lib\/)?espresso-notify'$/);
    expect(lines[at + 3]).toBe('// @espresso-notify end web-import');
    // the rest of the file is as the person wrote it, and the plan names one file and writes none
    expect(undoBlocks(next)).toBe(original);
    expect(next.replace(/\/\/ @espresso-notify begin[\s\S]*?end web-import\n/, '')).toBe(original);
    expect(fs.writes).toEqual([]);
    expect(entry.file).not.toMatch(/\.(vue|svelte)$/);
  });

  it.each(CASES)('$template: applying again says already', ({ template, file }) => {
    const first = planOf(template);
    const next = applyPlan(first.files[`${ROOT}/${file}`], first.entry);
    expect(planOf(template, { [file]: next }).entry.result.kind).toBe('already');
  });

  it('Vue CLI: editsEntry is true and the entry is src/main.js', () => {
    const { web } = planOf('vue-cli');
    expect(editsEntry(web)).toBe(true);
    expect(web.entry).toBe('src/main.js');
  });

  it('Vue CLI: the entry named by a literal pages setting wins over src/main.js', () => {
    const config = "module.exports = { pages: { index: 'src/entry.js' } }\n";
    const { entry } = planOf('vue-cli', { 'vue.config.js': config, 'src/entry.js': "import Vue from 'vue'\nnew Vue()\n" });
    expect(entry.rel).toBe('src/entry.js');
    expect(entry.result.kind).toBe('edit');
  });

  it('Vue CLI: a page given as an object with an entry is read too', () => {
    const config = "module.exports = { pages: { index: { entry: 'src/entry.js', title: 'x' } } }\n";
    const { entry } = planOf('vue-cli', { 'vue.config.js': config, 'src/entry.js': "import a from 'a'\n" });
    expect(entry.rel).toBe('src/entry.js');
  });

  it('Vue CLI: more than one page, or a pages value that is not a literal, is a step by hand with no write', () => {
    for (const config of ["module.exports = { pages: { a: 'src/a.js', b: 'src/b.js' } }\n", 'module.exports = { pages: makePages() }\n']) {
      const { entry } = planOf('vue-cli', { 'vue.config.js': config, 'src/a.js': 'x\n', 'src/b.js': 'y\n' });
      expect(entry.result.kind).toBe('manual');
      expect(entry.result).toMatchObject({ snippet: expect.stringContaining('espresso-notify') });
    }
  });
});

describe('SWF-02.2: more than one module script in index.html', () => {
  const html = (head: string, body: string) => `<!doctype html>\n<html><head>${head}</head><body><div id="app"></div>${body}</body></html>\n`;
  const extra = { 'src/boot.ts': "import './main'\n", 'src/other.ts': "import './x'\n" };

  it('uses the one inside the body', () => {
    const { entry, web } = planOf('vite-vue-ts', {
      ...extra,
      'index.html': html('<script type="module" src="/src/other.ts"></script>', '<script type="module" src="/src/boot.ts"></script>'),
    });
    expect(web.entry).toBe('src/boot.ts');
    expect(entry.rel).toBe('src/boot.ts');
    expect(entry.result.kind).toBe('edit');
  });

  it('two inside the body is a step by hand with the snippet and no write', () => {
    const { entry, web, fs } = planOf('vite-vue-ts', {
      ...extra,
      'index.html': html('', '<script type="module" src="/src/boot.ts"></script><script type="module" src="/src/other.ts"></script>'),
    });
    expect(web.entry).toBeNull();
    expect(entry.result.kind).toBe('manual');
    expect(entry.result).toMatchObject({ why: expect.stringContaining('src/boot.ts'), snippet: expect.stringContaining('espresso-notify') });
    expect(entry.result).toMatchObject({ why: expect.stringContaining('src/other.ts') });
    expect(fs.writes).toEqual([]);
  });

  it('two in the head and none in the body is a step by hand too, and the same script twice counts once', () => {
    const two = planOf('vite-vue-ts', {
      ...extra,
      'index.html': html('<script type="module" src="/src/boot.ts"></script><script type="module" src="/src/other.ts"></script>', ''),
    });
    expect(two.entry.result.kind).toBe('manual');
    const same = planOf('vite-vue-ts', {
      ...extra,
      'index.html': html('', '<script type="module" src="/src/boot.ts"></script><script type="module" src="/src/boot.ts"></script>'),
    });
    expect(same.entry.result.kind).toBe('edit');
  });

  it('a script that is not a module, or that points to another site, is not a candidate', () => {
    const { entry } = planOf('vite-vue-ts', {
      ...extra,
      'index.html': html('<script src="/src/other.ts"></script><script type="module" src="https://cdn.example.com/x.js"></script>', '<script type="module" src="/src/boot.ts"></script>'),
    });
    expect(entry.rel).toBe('src/boot.ts');
  });
});
