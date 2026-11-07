// feature: platform.installer
// SWF-04.1, .2, .3: the import in the browser entry of an Angular app, in both bootstrap modes.
import { planEntry } from '../../src/web/entry';
import { applyPlan, ROOT, setupApp, undoBlocks } from '../helpers/entry-plan';

const planOf = (template: Parameters<typeof setupApp>[0], extra: Parameters<typeof setupApp>[1] = {}) => {
  const app = setupApp(template, extra);
  return { ...app, entry: planEntry(app.io, ROOT, app.web, app.client.moduleFile, app.language) };
};

const BLOCK = [/^\/\/ @espresso-notify begin web-import sha:[0-9a-f]{12}$/, /^import '\.\/espresso-notify';?$/, '// @espresso-notify end web-import'];

const expectBlockAfter = (text: string, after: string) => {
  const lines = text.split('\n');
  const at = lines.findIndex((l) => l.startsWith(after));
  expect(at).toBeGreaterThanOrEqual(0);
  expect(lines[at + 1]).toMatch(BLOCK[0]);
  expect(lines[at + 2]).toMatch(BLOCK[1]);
  expect(lines[at + 3]).toBe(BLOCK[2]);
};

describe('SWF-04.1: both bootstrap modes receive the same block after the last import', () => {
  it('angular: bootstrapApplication', () => {
    const { entry, files } = planOf('angular');
    expect(entry).toMatchObject({ rel: 'src/main.ts', create: false });
    const next = applyPlan(files[`${ROOT}/src/main.ts`], entry);
    expectBlockAfter(next, "import { App } from './app/app'");
    expect(undoBlocks(next)).toBe(files[`${ROOT}/src/main.ts`]);
  });

  it('angular-ngmodule: platformBrowser().bootstrapModule', () => {
    const { entry, files } = planOf('angular-ngmodule');
    expect(entry).toMatchObject({ rel: 'src/main.ts', create: false });
    const next = applyPlan(files[`${ROOT}/src/main.ts`], entry);
    expectBlockAfter(next, "import { AppModule } from './app/app-module'");
    expect(undoBlocks(next)).toBe(files[`${ROOT}/src/main.ts`]);
  });

  it('platformBrowserDynamic().bootstrapModule gets the same block', () => {
    const main =
      "import { platformBrowserDynamic } from '@angular/platform-browser-dynamic';\nimport { AppModule } from './app/app.module';\n\nplatformBrowserDynamic().bootstrapModule(AppModule)\n  .catch(err => console.error(err));\n";
    const { entry } = planOf('angular-ngmodule', { 'src/main.ts': main });
    const next = applyPlan(main, entry);
    expectBlockAfter(next, "import { AppModule } from './app/app.module'");
    expect(next.endsWith(main.slice(main.indexOf('\nplatformBrowserDynamic()')))).toBe(true);
    expect(undoBlocks(next)).toBe(main);
  });

  it('applying again says already', () => {
    const first = planOf('angular');
    const next = applyPlan(first.files[`${ROOT}/src/main.ts`], first.entry);
    expect(planOf('angular', { 'src/main.ts': next }).entry.result.kind).toBe('already');
  });
});

describe('SWF-04.3: the server entry is never in the plan', () => {
  const withSsr = (template: 'angular' | 'angular-ngmodule') => {
    const original = JSON.parse(setupApp(template).files[`${ROOT}/angular.json`]);
    const options = Object.values<{ architect: { build: { options: Record<string, unknown> } } }>(original.projects)[0].architect.build.options;
    options.server = 'src/main.server.ts';
    options.ssr = { entry: 'src/server.ts' };
    return {
      'angular.json': JSON.stringify(original),
      'src/main.server.ts': "import { bootstrapApplication } from '@angular/platform-browser';\nexport default () => bootstrapApplication(App);\n",
      'src/server.ts': "import express from 'express';\nconst app = express();\n",
    };
  };

  it.each(['angular', 'angular-ngmodule'] as const)('%s with ssr: only src/main.ts is edited', (template) => {
    const extra = withSsr(template);
    const { entry, web, fs } = planOf(template, extra);
    expect(web.entry).toBe('src/main.ts');
    expect(entry.file).toBe(`${ROOT}/src/main.ts`);
    expect(entry.result.kind).toBe('edit');
    if (entry.result.kind === 'edit') expect(entry.result.splices).toHaveLength(1);
    expect(fs.writes).toEqual([]);
  });

  it('a browser entry that names the server file gives no entry and a step by hand', () => {
    const extra = withSsr('angular');
    const json = JSON.parse(extra['angular.json']);
    Object.values<{ architect: { build: { options: Record<string, unknown> } } }>(json.projects)[0].architect.build.options.browser = 'src/main.server.ts';
    const { entry, web } = planOf('angular', { ...extra, 'angular.json': JSON.stringify(json) });
    expect(web.entry).toBeNull();
    expect(entry.result.kind).toBe('manual');
  });
});

describe('SWF-04.2: more than one application', () => {
  it('is a step by hand with the list of projects and no write', () => {
    const base = JSON.parse(setupApp('angular').files[`${ROOT}/angular.json`]);
    const [name, project] = Object.entries<Record<string, unknown>>(base.projects)[0];
    base.projects = { [name]: project, admin: { ...project, root: 'projects/admin', sourceRoot: 'projects/admin/src' } };
    const { entry, web, fs } = planOf('angular', { 'angular.json': JSON.stringify(base), 'projects/admin/src/main.ts': "import './x';\n" });
    expect(web.entry).toBeNull();
    expect(entry.result.kind).toBe('manual');
    expect(entry.result).toMatchObject({ why: expect.stringContaining(`${name}, admin`), snippet: expect.stringContaining('espresso-notify') });
    expect(fs.writes).toEqual([]);
  });
});
