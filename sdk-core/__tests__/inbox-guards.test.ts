// Guards of the inbox core (INB-17.1, INB-17.9, INB-17.10). The globals and packages are refused for every file of src/ by
// inapp-guards.test.ts, which walks the whole tree (so src/inbox/ is under it); these guards add the boundaries of the inbox and the size.
import * as fs from 'fs'
import * as path from 'path'
import { gzipSync } from 'zlib'
import * as esbuild from 'esbuild'
import { SRC, relativeImports, resolveInSrc, walk } from './helpers/source'

const INBOX_DIR = path.join(SRC, 'inbox')
const SPECIAL = ['inbox', 'inapp', 'inapp-render']

/** The files outside src/inbox, src/inapp and src/inapp-render: the generic modules both features share. */
export function genericFiles(): string[] {
  return walk(SRC).filter((f) => !SPECIAL.some((d) => path.relative(SRC, f).split(path.sep)[0] === d))
}

export function inboxBoundaryViolations(file: string, source: string): string[] {
  const inInbox = path.relative(SRC, file).split(path.sep)[0] === 'inbox'
  const generic = !SPECIAL.includes(path.relative(SRC, file).split(path.sep)[0])
  const out: string[] = []
  for (const spec of relativeImports(source)) {
    const target = resolveInSrc(file, spec)
    const top = target.split('/')[0]
    if (generic && (top === 'inbox' || top === 'inapp' || top === 'inapp-render')) out.push(`${path.relative(SRC, file)}: a generic module imports ${spec}`)
    if (inInbox && (top === 'inapp' || top === 'inapp-render')) out.push(`${path.relative(SRC, file)}: the inbox imports ${spec}`)
  }
  return out
}

describe('the inbox boundaries (INB-17.9)', () => {
  it('the source tree has an inbox directory and generic modules, found by walking', () => {
    expect(fs.existsSync(INBOX_DIR)).toBe(true)
    expect(walk(INBOX_DIR).length).toBeGreaterThan(0)
    const names = genericFiles().map((f) => path.basename(f, '.ts'))
    for (const needed of ['http', 'identity', 'session', 'storage', 'events', 'batch-queue']) expect(names).toContain(needed)
  })

  it('no generic module imports anything from src/inbox, src/inapp or src/inapp-render, and the inbox imports nothing from the in-app engine', () => {
    const files = [...genericFiles(), ...walk(INBOX_DIR)]
    const violations = files.flatMap((f) => inboxBoundaryViolations(f, fs.readFileSync(f, 'utf8')))
    expect(violations).toEqual([])
  })

  it('the guard refuses each crossing it claims to detect', () => {
    const http = path.join(SRC, 'http.ts')
    expect(inboxBoundaryViolations(http, "import { x } from './inbox/store'")).toHaveLength(1)
    expect(inboxBoundaryViolations(path.join(SRC, 'transport.ts'), "export * from './inbox/types'")).toHaveLength(1)
    expect(inboxBoundaryViolations(http, "import { x } from './inapp/store'")).toHaveLength(1)
    expect(inboxBoundaryViolations(path.join(INBOX_DIR, 'store.ts'), "import { x } from '../inapp/store'")).toHaveLength(1)
    expect(inboxBoundaryViolations(path.join(INBOX_DIR, 'store.ts'), "import { x } from '../http'")).toEqual([])
    expect(inboxBoundaryViolations(http, "// import { x } from './inbox/store'")).toEqual([])
  })
})

/** The size an app ships for an entry: bundled and minified as a bundler does (tree-shaken), then gzipped. */
export function gzipSizeOfEntry(entry: string): { bytes: number; files: string[] } {
  const result = esbuild.buildSync({ entryPoints: [entry], bundle: true, minify: true, format: 'esm', target: 'es2019', write: false, metafile: true, logLevel: 'silent' })
  return { bytes: gzipSync(Buffer.from(result.outputFiles[0].contents)).length, files: Object.keys(result.metafile.inputs) }
}

describe('the size of the package (INB-17.10)', () => {
  const LIMIT = 12 * 1024

  it('the ESM entry of the inbox stays under 12 KB gzip, minified and tree-shaken', () => {
    const { bytes, files } = gzipSizeOfEntry(path.join(INBOX_DIR, 'index.ts'))
    expect(files.some((f) => f.endsWith('inbox/client.ts'))).toBe(true)
    expect(bytes).toBeLessThanOrEqual(LIMIT)
  })

  it('the measure grows with the code: a larger entry measures larger', () => {
    const small = gzipSizeOfEntry(path.join(SRC, 'index.ts')).bytes
    const larger = gzipSizeOfEntry(path.join(INBOX_DIR, 'index.ts')).bytes
    expect(larger).toBeGreaterThan(small)
    expect(gzipSizeOfEntry(path.join(SRC, 'inapp', 'index.ts')).bytes).toBeGreaterThan(larger)
  })

  it('the package has no runtime dependency and no side effect', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(SRC, '..', 'package.json'), 'utf8'))
    expect(pkg.dependencies).toBeUndefined()
    expect(pkg.sideEffects).toBe(false)
    expect(pkg.exports['./inbox']).toBeDefined()
    expect(pkg.typesVersions['*'].inbox).toBeDefined()
  })
})
