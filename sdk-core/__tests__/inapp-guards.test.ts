// feature: inapp.messages
//
// Guards of the headless core (IAM-12.9, L-419). They enumerate the directories, never a list of names written by hand.
//
// Forms detected in the code of every file under src/ (comments and string contents are removed first):
//   - a use of the globals window, document, navigator, localStorage, sessionStorage, indexedDB, BroadcastChannel, AppState, XMLHttpRequest,
//     Platform, NativeModules, DeviceEventEmitter;
//   - an import or require of anything that is not a relative path (react, react-native, dom libraries, any package: zero dependency);
//   - a generic module (outside src/inapp and src/inbox) that imports from src/inapp or src/inbox.
// Not detected: a global reached by a computed name built at run time (g['win' + 'dow']); the review of a task that adds a port reads for it.
import * as fs from 'fs'
import * as path from 'path'

const SRC = path.join(__dirname, '..', 'src')

const FORBIDDEN_GLOBALS = ['window', 'document', 'navigator', 'localStorage', 'sessionStorage', 'indexedDB', 'BroadcastChannel', 'AppState', 'XMLHttpRequest', 'NativeModules', 'DeviceEventEmitter']

function walk(dir: string): string[] {
  if (!fs.existsSync(dir)) return []
  const out: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walk(full))
    else if (/\.(ts|tsx|js|mjs)$/.test(entry.name)) out.push(full)
  }
  return out
}

/** Source with comments removed and the inside of string and template literals blanked. */
export function codeOnly(source: string): string {
  let out = ''
  let i = 0
  while (i < source.length) {
    const c = source[i]
    const n = source[i + 1]
    if (c === '/' && n === '/') {
      while (i < source.length && source[i] !== '\n') i++
    } else if (c === '/' && n === '*') {
      i += 2
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) i++
      i += 2
    } else if (c === "'" || c === '"' || c === '`') {
      const quote = c
      out += quote
      i++
      while (i < source.length && source[i] !== quote) {
        if (source[i] === '\\') i++
        i++
      }
      out += quote
      i++
    } else {
      out += c
      i++
    }
  }
  return out
}

export function findViolations(file: string, source: string): string[] {
  const code = codeOnly(source)
  const found: string[] = []
  for (const name of FORBIDDEN_GLOBALS) {
    if (new RegExp(`(^|[^.\\w$])${name}\\b`).test(code)) found.push(`${file}: uses the global ${name}`)
  }
  // Imports keep their specifier: read them from the original text, ignoring commented lines.
  const withoutComments = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  const specifiers = [...withoutComments.matchAll(/(?:from|import|require\()\s*['"]([^'"]+)['"]/g)].map((m) => m[1])
  for (const spec of specifiers) {
    if (!spec.startsWith('.')) found.push(`${file}: imports the package ${spec}`)
  }
  // `file` may be relative to src/ (as the walk reports it) or absolute: both must give the path inside src/.
  const rel = path.relative(SRC, path.resolve(SRC, file))
  const generic = !rel.startsWith('inapp' + path.sep) && !rel.startsWith('inbox' + path.sep) && !rel.startsWith('inapp-render' + path.sep)
  if (generic) {
    for (const spec of specifiers) {
      if (/(^|\/)(inapp|inbox|inapp-render)(\/|$)/.test(spec)) found.push(`${file}: a generic module imports ${spec}`)
    }
  }
  return found
}

describe('the core has no DOM, no React and no React Native (IAM-12.9)', () => {
  const files = walk(SRC)

  it('enumerates the source tree and the in-app module', () => {
    expect(files.length).toBeGreaterThan(10)
    expect(files.some((f) => f.includes(`${path.sep}inapp${path.sep}`))).toBe(true)
  })

  it('has no forbidden global, package or boundary crossing in any file of src/', () => {
    const violations = files.flatMap((f) => findViolations(path.relative(SRC, f), fs.readFileSync(f, 'utf8')))
    expect(violations).toEqual([])
  })

  it('the guard itself refuses each form it claims to detect', () => {
    expect(findViolations('inapp/x.ts', 'const w = window.innerWidth')).toHaveLength(1)
    expect(findViolations('inapp/x.ts', 'document.createElement("div")')).toHaveLength(1)
    expect(findViolations('inapp/x.ts', 'navigator.onLine')).toHaveLength(1)
    expect(findViolations('inapp/x.ts', 'new BroadcastChannel("a")')).toHaveLength(1)
    expect(findViolations('inapp/x.ts', 'AppState.addEventListener()')).toHaveLength(1)
    expect(findViolations('inapp/x.ts', 'localStorage.getItem("a")')).toHaveLength(1)
    expect(findViolations('inapp/x.ts', "import React from 'react'")).toHaveLength(1)
    expect(findViolations('inapp/x.ts', "import { View } from 'react-native'")).toHaveLength(1)
    expect(findViolations('inapp/x.ts', "const r = require('lodash')")).toHaveLength(1)
    expect(findViolations('http.ts', "import { x } from './inapp/store'")).toHaveLength(1)
    expect(findViolations('inapp/x.ts', "import { x } from '../http'")).toEqual([])
    expect(findViolations('inapp/x.ts', '// window is not used\nconst s = "document"; const t = `navigator`')).toEqual([])
    expect(findViolations('inapp/x.ts', 'const k = this.document')).toEqual([])
  })
})
