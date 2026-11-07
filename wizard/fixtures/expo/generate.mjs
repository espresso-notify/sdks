// Builds the text copies of the Expo templates that the tests of the wizard edit (source files only).
//
//   node fixtures/expo/generate.mjs            rebuild the folders from the versions pinned in lock.json (needs the network)
//   node fixtures/expo/generate.mjs --update   resolve the newest template of each Expo SDK again, then rebuild
//   node fixtures/expo/generate.mjs --check    compare the folders with lock.json, offline
//
// The templates are the `expo-template-*` packages that `create-expo-app` downloads. Each one is fetched with `npm pack`, its
// integrity is compared with the one the registry (and lock.json) states, and only text files are kept: no image, no font,
// no `node_modules`. lock.json records the version, the npm integrity and the SHA-256 of the kept tree of every template, so
// the same run gives the same files.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const SDKS = [54, 57];
export const TEMPLATES = ['default', 'blank', 'blank-typescript'];
export const MAX_BYTES = 2 * 1024 * 1024;
const TEXT = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json', '.md', '.txt', '.gitignore', '.npmignore']);
const lockFile = path.join(here, 'lock.json');

const textFile = (name) => TEXT.has(path.extname(name).toLowerCase()) || name === 'gitignore';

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

const fixtureDir = (sdk, template) => path.join(here, `sdk-${sdk}`, template);

function npmJson(args) {
  return JSON.parse(execFileSync('npm', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
}

function check() {
  const lock = JSON.parse(readFileSync(lockFile, 'utf8'));
  let bad = 0;
  let total = 0;
  for (const entry of lock.templates) {
    const dir = fixtureDir(entry.sdk, entry.template);
    const ok = existsSync(dir) && treeHash(dir) === entry.treeSha256;
    if (!ok) {
      console.error(`sdk-${entry.sdk}/${entry.template} does not match lock.json`);
      bad += 1;
    } else total += treeBytes(dir);
  }
  if (total > MAX_BYTES) {
    console.error(`the fixtures hold ${total} bytes, over ${MAX_BYTES}`);
    bad += 1;
  }
  return bad === 0 ? 0 : 1;
}

function build(update) {
  const previous = existsSync(lockFile) ? JSON.parse(readFileSync(lockFile, 'utf8')) : { templates: [] };
  const work = mkdtempSync(path.join(tmpdir(), 'espresso-expo-fixtures-'));
  const templates = [];
  try {
    for (const sdk of SDKS) {
      for (const template of TEMPLATES) {
        const name = `expo-template-${template}`;
        const pinned = previous.templates.find((entry) => entry.sdk === sdk && entry.template === template);
        const info = npmJson(['view', pinned && !update ? `${name}@${pinned.version}` : `${name}@sdk-${sdk}`, 'version', 'dist.integrity', '--json']);
        const version = info.version;
        const integrity = info['dist.integrity'];
        if (pinned && !update && pinned.integrity !== integrity) throw new Error(`${name}@${version}: the registry integrity changed`);
        const packed = JSON.parse(execFileSync('npm', ['pack', `${name}@${version}`, '--json', '--pack-destination', work], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
        const tgz = path.join(work, packed[0].filename);
        const digest = `sha512-${createHash('sha512').update(readFileSync(tgz)).digest('base64')}`;
        if (digest !== integrity) throw new Error(`${name}@${version}: the downloaded file does not match the integrity of the registry`);
        const out = path.join(work, `${name}-${version}`);
        mkdirSync(out);
        execFileSync('tar', ['-xzf', tgz, '-C', out, '--strip-components=1']);
        const target = fixtureDir(sdk, template);
        rmSync(target, { recursive: true, force: true });
        for (const file of walk(out)) {
          if (!textFile(path.basename(file))) continue;
          const dest = path.join(target, file === 'gitignore' ? '.gitignore' : file);
          mkdirSync(path.dirname(dest), { recursive: true });
          cpSync(path.join(out, file), dest);
        }
        templates.push({ sdk, template, package: name, version, integrity, files: [...walk(target)].length, bytes: treeBytes(target), treeSha256: treeHash(target) });
      }
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  const total = templates.reduce((sum, entry) => sum + entry.bytes, 0);
  if (total > MAX_BYTES) throw new Error(`the fixtures hold ${total} bytes, over ${MAX_BYTES}`);
  writeFileSync(lockFile, `${JSON.stringify({ note: 'Generated by generate.mjs. Text files of the expo-template-* packages only.', templates }, null, 2)}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.includes('--check')) process.exit(check());
  build(args.includes('--update'));
  process.exit(check());
}
