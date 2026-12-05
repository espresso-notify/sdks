// feature: inbox.ui
// The theme tokens: names, defaults in step with the stylesheet, contrast, and logical properties only (INB-23.1, INB-23.2, INB-23.6, INB-23.8).
import * as fs from 'fs'
import * as path from 'path'
import { DEFAULT_THEMES, TOKEN_NAMES } from '../src/tokens'
import { SRC, walk } from './helpers/source'
import { contrast } from './helpers/contrast'

// The names written out, so renaming or removing one in the source fails here (INB-23.1).
const EXPECTED_NAMES = [
  'bg',
  'surface',
  'text',
  'text-muted',
  'primary',
  'counter-bg',
  'counter-text',
  'border',
  'unread-dot',
  'radius',
  'font-size',
  'severity-low',
  'severity-medium',
  'severity-high',
]

const css = fs.readFileSync(path.join(SRC, 'tokens.css'), 'utf8')
const light = css.slice(css.indexOf('.esp-inbox-root {'), css.indexOf('.esp-inbox-root[data-esp-color-mode="dark"]'))
const dark = css.slice(css.indexOf('.esp-inbox-root[data-esp-color-mode="dark"]'), css.indexOf('@media'))
const system = css.slice(css.indexOf('@media'))

const fallbacks = (block: string): Record<string, string> => Object.fromEntries([...block.matchAll(/var\(--esp-inbox-([a-z-]+), ([^)]+)\)/g)].map((m) => [m[1], m[2]]))

describe('the token names (INB-23.1)', () => {
  it('are the fourteen of the spec, in the source and in the stylesheet', () => {
    expect([...TOKEN_NAMES]).toEqual(EXPECTED_NAMES)
    expect(Object.keys(fallbacks(light))).toEqual(EXPECTED_NAMES)
    expect(Object.keys(fallbacks(dark))).toEqual(EXPECTED_NAMES)
  })

  it('no stylesheet reads a public variable that is not in the list, so a rename cannot hide', () => {
    const used = new Set<string>()
    for (const file of walk(SRC).filter((f) => f.endsWith('.css'))) {
      for (const m of fs.readFileSync(file, 'utf8').matchAll(/--esp-inbox-([a-z-]+)/g)) used.add(m[1])
    }
    expect([...used].sort()).toEqual([...EXPECTED_NAMES].sort())
  })

  it('the default values of the source are the fallbacks of the stylesheet, in both themes', () => {
    expect(fallbacks(light)).toEqual(DEFAULT_THEMES.light)
    expect(fallbacks(dark)).toEqual(DEFAULT_THEMES.dark)
    expect(fallbacks(system)).toEqual(DEFAULT_THEMES.dark)
  })
})

describe('the color modes (INB-23.2)', () => {
  it('light is the base, dark is forced by the attribute, and system follows the preference of the system and only for system', () => {
    expect(css).toContain('.esp-inbox-root[data-esp-color-mode="dark"]')
    expect(system).toMatch(/@media \(prefers-color-scheme: dark\) \{\s*\.esp-inbox-root\[data-esp-color-mode="system"\]/)
    expect(system).not.toContain('data-esp-color-mode="light"')
    expect(light).not.toContain('data-esp-color-mode')
  })
})

describe('the contrast of the default themes (INB-23.6)', () => {
  for (const mode of ['light', 'dark'] as const) {
    const T = DEFAULT_THEMES[mode]
    it(`${mode}: text reaches 4.5:1 on the page and on the row`, () => {
      for (const ink of [T.text, T['text-muted'], T.primary]) for (const ground of [T.bg, T.surface]) expect(contrast(ink, ground)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(T['counter-text'], T['counter-bg'])).toBeGreaterThanOrEqual(4.5)
    })
    it(`${mode}: the unread dot and the severity icons reach 3:1 on the page and on the row`, () => {
      for (const mark of [T['unread-dot'], T['severity-low'], T['severity-medium'], T['severity-high']]) for (const ground of [T.bg, T.surface]) expect(contrast(mark, ground)).toBeGreaterThanOrEqual(3)
    })
  }
})

describe('logical properties only (INB-23.8)', () => {
  const PHYSICAL = /(^|[;{\s])(left|right|margin-left|margin-right|padding-left|padding-right|border-left|border-right|border-top-left-radius|border-top-right-radius|border-bottom-left-radius|border-bottom-right-radius|float|clear)\s*:|text-align\s*:\s*(left|right)|(margin|padding)\s*:\s*[^;]*\s[^;]*\s[^;]*\s[^;]*;?\s*\/\*\s*physical/
  const sheets = walk(SRC).filter((f) => f.endsWith('.css'))

  it('the package has stylesheets and none of them uses a physical left or right property', () => {
    expect(sheets.length).toBeGreaterThan(0)
    const bad = sheets.flatMap((f) => fs.readFileSync(f, 'utf8').split('\n').filter((l) => PHYSICAL.test(l)).map((l) => `${path.basename(f)}: ${l.trim()}`))
    expect(bad).toEqual([])
  })

  it('the guard refuses each physical property it claims to detect and lets the logical ones through', () => {
    for (const line of ['left: 0;', '  right: 8px;', 'margin-left: 4px;', 'padding-right: 4px;', 'border-left: 1px solid;', 'text-align: left;', 'float: right;', 'border-top-left-radius: 4px;']) expect(PHYSICAL.test(line)).toBe(true)
    for (const line of ['inset-inline-start: 0;', 'margin-inline-end: 4px;', 'padding-inline: 4px;', 'border-inline-start: 1px solid;', 'text-align: start;', 'border-start-start-radius: 4px;', 'justify-content: flex-end;']) expect(PHYSICAL.test(line)).toBe(false)
  })
})
