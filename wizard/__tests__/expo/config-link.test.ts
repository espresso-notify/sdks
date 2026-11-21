/**
 * @jest-environment node
 *
 * WAC-14: a config written as code that is a symbolic link (to a file inside the app or outside it), or that sits in a
 * linked folder, is never read nor planned as an edit by the Expo config step: the wizard writes nothing to it, says why,
 * and leaves one manual step with the exact lines (the plugins and the identity values meant for it), as for a shape it
 * cannot read (WAC-12). The file the link points to keeps its bytes.
 *
 * feature: platform.installer
 */
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { nodeEngineIo } from '../../src/engine/io';
import { planExpoConfig } from '../../src/expo/config-plugin';
import type { JsonSet } from '../../src/expo/json-set';

const PLUGIN = '@espresso-notify/react-native';
const CONFIG = `import { ExpoConfig } from 'expo/config';\n\nconst config: ExpoConfig = {\n  name: 'a',\n  slug: 'a',\n  plugins: [],\n};\n\nexport default config;\n`;
const SETS: JsonSet[] = [{ path: ['ios', 'bundleIdentifier'], value: 'com.example.app', label: 'ios.bundleIdentifier', target: 'code' }];

let scratch: string;
beforeAll(() => {
  scratch = realpathSync(mkdtempSync(path.join(tmpdir(), 'wizard-config-link-')));
});
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

/** Plans the Expo config step on `root`, recording every file it reads. */
function plan(root: string) {
  const said: string[] = [];
  const base = nodeEngineIo();
  const read: string[] = [];
  const fs = { ...base.fs, readFileSync: ((file: string, ...rest: unknown[]) => (read.push(path.resolve(file)), (base.fs.readFileSync as (...a: unknown[]) => Buffer)(file, ...rest))) as typeof base.fs.readFileSync };
  const io = { ...base, fs, platform: 'linux' };
  const result = planExpoConfig({ io, root, expoAdded: new Map(), say: (_stream, text) => void said.push(text), dryRun: false, sets: SETS });
  return { result, said: said.join(''), read };
}

function app(name: string): string {
  const root = path.join(scratch, name);
  mkdirSync(root, { recursive: true });
  writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'app', dependencies: { expo: '~54.0.0' } }));
  return root;
}

describe('a config written as code that is a symbolic link (WAC-14)', () => {
  it.each([
    ['to a file inside the app', (root: string) => path.join(root, 'config', 'real.config.ts')],
    ['to a file outside the app', (_root: string) => path.join(scratch, `outside-${Math.random().toString(36).slice(2)}.ts`)],
  ])('%s: not read, nothing planned, one manual step with the lines, the target untouched', (_label, targetOf) => {
    const root = app(`link-${Math.random().toString(36).slice(2)}`);
    const target = targetOf(root);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, CONFIG);
    symlinkSync(target, path.join(root, 'app.config.ts'));

    const { result, said, read } = plan(root);

    expect(result.items).toEqual([]);
    expect(read).not.toContain(path.join(root, 'app.config.ts'));
    expect(read).not.toContain(target);
    const steps = result.manual.filter((step) => step.id === 'expo-config');
    expect(steps).toHaveLength(1);
    expect(steps[0].label).toBe('app.config.ts');
    expect(steps[0].line).toContain(`"${PLUGIN}"`);
    expect(steps[0].line).toMatch(/symbolic link/);
    expect(result.manual.map((step) => step.label)).toContain('ios.bundleIdentifier');
    expect(said).toMatch(/app\.config\.ts: it is, or is inside, a symbolic link/);
    expect(readFileSync(target, 'utf8')).toBe(CONFIG);
  });

  it('a plain code config, not a link, is still planned', () => {
    const root = app('plain');
    writeFileSync(path.join(root, 'app.config.ts'), CONFIG);
    const { result } = plan(root);
    expect(result.manual.filter((step) => step.id === 'expo-config')).toEqual([]);
    expect(result.items.map((item) => item.label)).toEqual(['app.config.ts']);
  });
});
