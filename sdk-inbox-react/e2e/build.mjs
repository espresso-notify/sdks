// Builds the test page into e2e/.build: the demo bundle, the stylesheet of the package, and the html.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as esbuild from 'esbuild'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'e2e', '.build')
mkdirSync(out, { recursive: true })

await esbuild.build({
  entryPoints: [join(root, 'e2e', 'demo', 'main.tsx')],
  bundle: true,
  outfile: join(out, 'demo.js'),
  format: 'iife',
  jsx: 'automatic',
  platform: 'browser',
  target: 'es2019',
  define: { 'process.env.NODE_ENV': '"development"' },
  alias: {
    '@espresso-notify/core/inbox': join(root, '..', 'sdk-core', 'src', 'inbox', 'index.ts'),
    '@espresso-notify/core': join(root, '..', 'sdk-core', 'src', 'index.ts'),
  },
  logLevel: 'warning',
})

const src = join(root, 'src')
const css = [readFileSync(join(src, 'tokens.css'), 'utf8'), ...readdirSync(src).filter((f) => f.endsWith('.css') && f !== 'tokens.css').sort().map((f) => readFileSync(join(src, f), 'utf8'))].join('\n')
writeFileSync(join(out, 'styles.css'), css)
writeFileSync(
  join(out, 'index.html'),
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>Inbox demo</title><link rel="stylesheet" href="/styles.css"></head><body><div id="root"></div><script src="/demo.js"></script></body></html>',
)
