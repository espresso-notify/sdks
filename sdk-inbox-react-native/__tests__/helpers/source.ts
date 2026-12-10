import * as fs from 'fs'
import * as path from 'path'
import * as ts from 'typescript'

export const SRC = path.join(__dirname, '..', '..', 'src')

/** Every source file under a directory, found by walking it (never by a list of names). */
export function walk(dir: string): string[] {
  if (!fs.existsSync(dir)) return []
  const out: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walk(full))
    else out.push(full)
  }
  return out
}

export const CODE = (f: string): boolean => /\.(ts|tsx)$/.test(f)

/** What exists only in a browser. `window` and `navigator` are left out on purpose: React Native defines both. */
const DOM_GLOBALS = new Set(['document', 'localStorage', 'sessionStorage', 'BroadcastChannel', 'matchMedia', 'getComputedStyle', 'IntersectionObserver', 'ResizeObserver', 'HTMLElement', 'Element', 'Node', 'MouseEvent', 'KeyboardEvent', 'CustomEvent', 'requestAnimationFrame'])

/** The DOM the file touches: a browser global anywhere in it, a lower-case JSX tag (`<div>`), or an import of `react-dom`. */
export function domUses(file: string, text: string): string[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.ES2019, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const found: string[] = []
  const name = path.basename(file)
  const visit = (node: ts.Node): void => {
    if (ts.isIdentifier(node) && DOM_GLOBALS.has(node.text)) {
      const parent = node.parent
      const member = ts.isPropertyAccessExpression(parent) && parent.name === node
      const typeofCheck = ts.isTypeOfExpression(parent)
      const declared = (ts.isPropertySignature(parent) || ts.isParameter(parent) || ts.isPropertyAssignment(parent)) && (parent as { name?: ts.Node }).name === node
      if (!member && !typeofCheck && !declared) found.push(`${name}: ${node.text}`)
    }
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(source)
      if (/^[a-z]/.test(tag)) found.push(`${name}: <${tag}>`)
    }
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) && /^react-dom/.test(node.moduleSpecifier.text)) found.push(`${name}: react-dom`)
    ts.forEachChild(node, visit)
  }
  visit(source)
  return found
}
