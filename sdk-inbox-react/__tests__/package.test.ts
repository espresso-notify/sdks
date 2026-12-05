// feature: inbox.ui
// The package without a browser: importing it, rendering it on the server, and the boundaries of its imports (INB-21.1, INB-21.9, INB-23.5).
import * as fs from 'fs'
import * as path from 'path'
import { renderToString } from 'react-dom/server'
import { createElement } from 'react'
import { SRC, CODE, topLevelGlobals, walk } from './helpers/source'
import { InboxProvider, useInbox, webDefaults } from '../src'

const files = walk(SRC).filter(CODE)

describe('importing the package in plain Node (INB-21.9)', () => {
  it('runs here without a window, and every module of src/ imports without touching one', () => {
    expect(typeof (globalThis as { window?: unknown }).window).toBe('undefined')
    expect(files.length).toBeGreaterThan(3)
    for (const file of files) expect(() => jest.isolateModules(() => require(file))).not.toThrow()
  })

  it('no module of src/ reads a browser global while it is imported (the guard walks src/, so a new file is covered)', () => {
    expect(files.flatMap((f) => topLevelGlobals(f, fs.readFileSync(f, 'utf8')))).toEqual([])
  })

  it('the guard refuses each crossing it claims to detect, and lets a read inside a function through', () => {
    expect(topLevelGlobals('a.ts', "const w = window.innerWidth")).toEqual(['a.ts: window'])
    expect(topLevelGlobals('a.ts', "export const k = localStorage")).toEqual(['a.ts: localStorage'])
    expect(topLevelGlobals('a.ts', "export const m = new BroadcastChannel('x')")).toEqual(['a.ts: BroadcastChannel'])
    expect(topLevelGlobals('a.ts', "export function f() { return window.innerWidth }")).toEqual([])
    expect(topLevelGlobals('a.ts', "export const f = () => document.title")).toEqual([])
    expect(topLevelGlobals('a.ts', "export const ok = typeof window === 'undefined'")).toEqual([])
    expect(topLevelGlobals('a.ts', "const o = { window: 1 }; o.document")).toEqual([])
  })

  it('a server render of the provider and a consumer works and shows the empty snapshot', () => {
    const Probe = (): ReturnType<typeof createElement> => {
      const inbox = useInbox()
      return createElement('span', null, `${inbox.status}:${inbox.badge}:${inbox.client === null}`)
    }
    const html = renderToString(createElement(InboxProvider, { baseUrl: 'https://api.test', projectKey: 'pk', userId: 'ana' }, createElement(Probe)))
    expect(html).toContain('idle:0:true')
  })

  it('webDefaults() is empty without a window, and does not throw', () => {
    expect(webDefaults()).toEqual({})
  })
})

describe('what the package depends on (INB-21.1)', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(SRC, '..', 'package.json'), 'utf8'))

  it('is side-effect free apart from its stylesheets, and has the core as its dependency', () => {
    expect(pkg.sideEffects).toEqual(['*.css'])
    expect(Object.keys(pkg.dependencies)).toEqual(['@espresso-notify/core'])
    expect(pkg.peerDependencies).toEqual({ react: '>=18.0.0', 'react-dom': '>=18.0.0' })
  })

  it('imports only the core, React and its own files: never an SDK, React Native or a path outside the package', () => {
    const allowed = /^(react|react-dom|@espresso-notify\/core(\/inbox)?|\.{1,2}\/[^'"]*|\.{1,2})$/
    const bad: string[] = []
    for (const f of files) {
      const text = fs.readFileSync(f, 'utf8')
      for (const m of text.matchAll(/(?:from|import\()\s*['"]([^'"]+)['"]/g)) {
        const spec = m[1]
        if (!allowed.test(spec) || /sdk-|\.\.\/\.\.\//.test(spec)) bad.push(`${path.basename(f)}: ${spec}`)
      }
    }
    expect(bad).toEqual([])
  })
})
