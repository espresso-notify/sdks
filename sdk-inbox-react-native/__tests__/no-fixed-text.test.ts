// feature: inbox.ui
// Every word the screens show comes from the dictionary: no Portuguese (or any) text is written into a component (INB-23.4).
import * as fs from 'fs'
import * as path from 'path'
import * as ts from 'typescript'
import { DICTIONARIES } from '../src/dictionaries'
import { CODE, SRC, walk } from './helpers/source'

const files = walk(SRC).filter(CODE).filter((f) => path.basename(f) !== 'dictionaries.ts')

/** The text a component writes by hand: JSX text with letters, and a literal in an attribute that a screen reader or the eye reads. */
function fixedText(file: string, text: string): string[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.ES2019, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const found: string[] = []
  const name = path.basename(file)
  const visit = (node: ts.Node): void => {
    if (ts.isJsxText(node) && /\p{L}/u.test(node.text)) found.push(`${name}: text ${JSON.stringify(node.text.trim())}`)
    if (ts.isJsxAttribute(node) && ts.isIdentifier(node.name) && ['accessibilityLabel', 'accessibilityHint', 'placeholder', 'title', 'aria-label'].includes(node.name.text) && node.initializer && ts.isStringLiteral(node.initializer)) {
      found.push(`${name}: ${node.name.text}=${JSON.stringify(node.initializer.text)}`)
    }
    // A string literal as the child of a JSX element: {'text'} (the glyphs ✕ ⋯ ✓ have no letters).
    if (ts.isJsxExpression(node) && node.expression && ts.isStringLiteral(node.expression) && /\p{L}/u.test(node.expression.text) && ts.isJsxElement(node.parent)) found.push(`${name}: text ${JSON.stringify(node.expression.text)}`)
    ts.forEachChild(node, visit)
  }
  visit(source)
  return found
}

describe('no text is fixed in a component', () => {
  it('finds the source files', () => {
    expect(files.length).toBeGreaterThan(10)
  })

  it('no component writes a word of its own: JSX text, accessibility labels and literal children', () => {
    expect(files.flatMap((f) => fixedText(f, fs.readFileSync(f, 'utf8')))).toEqual([])
  })

  it('the guard refuses each form it claims to detect, and lets a glyph and a dictionary call through', () => {
    expect(fixedText('a.tsx', 'export const e = <Text>Notificações</Text>')).toEqual(['a.tsx: text "Notificações"'])
    expect(fixedText('a.tsx', "export const e = <Pressable accessibilityLabel='Fechar' />")).toEqual(['a.tsx: accessibilityLabel="Fechar"'])
    expect(fixedText('a.tsx', "export const e = <Text>{'Fechar'}</Text>")).toEqual(['a.tsx: text "Fechar"'])
    expect(fixedText('a.tsx', "export const e = <Text>{'✕'}</Text>")).toEqual([])
    expect(fixedText('a.tsx', 'export const e = <Text accessibilityLabel={tr.t("panel.close")}>{tr.t("panel.title")}</Text>')).toEqual([])
  })

  it('no Portuguese accent or dictionary sentence appears outside the dictionaries', () => {
    const portuguese = Object.values(DICTIONARIES['pt-BR'])
      .flatMap((e) => (typeof e === 'string' ? [e] : (Object.values(e) as string[])))
      .filter((v) => v.length > 6)
    const bad: string[] = []
    for (const f of files) {
      const text = fs.readFileSync(f, 'utf8')
      if (/[áéíóúãõçâêôà]/i.test(text)) bad.push(`${path.basename(f)}: accent`)
      for (const sentence of portuguese) if (text.includes(sentence)) bad.push(`${path.basename(f)}: ${sentence}`)
    }
    expect(bad).toEqual([])
  })
})
