// feature: inbox.ui
// The package without a DOM: what it imports, what it forbids, and what it depends on (INB-22.1, INB-23.5).
import * as fs from 'fs'
import * as path from 'path'
import { SRC, CODE, domUses, walk } from './helpers/source'

const files = walk(SRC).filter(CODE)

describe('the imports and the DOM of src/ (the guard walks src/, so a new file is covered)', () => {
  it('finds the source files', () => {
    expect(files.length).toBeGreaterThan(3)
  })

  it('no file touches the DOM: no browser global, no lower-case JSX tag, no react-dom', () => {
    expect(files.flatMap((f) => domUses(f, fs.readFileSync(f, 'utf8')))).toEqual([])
  })

  it('the guard refuses each crossing it claims to detect, and lets a clean file through', () => {
    expect(domUses('a.ts', 'const d = document.title')).toEqual(['a.ts: document'])
    expect(domUses('a.ts', 'export const k = localStorage')).toEqual(['a.ts: localStorage'])
    expect(domUses('a.ts', 'export function f() { return getComputedStyle(x) }')).toEqual(['a.ts: getComputedStyle'])
    expect(domUses('a.tsx', 'export const e = <div>x</div>')).toEqual(['a.tsx: <div>'])
    expect(domUses('a.tsx', 'export const e = <br />')).toEqual(['a.tsx: <br>'])
    expect(domUses('a.ts', "import { createPortal } from 'react-dom'")).toEqual(['a.ts: react-dom'])
    expect(domUses('a.tsx', 'const View = x; export const e = <View />')).toEqual([])
    expect(domUses('a.ts', 'const o = { document: 1 }; o.document; typeof window')).toEqual([])
  })

  it('imports only React, React Native, the core, the two optional peers and its own files: never an SDK or a path outside the package', () => {
    const allowed = /^(react|react\/jsx-runtime|react-native|@react-native-async-storage\/async-storage|react-native-safe-area-context|@espresso-notify\/core(\/inbox)?|\.{1,2}\/[^'"]*|\.{1,2})$/
    const bad: string[] = []
    for (const f of files) {
      const text = fs.readFileSync(f, 'utf8')
      for (const m of text.matchAll(/(?:from|import\(|require\()\s*['"]([^'"]+)['"]/g)) {
        const spec = m[1]
        if (!allowed.test(spec) || /sdk-|\.\.\/\.\.\//.test(spec)) bad.push(`${path.basename(f)}: ${spec}`)
      }
    }
    expect(bad).toEqual([])
  })
})

describe('what the package depends on (INB-22.1)', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(SRC, '..', 'package.json'), 'utf8'))

  it('has the core as its only dependency and is free of side effects', () => {
    expect(pkg.sideEffects).toBe(false)
    expect(Object.keys(pkg.dependencies)).toEqual(['@espresso-notify/core'])
  })

  it('asks the app for React and React Native, and AsyncStorage and the safe area library only as optional peers', () => {
    expect(Object.keys(pkg.peerDependencies).sort()).toEqual(['@react-native-async-storage/async-storage', 'react', 'react-native', 'react-native-safe-area-context'])
    expect(pkg.peerDependenciesMeta['@react-native-async-storage/async-storage']).toEqual({ optional: true })
    expect(pkg.peerDependenciesMeta['react-native-safe-area-context']).toEqual({ optional: true })
  })

  it('does not depend on a web UI package or on the SDKs', () => {
    const all = JSON.stringify({ ...pkg.dependencies, ...pkg.peerDependencies })
    expect(all).not.toMatch(/inbox-react"|react-dom|@espresso-notify\/react-native|@espresso-notify\/web/)
  })
})
