import * as fs from 'fs'
import * as path from 'path'

export const SRC = path.join(__dirname, '..', '..', 'src')

/** Every source file under a directory, found by walking it (never by a list of names). */
export function walk(dir: string): string[] {
  if (!fs.existsSync(dir)) return []
  const out: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walk(full))
    else if (/\.(ts|tsx|js|mjs)$/.test(entry.name)) out.push(full)
  }
  return out
}

/** The relative specifiers a file imports or re-exports (comments ignored). */
export function relativeImports(source: string): string[] {
  const text = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  return [...text.matchAll(/(?:from|import|require\()\s*['"](\.[^'"]*)['"]/g)].map((m) => m[1])
}

/** Where a relative specifier of `file` points, as a path inside src/ with `/` separators. */
export function resolveInSrc(file: string, spec: string): string {
  return path.relative(SRC, path.resolve(path.dirname(file), spec)).split(path.sep).join('/')
}

/** The source with its comments removed. */
export function withoutComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}
