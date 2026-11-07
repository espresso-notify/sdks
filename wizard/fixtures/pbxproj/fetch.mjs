// Fetches the corpus of real `project.pbxproj` files the tests of the scanner read (public sample apps of the Firebase iOS SDK).
//
//   node fixtures/pbxproj/fetch.mjs           download the files pinned in corpus.json from the pinned commit (needs the network)
//   node fixtures/pbxproj/fetch.mjs --check   compare the files with corpus.json, offline
//
// Every file is requested by the commit that corpus.json pins, and its Git blob id (SHA-1 of `blob <size> NUL content`) is
// compared with the one pinned there, so the same run gives the same bytes. The files are Apache-2.0; LICENSE is the one of
// the repository at that commit and NOTICE.md says where they come from.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const lockFile = path.join(here, 'corpus.json');
export const MAX_BYTES = 600 * 1024;

export const gitBlobSha = (bytes) => createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');

function check() {
  const lock = JSON.parse(readFileSync(lockFile, 'utf8'));
  let bad = 0;
  let total = 0;
  for (const file of lock.files) {
    const target = path.join(here, 'corpus', file.name);
    if (!existsSync(target)) {
      console.error(`${file.name} is missing`);
      bad += 1;
      continue;
    }
    const bytes = readFileSync(target);
    total += bytes.length;
    if (gitBlobSha(bytes) !== file.blob || bytes.length !== file.size) {
      console.error(`${file.name} does not match corpus.json`);
      bad += 1;
    }
  }
  if (total > MAX_BYTES) {
    console.error(`the corpus holds ${total} bytes, over ${MAX_BYTES}`);
    bad += 1;
  }
  return bad === 0 ? 0 : 1;
}

async function download() {
  const lock = JSON.parse(readFileSync(lockFile, 'utf8'));
  mkdirSync(path.join(here, 'corpus'), { recursive: true });
  for (const file of lock.files) {
    const url = `https://raw.githubusercontent.com/${lock.repository}/${lock.commit}/${file.path}`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (gitBlobSha(bytes) !== file.blob) throw new Error(`${file.path}: the downloaded file does not match the pinned blob`);
    writeFileSync(path.join(here, 'corpus', file.name), bytes);
  }
  const license = await fetch(`https://raw.githubusercontent.com/${lock.repository}/${lock.commit}/LICENSE`);
  if (!license.ok) throw new Error(`LICENSE: ${license.status}`);
  const bytes = Buffer.from(await license.arrayBuffer());
  if (gitBlobSha(bytes) !== lock.licenseBlob) throw new Error('LICENSE does not match the pinned blob');
  writeFileSync(path.join(here, 'LICENSE'), bytes);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.argv.includes('--check')) await download();
  process.exit(check());
}
