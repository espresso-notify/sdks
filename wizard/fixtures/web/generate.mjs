// Builds the text sources of the web templates that the tests of the wizard edit (source files only).
//
//   node fixtures/web/generate.mjs           rewrite the folders from recipes.json and write lock.json (offline)
//   node fixtures/web/generate.mjs --check   compare the folders with lock.json and check that every recipe is pinned, offline
//   node fixtures/web/generate.mjs --recipes <file>   check that the recipes of a file are pinned, offline
//   node fixtures/web/generate.mjs --refresh [name]   run the pinned official command in a temporary folder and compare (network, never in the gate)
//
// recipes.json holds, for each template, the files that the test reads: the entry, index.html or layout, the configuration and
// package.json, as text. The Vite and Create React App files are copied from create-vite and cra-template-typescript; the others
// follow the shape that the scaffold of the framework writes, without images, fonts or any binary. lock.json records the template
// each fixture follows, its version, and the SHA-256 of the kept tree, so the same run gives the same files.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const MAX_BYTES = 2 * 1024 * 1024;
const lockFile = path.join(here, 'lock.json');
const recipesFile = path.join(here, 'recipes.json');

const EXACT = /^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$/;

/** The version a command token pins (`create-vite@9.3.4`, `--package=@angular/cli@20.3.42`), null when it pins none, or the text that is not exact. */
function pinOf(token) {
  const bare = token.startsWith('--package=') ? token.slice('--package='.length) : token;
  if (bare.startsWith('-')) return null;
  const at = bare.lastIndexOf('@');
  return at > 0 ? bare.slice(at + 1) : null;
}

/** The problems of one recipe: its command must pin every tool to an exact version, never latest, next or a range. */
export function recipeProblems(name, recipe) {
  const problems = [];
  const bad = (text) => problems.push(`${name}: ${text}`);
  if (typeof recipe.template !== 'string' || recipe.template === '') bad('template is missing');
  if (typeof recipe.files !== 'object' || recipe.files === null || Object.keys(recipe.files).length === 0) bad('files are missing');
  if (recipe.command === null) {
    if (recipe.origin !== 'written') bad('only a page written by hand may have no command');
    return problems;
  }
  if (typeof recipe.command !== 'string' || recipe.command.trim() === '') return [...problems, `${name}: command is missing`];
  if (!EXACT.test(recipe.version ?? '')) bad(`version "${recipe.version}" is not an exact version`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(recipe.verifiedOn ?? '')) bad('verifiedOn is not a date');
  const pins = recipe.command.split(/\s+/).map(pinOf).filter((pin) => pin !== null);
  if (pins.length === 0) bad('the command pins no version');
  for (const pin of pins) if (!EXACT.test(pin)) bad(`the command pins "${pin}", which is not an exact version`);
  if (/(^|[\s@=])(latest|next|canary)(\s|$)/.test(recipe.command)) bad('the command names latest, next or canary');
  return problems;
}

function readRecipes() {
  return JSON.parse(readFileSync(recipesFile, 'utf8'));
}

function* walk(dir, base = dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'node_modules') yield* walk(full, base);
    } else if (entry.isFile()) {
      yield path.relative(base, full).split(path.sep).join('/');
    }
  }
}

/** SHA-256 over the sorted list of `path NUL content` of the tree. */
export function treeHash(dir) {
  const hash = createHash('sha256');
  for (const file of walk(dir)) hash.update(`${file}\0`).update(readFileSync(path.join(dir, file))).update('\0');
  return hash.digest('hex');
}

export function treeBytes(dir) {
  let total = 0;
  for (const file of walk(dir)) total += statSync(path.join(dir, file)).size;
  return total;
}

const isText = (bytes) => !bytes.includes(0);

function build() {
  const recipes = readRecipes();
  const problems = Object.keys(recipes).flatMap((name) => recipeProblems(name, recipes[name]));
  if (problems.length > 0) {
    for (const problem of problems) console.error(problem);
    throw new Error('recipes.json has recipes that are not pinned');
  }
  const fixtures = [];
  for (const name of Object.keys(recipes).sort()) {
    const { files, template, version, origin, command, verifiedOn, facts } = recipes[name];
    const target = path.join(here, name);
    rmSync(target, { recursive: true, force: true });
    for (const [file, text] of Object.entries(files)) {
      const dest = path.join(target, ...file.split('/'));
      mkdirSync(path.dirname(dest), { recursive: true });
      writeFileSync(dest, text);
    }
    fixtures.push({ name, template, version, origin, command, verifiedOn, ...(facts ? { facts } : {}), files: [...walk(target)].length, bytes: treeBytes(target), treeSha256: treeHash(target) });
  }
  const total = fixtures.reduce((sum, entry) => sum + entry.bytes, 0);
  if (total > MAX_BYTES) throw new Error(`the fixtures hold ${total} bytes, over ${MAX_BYTES}`);
  writeFileSync(lockFile, `${JSON.stringify({ note: 'Generated by generate.mjs from recipes.json. Text files only.', fixtures }, null, 2)}\n`);
}

/** Runs the pinned official command of a recipe in a temporary folder and compares the files the recipe keeps. Network; only with --refresh. */
function refresh(names) {
  const recipes = readRecipes();
  let bad = 0;
  for (const name of names.length > 0 ? names : Object.keys(recipes).sort()) {
    const recipe = recipes[name];
    if (recipe === undefined) {
      console.error(`${name} is not a recipe`);
      bad += 1;
      continue;
    }
    if (recipe.command === null) continue;
    if (recipe.origin !== 'copied') {
      console.log(`${name}: ${recipe.origin}, not compared with the output of the command`);
      continue;
    }
    const tmp = mkdtempSync(path.join(tmpdir(), 'espresso-fixture-'));
    try {
      const [bin, ...args] = recipe.command.split(/\s+/);
      execFileSync(bin, args, { cwd: tmp, stdio: 'inherit' });
      const made = path.join(tmp, 'app');
      for (const [file, text] of Object.entries(recipe.files)) {
        const have = existsSync(path.join(made, ...file.split('/'))) ? readFileSync(path.join(made, ...file.split('/')), 'utf8') : null;
        if (have === null || createHash('sha256').update(have).digest('hex') !== createHash('sha256').update(text).digest('hex')) {
          console.error(`${name}/${file} differs from what ${recipe.command} writes`);
          bad += 1;
        }
      }
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }
  return bad === 0 ? 0 : 1;
}

function check() {
  const recipes = readRecipes();
  const problems = Object.keys(recipes).flatMap((name) => recipeProblems(name, recipes[name]));
  for (const problem of problems) console.error(problem);
  const lock = JSON.parse(readFileSync(lockFile, 'utf8'));
  let bad = problems.length;
  let total = 0;
  for (const entry of lock.fixtures) {
    const dir = path.join(here, entry.name);
    const ok = existsSync(dir) && treeHash(dir) === entry.treeSha256;
    if (!ok) {
      console.error(`${entry.name} does not match lock.json`);
      bad += 1;
      continue;
    }
    total += treeBytes(dir);
    for (const file of walk(dir)) {
      if (!isText(readFileSync(path.join(dir, file)))) {
        console.error(`${entry.name}/${file} is not a text file`);
        bad += 1;
      }
      if (file.split('/').includes('node_modules')) bad += 1;
    }
  }
  if (total > MAX_BYTES) {
    console.error(`the fixtures hold ${total} bytes, over ${MAX_BYTES}`);
    bad += 1;
  }
  return bad === 0 ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const refreshAt = process.argv.indexOf('--refresh');
  if (refreshAt !== -1) process.exit(refresh(process.argv.slice(refreshAt + 1).filter((arg) => !arg.startsWith('-'))));
  const recipesAt = process.argv.indexOf('--recipes');
  if (recipesAt !== -1) {
    const file = process.argv[recipesAt + 1];
    const recipes = JSON.parse(readFileSync(file, 'utf8'));
    const problems = Object.keys(recipes).flatMap((name) => recipeProblems(name, recipes[name]));
    for (const problem of problems) console.error(problem);
    process.exit(problems.length === 0 ? 0 : 1);
  }
  if (process.argv.includes('--check')) process.exit(check());
  build();
  process.exit(check());
}
