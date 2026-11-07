#!/usr/bin/env node
// Fails when the ESM entry of the inbox is over 12 KB gzip (INB-17.10): the built entry is bundled and minified like an app's bundler does,
// then gzipped. Run after `npm run build`. The jest guard measures the same thing from the sources.
import { buildSync } from 'esbuild'
import { existsSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const LIMIT = 12 * 1024
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'esm')

let failed = false
for (const entry of ['inbox/index.js']) {
  const file = path.join(root, entry)
  if (!existsSync(file)) throw new Error('missing ' + file + ' (run npm run build first)')
  const out = buildSync({ entryPoints: [file], bundle: true, minify: true, format: 'esm', target: 'es2019', write: false, logLevel: 'silent' })
  const size = gzipSync(Buffer.from(out.outputFiles[0].contents)).length
  const ok = size <= LIMIT
  console.log(`${entry}: ${size} bytes gzip of ${LIMIT}${ok ? '' : ' OVER THE LIMIT'}`)
  if (!ok) failed = true
}
process.exit(failed ? 1 : 0)
