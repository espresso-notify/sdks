// feature: platform.installer
// SWF-04: the browser entry of an Angular workspace, read from angular.json as text.
import path from 'path';
import { angularEntry, angularWorkspace } from '../../src/web/angular-entry';
import { detectWeb } from '../../src/web/detect';
import { memfs } from '../helpers/memfs';
import { webApp, webFixture } from '../helpers/web';

const ROOT = '/work/app';
const io = (files: Record<string, string>) => ({ fs: memfs(Object.fromEntries(Object.entries(files).map(([name, text]) => [`${ROOT}/${name}`, text]))), path: path.posix });
const json = (value: unknown): string => JSON.stringify(value);
const build = (options: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({ projectType: 'application', architect: { build: { options } }, ...extra });

describe('the entry of one application (SWF-04.1)', () => {
  it('standalone and NgModule fixtures both give src/main.ts', () => {
    for (const template of ['angular', 'angular-ngmodule'] as const) {
      const files = webApp(template, ROOT);
      expect(angularEntry({ fs: memfs(files), path: path.posix }, ROOT)).toEqual({ entry: 'src/main.ts', projects: [expect.any(String)], ssr: false });
    }
  });

  it('the builder application names the entry in browser', () => {
    const files = { 'angular.json': json({ projects: { site: build({ browser: 'src/start.ts' }) } }), 'src/start.ts': '' };
    expect(angularEntry(io(files), ROOT)).toEqual({ entry: 'src/start.ts', projects: ['site'], ssr: false });
  });

  it('the builder browser names the entry in main', () => {
    const files = { 'angular.json': json({ projects: { site: build({ main: 'src/main.ts' }) } }), 'src/main.ts': '' };
    expect(angularEntry(io(files), ROOT).entry).toBe('src/main.ts');
  });

  it('without browser or main the sourceRoot decides, and a file that is not there gives no entry', () => {
    const projects = { site: build({}, { sourceRoot: 'app-src' }) };
    expect(angularEntry(io({ 'angular.json': json({ projects }), 'app-src/main.ts': '' }), ROOT).entry).toBe('app-src/main.ts');
    expect(angularEntry(io({ 'angular.json': json({ projects }) }), ROOT).entry).toBeNull();
  });

  it('an entry that leaves the folder, is absolute or is a server file is never returned', () => {
    for (const browser of ['../other/main.ts', '/etc/passwd', 'src/main.server.ts', 'server.ts', 'C:\\x\\main.ts']) {
      const files = { 'angular.json': json({ projects: { site: build({ browser }) } }), 'src/main.server.ts': '', 'server.ts': '', '../other/main.ts': '' };
      expect(angularEntry(io(files), ROOT).entry).toBeNull();
    }
  });
});

describe('several applications (SWF-04.2)', () => {
  const projects = { web: build({ browser: 'projects/web/src/main.ts' }), admin: build({ browser: 'projects/admin/src/main.ts' }), ui: { projectType: 'library', architect: {} } };
  const files = { 'angular.json': json({ projects }), 'projects/web/src/main.ts': '', 'projects/admin/src/main.ts': '' };

  it('returns the list and no entry, ignoring the library', () => {
    expect(angularEntry(io(files), ROOT)).toEqual({ entry: null, projects: ['web', 'admin'], ssr: false });
  });

  it('a library next to one application does not make the choice ambiguous', () => {
    const one = { 'angular.json': json({ projects: { web: projects.web, ui: projects.ui } }), 'projects/web/src/main.ts': '' };
    expect(angularEntry(io(one), ROOT)).toEqual({ entry: 'projects/web/src/main.ts', projects: ['web'], ssr: false });
  });

  it('the detection carries the list and leaves the entry empty', () => {
    const web = detectWeb(io({ ...files, 'package.json': json({ dependencies: { '@angular/core': '^20.0.0' } }) }), ROOT, { dependencies: { '@angular/core': '^20.0.0' } }, false);
    expect(web).toMatchObject({ framework: 'angular', entry: null, projects: ['web', 'admin'] });
  });
});

describe('server rendering (SWF-04.3)', () => {
  it.each([
    ['ssr true', { browser: 'src/main.ts', ssr: true }, {}],
    ['ssr with an entry', { browser: 'src/main.ts', server: 'src/main.server.ts', ssr: { entry: 'src/server.ts' } }, {}],
    ['server option', { browser: 'src/main.ts', server: 'src/main.server.ts' }, {}],
    ['a server target', { browser: 'src/main.ts' }, { architect: { build: { options: { browser: 'src/main.ts' } }, server: { options: {} } } }],
  ])('%s: ssr is true and the entry is still the browser file', (_name, options, extra) => {
    const project = { ...build(options), ...extra };
    const result = angularEntry(io({ 'angular.json': json({ projects: { site: project } }), 'src/main.ts': '', 'src/main.server.ts': '', 'server.ts': '' }), ROOT);
    expect(result).toEqual({ entry: 'src/main.ts', projects: ['site'], ssr: true });
  });

  it('with only a server file named as the entry there is no entry', () => {
    const result = angularEntry(io({ 'angular.json': json({ projects: { site: build({ browser: 'src/main.server.ts', ssr: true }) } }), 'src/main.server.ts': '' }), ROOT);
    expect(result).toMatchObject({ entry: null, ssr: true });
  });
});

describe('Angular 17 assets (SWF-04.4)', () => {
  it('src/assets without an output is not the root of the site: no public folder, and the folder is named', () => {
    const files = { 'angular.json': json({ projects: { site: build({ main: 'src/main.ts', assets: ['src/favicon.ico', 'src/assets'] }) } }), 'src/main.ts': '' };
    expect(angularWorkspace(io(files), ROOT)).toMatchObject({ publicDir: null, assetsFolder: 'src/assets', entry: 'src/main.ts' });
  });

  it('the public folder of Angular 18 and later reaches the root', () => {
    const files = { 'angular.json': json({ projects: { site: build({ browser: 'src/main.ts', assets: [{ glob: '**/*', input: 'public' }] }) } }), 'src/main.ts': '' };
    expect(angularWorkspace(io(files), ROOT)).toMatchObject({ publicDir: 'public', assetsFolder: null });
  });

  it('the detection of Angular 17 keeps the manual step for the worker', () => {
    const files = { 'angular.json': json({ projects: { site: build({ main: 'src/main.ts', assets: ['src/assets'] }) } }), 'src/main.ts': '', 'package.json': json({ dependencies: { '@angular/core': '^17.3.0' } }) };
    const web = detectWeb(io(files), ROOT, { dependencies: { '@angular/core': '^17.3.0' } }, false);
    expect(web?.publicDir).toBeNull();
    expect(web?.publicManual?.path).toBe('public/push/espressonotify/espresso-notify-sw.js');
  });
});

describe('a workspace file that cannot be used never throws', () => {
  it.each(['', '{', '[]', 'null', '{"projects":null}', '{"projects":{"a":null}}', '{"projects":{"a":{"architect":{"build":null}}}}', webFixture('angular')['angular.json'].slice(0, 40)])('%j', (text) => {
    expect(() => angularEntry(io({ 'angular.json': text }), ROOT)).not.toThrow();
    expect(angularEntry(io({ 'angular.json': text }), ROOT).entry).toBeNull();
  });
});
