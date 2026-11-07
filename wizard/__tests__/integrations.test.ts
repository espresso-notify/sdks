import { readdirSync, readFileSync } from 'fs';
import path from 'path';
import { HELP_TEXT } from '../src/args';
import { chooseIntegration, INTEGRATIONS, RESERVED_INTEGRATIONS } from '../src/integrations';
import { run } from '../src/run';
import { rig, type Rig } from './helpers/io';

const ENDPOINTS = { api: 'https://api.example.test', panel: 'https://panel.example.test' };
// A complete small Expo app: with the Expo flow wired in, an app without a config or a root component is a manual step.
const EXPO_APP = {
  '/work/app/package.json': JSON.stringify({ name: 'a', dependencies: { expo: '~53.0.0', 'react-native': '0.79.0' } }),
  '/work/app/app.json': JSON.stringify({ expo: { name: 'A', slug: 'a', ios: { bundleIdentifier: 'com.example.app' }, android: { package: 'com.example.app' }, extra: { eas: { projectId: 'p' } } } }, null, 2),
  '/work/app/App.tsx': 'export default function App() {\n  return null;\n}\n',
};
// A complete small React Native app: with the bare flow wired in, an app without an entry file or a root component is a manual step.
const RN_APP = {
  '/work/app/package.json': JSON.stringify({ name: 'a', dependencies: { 'react-native': '0.80.0' } }),
  '/work/app/index.js': "import { AppRegistry } from 'react-native';\nimport App from './App';\n\nAppRegistry.registerComponent('a', () => App);\n",
  '/work/app/App.tsx': 'export default function App() {\n  return null;\n}\n',
};
// An Expo app run with `--mode bare` needs the entry file of a React Native app, or the bare flow leaves a step to the person.
const BOTH_AND_MORE = { ...EXPO_APP, '/work/app/index.js': RN_APP['/work/app/index.js'] };

const go = (r: Rig, argv: string[]) => run(argv, r.io, { endpoints: ENDPOINTS });

describe('-i and the detection of the platform (SW2-02.16, SW2-07.9)', () => {
  it.each([
    [['-i', 'expo'], EXPO_APP, 'Setting up: expo.'],
    [['--integration', 'expo'], EXPO_APP, 'Setting up: expo.'],
    [['-i', 'react-native'], RN_APP, 'Setting up: react-native.'],
    [['--integration=react-native'], RN_APP, 'Setting up: react-native.'],
    [[], EXPO_APP, 'Detected an Expo app.'],
    [[], RN_APP, 'Detected a React Native app (without Expo).'],
    [['--mode', 'bare'], BOTH_AND_MORE, 'Detected a React Native app (without Expo).'],
  ])('%j says "%s"', async (argv, files, said) => {
    const r = rig({ files, git: '' });
    expect(await go(r, [...argv, '--dry-run'])).toBe(0);
    expect(r.out.join('')).toContain(said);
  });

  it.each([...RESERVED_INTEGRATIONS])('-i %s exits 1 saying it does not exist yet, before reading the project', async (name) => {
    const r = rig({ files: EXPO_APP });
    expect(await go(r, ['-i', name])).toBe(1);
    expect(r.err.join('')).toContain(`The "${name}" setup does not exist yet`);
    expect(r.fs.reads).toEqual([]);
    expect(r.projectWrites()).toEqual([]);
  });

  it('an unknown -i exits 1 and lists the names', async () => {
    const r = rig({ files: EXPO_APP });
    expect(await go(r, ['-i', 'blazor'])).toBe(1);
    expect(r.err.join('')).toContain('"blazor" is not a platform the wizard knows');
    for (const integration of INTEGRATIONS) expect(r.err.join('')).toContain(`-i ${integration.name}`);
    expect(chooseIntegration({ integration: 'blazor' })).toMatchObject({ ok: false, code: 1 });
  });

  it('-i expo in a project without expo exits 1 explaining, changes no file and does not start the login', async () => {
    const r = rig({ files: RN_APP, tty: true, git: '' });
    expect(await go(r, ['-i', 'expo'])).toBe(1);
    expect(r.err.join('')).toContain('`-i expo` needs `expo` in package.json');
    expect(r.err.join('')).toContain('react-native without Expo');
    expect(r.fs.writes).toEqual([]);
    expect(r.trace).toEqual([]);
  });

  it('-i react-native in a project without react-native exits 1', async () => {
    const r = rig({ files: { '/work/app/package.json': JSON.stringify({ dependencies: { expo: '~53.0.0' } }) } });
    expect(await go(r, ['-i', 'react-native'])).toBe(1);
    expect(r.err.join('')).toContain('`-i react-native` needs `react-native`');
  });
});

describe('the command does not name a platform (SW2-12.10)', () => {
  const PLATFORM_NAME = /expo|react[ -]?native|flutter|\bios\b|android|\bweb\b|swift|kotlin/i;
  const root = path.join(__dirname, '..');

  it('the help lists -i and --integration and names no platform', () => {
    const help = HELP_TEXT('0.2.0');
    expect(help).toContain('-i, --integration <name>');
    expect(help).not.toMatch(PLATFORM_NAME);
  });

  it('the README of the package names no platform', () => {
    expect(readFileSync(path.join(root, 'README.md'), 'utf8')).not.toMatch(PLATFORM_NAME);
  });

  it('the name of the package and of its binary name no platform', () => {
    const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')) as { name: string; bin: Record<string, string> };
    expect([pkg.name, ...Object.keys(pkg.bin)].join(' ')).not.toMatch(PLATFORM_NAME);
  });
});

describe('import boundaries (SW2-12.10)', () => {
  const src = path.join(__dirname, '..', 'src');
  const specifiers = (file: string): string[] => [...readFileSync(file, 'utf8').matchAll(/from\s+'([^']+)'/g)].map((m) => m[1]);
  const files = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? files(path.join(dir, entry.name)) : entry.name.endsWith('.ts') ? [path.join(dir, entry.name)] : []));

  it('the engine imports nothing from a platform folder or from the integrations', () => {
    const offenders = files(path.join(src, 'engine')).flatMap((file) =>
      specifiers(file)
        .filter((s) => s.startsWith('.'))
        .map((s) => path.relative(src, path.resolve(path.dirname(file), s)))
        .filter((target) => /^(expo|bare|integrations|js)(\/|$)/.test(target))
        .map((target) => `${path.relative(src, file)} -> ${target}`),
    );
    expect(offenders).toEqual([]);
  });

  it('only the integrations connect a platform folder to the rest', () => {
    const outside = files(src).filter((file) => !file.startsWith(path.join(src, 'integrations')) && !/[\\/](expo|bare)[\\/]/.test(file.slice(src.length)));
    const offenders = outside.flatMap((file) =>
      specifiers(file)
        .filter((s) => s.startsWith('.'))
        .map((s) => path.relative(src, path.resolve(path.dirname(file), s)))
        .filter((target) => /^(expo|bare)(\/|$)/.test(target))
        .map((target) => `${path.relative(src, file)} -> ${target}`),
    );
    expect(offenders).toEqual([]);
  });
});
