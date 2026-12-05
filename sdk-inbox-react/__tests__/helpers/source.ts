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

const BROWSER_GLOBALS = new Set(['window', 'document', 'navigator', 'localStorage', 'sessionStorage', 'BroadcastChannel', 'matchMedia', 'location', 'history', 'self', 'IntersectionObserver', 'ResizeObserver', 'requestAnimationFrame'])

/**
 * The browser globals a module reads while it is being imported: an identifier outside every function body. Reading them inside a function is
 * fine (the function runs in a browser); at the top of a module it would break a server render (INB-21.9).
 */
export function topLevelGlobals(file: string, text: string): string[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.ES2019, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const found: string[] = []
  const visit = (node: ts.Node, inFunction: boolean): void => {
    const fn = ts.isFunctionLike(node) || ts.isClassStaticBlockDeclaration(node)
    if (ts.isIdentifier(node) && !inFunction && BROWSER_GLOBALS.has(node.text)) {
      const parent = node.parent
      const member = ts.isPropertyAccessExpression(parent) && parent.name === node
      const typeUse = ts.isTypeReferenceNode(parent) || ts.isTypeQueryNode(parent)
      const typeofCheck = ts.isTypeOfExpression(parent)
      const declared = (ts.isPropertySignature(parent) || ts.isParameter(parent) || ts.isPropertyAssignment(parent)) && (parent as { name?: ts.Node }).name === node
      if (!member && !typeUse && !typeofCheck && !declared) found.push(`${path.basename(file)}: ${node.text}`)
    }
    ts.forEachChild(node, (child) => visit(child, inFunction || fn))
  }
  visit(source, false)
  return found
}
