// Builds dist/tokens.css (the theme variables) and dist/styles.css (the tokens followed by the styles of the components).
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const src = join(root, 'src')
const dist = join(root, 'dist')
mkdirSync(dist, { recursive: true })
const read = (name) => (existsSync(join(src, name)) ? readFileSync(join(src, name), 'utf8') : '')
const tokens = read('tokens.css')
const rest = readdirSync(src)
  .filter((f) => f.endsWith('.css') && f !== 'tokens.css')
  .sort()
  .map(read)
writeFileSync(join(dist, 'tokens.css'), tokens)
writeFileSync(join(dist, 'styles.css'), [tokens, ...rest].join('\n'))
