// feature: platform.installer
// SWF-11.2: every fixture follows a pinned official command, the default gate never reaches the network, and the lock keeps the tree hash.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { WEB_FIXTURES } from '../helpers/web';

const SCRIPT = path.join(WEB_FIXTURES, 'generate.mjs');
const SPY = path.resolve(__dirname, '..', 'helpers', 'spy-child-process.cjs');

type Recipe = { template: string; version: string; origin: string; command: string | null; verifiedOn: string | null; files: Record<string, string> };
const recipes = (): Record<string, Recipe> => JSON.parse(readFileSync(path.join(WEB_FIXTURES, 'recipes.json'), 'utf8'));

function run(args: string[]): { status: number | null; stderr: string; spawned: string[] } {
  const dir = mkdtempSync(path.join(tmpdir(), 'espresso-gen-test-'));
  const log = path.join(dir, 'spawn.log');
  writeFileSync(log, '');
  try {
    const result = spawnSync(process.execPath, ['-r', SPY, SCRIPT, ...args], { encoding: 'utf8', env: { ...process.env, SPY_LOG: log } });
    return { status: result.status, stderr: result.stderr, spawned: readFileSync(log, 'utf8').split('\n').filter(Boolean) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function checkRecipes(mutate: (all: Record<string, Recipe>) => void): { status: number | null; stderr: string } {
  const dir = mkdtempSync(path.join(tmpdir(), 'espresso-gen-test-'));
  try {
    const all = recipes();
    mutate(all);
    const file = path.join(dir, 'recipes.json');
    writeFileSync(file, JSON.stringify(all));
    return run(['--recipes', file]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('the recipes of the web fixtures (SWF-11.2)', () => {
  it('the default run and --check open no child process, so no network and no npm create', () => {
    const check = run(['--check']);
    expect(check.status).toBe(0);
    expect(check.spawned).toEqual([]);
  });

  it('the recipes in the repository pass the pin check', () => {
    expect(run(['--recipes', path.join(WEB_FIXTURES, 'recipes.json')])).toMatchObject({ status: 0, spawned: [] });
  });

  it('every recipe with a command pins an exact version and a verification date', () => {
    for (const [name, recipe] of Object.entries(recipes())) {
      if (recipe.command === null) continue;
      expect(recipe.command).not.toMatch(/@(latest|next|canary)|@[\^~]|@\*/);
      expect(recipe.command).toMatch(/@\d+\.\d+\.\d+/);
      expect({ name, version: /^\d+\.\d+\.\d+/.test(recipe.version) }).toEqual({ name, version: true });
      expect(recipe.verifiedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it.each([
    ['latest', 'npm create vite@latest app'],
    ['a caret range', 'npm create vite@^9.3.4 app'],
    ['a tilde range', 'npm create vite@~9.3.4 app'],
    ['a partial version', 'npm create vite@9 app'],
    ['no version at all', 'npm create vite app'],
    ['next', 'npm create vite@next app'],
  ])('a command with %s is refused', (_label, command) => {
    const result = checkRecipes((all) => {
      all['vite-react-ts'].command = command;
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('vite-react-ts');
  });

  it('a version that is a range is refused', () => {
    expect(checkRecipes((all) => { all['vite-react-ts'].version = '^9.3.4'; }).status).toBe(1);
  });

  it('a recipe without a command is refused unless it is a page written by hand', () => {
    expect(checkRecipes((all) => { all.astro.command = null; }).status).toBe(1);
    expect(checkRecipes(() => undefined).status).toBe(0);
  });

  it('lock.json keeps the SHA-256 of each tree and the command that made it', () => {
    const lock = JSON.parse(readFileSync(path.join(WEB_FIXTURES, 'lock.json'), 'utf8')) as { fixtures: { name: string; treeSha256: string; command: string | null }[] };
    for (const entry of lock.fixtures) {
      expect(entry.treeSha256).toMatch(/^[0-9a-f]{64}$/);
      expect(entry.command).toBe(recipes()[entry.name].command);
    }
  });
});
