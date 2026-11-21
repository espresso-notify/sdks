/**
 * @jest-environment node
 *
 * WAC-01..12 over one fixture per shape of a config written as code (`fixtures/expo/app-config-shapes/<shape>`): the plan of
 * the Expo flow (with the plugins of the SDK and of the Expo packages installed) gives the bytes of `expected.*`, a second run
 * writes nothing, and `--undo` takes the SDK back: with the SDK alone it gives the fixture back byte for byte, and with the
 * Expo plugins it leaves them (they stay, as in app.json). The `gap-*` shapes have no safe edit: one manual step each, with the
 * exact line, and nothing written; they are the gaps of the proof.
 *
 * feature: platform.installer
 */
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { nodeEngineIo } from '../../src/engine/io';
import { applySplices } from '../../src/engine/splice';
import { undo, type UndoIo } from '../../src/engine/undo';
import '../../src/js/owned';
import { planExpoConfig } from '../../src/expo/config-plugin';
import { EXPO_CONFIG_PLUGINS } from '../../src/expo/install';

const SHAPES_DIR = path.join(__dirname, '..', '..', 'fixtures', 'expo', 'app-config-shapes');
const PLUGIN = '@espresso-notify/react-native';
const SHAPES = readdirSync(SHAPES_DIR, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
const GAPS = SHAPES.filter((shape) => shape.startsWith('gap-'));
const UPDATE = process.env.UPDATE_SHAPES === '1';

let scratch: string;
beforeAll(() => {
  scratch = realpathSync(mkdtempSync(path.join(tmpdir(), 'wizard-shapes-')));
});
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const inputsOf = (shape: string): string[] => readdirSync(path.join(SHAPES_DIR, shape)).filter((name) => !name.startsWith('expected.')).sort();

/** A copy of the fixture, with the Expo packages "installed" (their plugin file) when `expo` is true. */
function copy(shape: string, expo: boolean): string {
  const root = mkdtempSync(path.join(scratch, `${shape}-`));
  for (const name of inputsOf(shape)) cpSync(path.join(SHAPES_DIR, shape, name), path.join(root, name));
  if (expo) {
    for (const name of EXPO_CONFIG_PLUGINS) {
      mkdirSync(path.join(root, 'node_modules', name), { recursive: true });
      writeFileSync(path.join(root, 'node_modules', name, 'app.plugin.js'), 'module.exports = (c) => c;\n');
    }
  }
  return root;
}

/** One plan of the Expo config, applied; what it said and the manual steps. */
function runOnce(root: string) {
  const said: string[] = [];
  const io = { ...nodeEngineIo(), platform: 'linux' };
  const plan = planExpoConfig({ io, root, expoAdded: new Map(), say: (_stream, text) => void said.push(text), dryRun: false });
  for (const item of plan.items) {
    if (item.result.kind !== 'edit') continue;
    writeFileSync(item.file, applySplices(readFileSync(item.file), item.result.splices));
  }
  return { plan, said: said.join(''), written: plan.items.filter((item) => item.result.kind === 'edit').map((item) => path.basename(item.file)) };
}

const configFiles = (root: string): Record<string, string> =>
  Object.fromEntries(readdirSync(root).filter((name) => /^app\.(config\.[cm]?[jt]s|json|config\.json)$/.test(name)).sort().map((name) => [name, readFileSync(path.join(root, name), 'utf8')]));

async function undoAll(root: string): Promise<number> {
  const io: UndoIo = { ...nodeEngineIo(), cwd: root, isTTY: false, out: () => undefined, err: () => undefined, confirm: async () => 'yes' };
  return undo(io, { yes: true, dryRun: false });
}

describe('every shape of a config written as code (WAC-01..12)', () => {
  it('has the shapes the spec names, and two gaps', () => {
    expect(SHAPES).toEqual(
      expect.arrayContaining([
        'template-function-app-json', 'template-function', 'template-object', 'define-config', 'expo-wrapper-satisfies', 'module-exports',
        'async-function-mjs', 'function-cjs', 'conditional-plugins', 'plugins-variable', 'plugins-from-other-file',
      ]),
    );
    expect(GAPS).toEqual(['gap-config-from-other-file', 'gap-require']);
  });

  describe.each(SHAPES.filter((shape) => !GAPS.includes(shape)))('%s', (shape) => {
    it('the plugins go in as expected.*, a second run writes nothing, nothing is marked, and --undo takes the SDK back', async () => {
      const root = copy(shape, true);
      const before = configFiles(root);
      const first = runOnce(root);
      expect(first.plan.manual).toEqual([]);
      expect(first.written).toHaveLength(1);
      const after = configFiles(root);
      const changed = Object.keys(after).filter((name) => after[name] !== before[name]);
      expect(changed).toEqual(first.written);
      const expectedFile = path.join(SHAPES_DIR, shape, `expected.${changed[0]}`);
      if (UPDATE) writeFileSync(expectedFile, after[changed[0]]);
      expect(after[changed[0]]).toBe(readFileSync(expectedFile, 'utf8'));
      expect(after[changed[0]]).toContain(PLUGIN);
      for (const name of EXPO_CONFIG_PLUGINS) expect(after[changed[0]]).toContain(name);
      expect(after[changed[0]]).not.toMatch(/@espresso-notify (?:begin|end|created)|espresso-notify:(?:begin|end)/);

      const second = runOnce(root);
      expect(second.written).toEqual([]);
      expect(second.plan.manual).toEqual([]);
      expect(configFiles(root)).toEqual(after);

      expect(await undoAll(root)).toBe(0);
      const undone = configFiles(root)[changed[0]];
      expect(undone).not.toContain(PLUGIN);
      for (const name of EXPO_CONFIG_PLUGINS) expect(undone).toContain(name);
    });

    it('with the SDK alone (no Expo plugin installed), --undo gives the fixture back byte for byte', async () => {
      const root = copy(shape, false);
      const before = configFiles(root);
      runOnce(root);
      expect(configFiles(root)).not.toEqual(before);
      expect(await undoAll(root)).toBe(0);
      expect(configFiles(root)).toEqual(before);
    });
  });

  describe.each(GAPS)('%s (a gap: no safe edit)', (shape) => {
    it('writes nothing and leaves one manual step with the exact line and why', () => {
      const root = copy(shape, true);
      const before = configFiles(root);
      const r = runOnce(root);
      expect(r.written).toEqual([]);
      expect(configFiles(root)).toEqual(before);
      expect(r.plan.manual).toHaveLength(1);
      expect(r.plan.manual[0].line).toContain(`"${PLUGIN}"`);
      for (const name of EXPO_CONFIG_PLUGINS) expect(r.plan.manual[0].line).toContain(`"${name}"`);
      expect(r.said).toContain('so the wizard cannot edit it safely');
      expect(existsSync(path.join(SHAPES_DIR, shape, 'expected.app.config.ts'))).toBe(false);
    });
  });
});
