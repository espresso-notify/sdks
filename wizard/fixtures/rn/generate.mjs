// Builds the text copies of the React Native CLI template that the tests of the wizard edit (source files only).
//
//   node fixtures/rn/generate.mjs            rebuild the folders from the versions pinned in lock.json (needs the network)
//   node fixtures/rn/generate.mjs --update   resolve the newest patch of each line again, then rebuild
//   node fixtures/rn/generate.mjs --check    compare the folders with lock.json, offline
//
// The template is the `@react-native-community/template` package that `npx @react-native-community/cli init` downloads.
// Each version is fetched with `npm pack`, its integrity is compared with the one the registry (and lock.json) states, and
// only the text files the wizard reads or edits are kept: no image, no keystore, no wrapper jar, no `node_modules`. The
// folder `HelloWorld` is the template's own placeholder that `init` renames to the app name. lock.json records the version,
// the npm integrity and the SHA-256 of the kept tree of every template, so the same run gives the same files.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const PACKAGE = '@react-native-community/template';
/** The line of React Native each folder stands for, and the version pinned for it when lock.json does not have one yet. */
export const LINES = { '0.76': '0.76.9', '0.79': '0.79.7', '0.80': '0.80.3', '0.87': '0.87.1', '0.88': '0.88.0' };
export const MAX_BYTES = 1.5 * 1024 * 1024;
/** The files of `template/` the tests need, by exact path. `HelloWorld` is the placeholder name of the app. */
export const KEEP = [
  'package.json',
  'index.js',
  'App.tsx',
  'app.json',
  'ios/Podfile',
  'ios/HelloWorld/AppDelegate.swift',
  'ios/HelloWorld/AppDelegate.mm',
  'ios/HelloWorld/AppDelegate.h',
  'ios/HelloWorld/main.m',
  'ios/HelloWorld/SceneDelegate.swift',
  'ios/HelloWorld/Info.plist',
  'ios/HelloWorld.xcodeproj/project.pbxproj',
  'android/build.gradle',
  'android/settings.gradle',
  'android/app/build.gradle',
  'android/app/src/main/AndroidManifest.xml',
  'android/app/src/main/java/com/helloworld/MainActivity.kt',
  'android/app/src/main/java/com/helloworld/MainApplication.kt',
];
const lockFile = path.join(here, 'lock.json');

function* walk(dir, base = dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full, base);
    else if (entry.isFile()) yield path.relative(base, full).split(path.sep).join('/');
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

const fixtureDir = (version) => path.join(here, version);
const npmJson = (args) => JSON.parse(execFileSync('npm', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));

function check() {
  const lock = JSON.parse(readFileSync(lockFile, 'utf8'));
  let bad = 0;
  let total = 0;
  for (const entry of lock.templates) {
    const dir = fixtureDir(entry.version);
    if (!existsSync(dir) || treeHash(dir) !== entry.treeSha256) {
      console.error(`${entry.version} does not match lock.json`);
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
  const work = mkdtempSync(path.join(tmpdir(), 'espresso-rn-fixtures-'));
  const templates = [];
  try {
    for (const [line, fallback] of Object.entries(LINES)) {
      const pinned = previous.templates.find((entry) => entry.line === line);
      const wanted = update ? `${PACKAGE}@${line}` : `${PACKAGE}@${pinned ? pinned.version : fallback}`;
      let info = npmJson(['view', wanted, 'version', 'dist.integrity', '--json']);
      if (Array.isArray(info)) info = info[info.length - 1];
      const version = info.version;
      const integrity = info['dist.integrity'];
      if (pinned && !update && pinned.integrity !== integrity) throw new Error(`${PACKAGE}@${version}: the registry integrity changed`);
      const packed = JSON.parse(execFileSync('npm', ['pack', `${PACKAGE}@${version}`, '--json', '--pack-destination', work], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
      const tgz = path.join(work, packed[0].filename);
      const digest = `sha512-${createHash('sha512').update(readFileSync(tgz)).digest('base64')}`;
      if (digest !== integrity) throw new Error(`${PACKAGE}@${version}: the downloaded file does not match the integrity of the registry`);
      const out = path.join(work, `template-${version}`);
      mkdirSync(out);
      execFileSync('tar', ['-xzf', tgz, '-C', out, '--strip-components=2', 'package/template']);
      const target = fixtureDir(version);
      rmSync(target, { recursive: true, force: true });
      for (const file of KEEP) {
        const from = path.join(out, file);
        if (!existsSync(from)) continue;
        const dest = path.join(target, file);
        mkdirSync(path.dirname(dest), { recursive: true });
        cpSync(from, dest);
      }
      templates.push({ line, package: PACKAGE, version, integrity, files: [...walk(target)].length, bytes: treeBytes(target), treeSha256: treeHash(target) });
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  const total = templates.reduce((sum, entry) => sum + entry.bytes, 0);
  if (total > MAX_BYTES) throw new Error(`the fixtures hold ${total} bytes, over ${MAX_BYTES}`);
  writeFileSync(lockFile, `${JSON.stringify({ note: 'Generated by generate.mjs. Text files of the React Native CLI template only.', templates }, null, 2)}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.includes('--check')) process.exit(check());
  build(args.includes('--update'));
  process.exit(check());
}
