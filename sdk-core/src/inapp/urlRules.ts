import type { UrlRule } from './types'

/**
 * The URL rules of a `url_rule` trigger (IAM-06.4, IAM-06.5, IAM-06.8). This is the one matcher: the core runs it on the page and the dashboard runs
 * the same function for "testar com uma URL de exemplo", both against the table in `sdk-parity/fixtures/inapp-url-rules.json`.
 *
 * Parts: `url` (the whole address), `domain` (host without port or user, lower case), `path`, `hash` (without the `#`), `query` (the value of the
 * parameter named by `param`; a missing parameter never matches). Operators: `equals`, `starts_with`, `contains` and, for the path only, `pattern`
 * with `:token` (one non-empty segment) and `*` (zero or more segments). The path ignores one trailing slash. Only the domain ignores case.
 * Include rules combine by OR and an exclude rule wins over any include rule.
 */
export interface ParsedUrl {
  full: string
  domain: string
  path: string
  hash: string
  query: Record<string, string>
}

function decode(value: string): string {
  try {
    return decodeURIComponent(value.replace(/\+/g, ' '))
  } catch {
    return value
  }
}

export function parseUrl(input: string): ParsedUrl {
  const full = input.trim()
  let rest = full
  let domain = ''
  const scheme = /^[A-Za-z][A-Za-z0-9+.-]*:\/\/([^/?#]*)/.exec(rest)
  if (scheme) {
    let authority = scheme[1]
    const at = authority.lastIndexOf('@')
    if (at >= 0) authority = authority.slice(at + 1)
    domain = authority.replace(/:\d*$/, '').toLowerCase()
    rest = rest.slice(scheme[0].length)
  }
  let hash = ''
  const hashAt = rest.indexOf('#')
  if (hashAt >= 0) {
    hash = rest.slice(hashAt + 1)
    rest = rest.slice(0, hashAt)
  }
  let queryString = ''
  const queryAt = rest.indexOf('?')
  if (queryAt >= 0) {
    queryString = rest.slice(queryAt + 1)
    rest = rest.slice(0, queryAt)
  }
  const query: Record<string, string> = {}
  if (queryString) {
    for (const pair of queryString.split('&')) {
      if (!pair) continue
      const eq = pair.indexOf('=')
      const key = decode(eq >= 0 ? pair.slice(0, eq) : pair)
      if (!(key in query)) query[key] = eq >= 0 ? decode(pair.slice(eq + 1)) : ''
    }
  }
  return { full, domain, path: rest === '' ? '/' : rest, hash, query }
}

function stripTrailingSlash(path: string): string {
  return path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path
}

function segments(path: string): string[] {
  const parts = path.split('/')
  parts.shift() // the empty piece before the first slash
  if (parts.length && parts[parts.length - 1] === '') parts.pop()
  return parts
}

function matchSegments(pattern: string[], path: string[], p = 0, s = 0): boolean {
  if (p === pattern.length) return s === path.length
  const token = pattern[p]
  if (token === '*') {
    for (let skip = s; skip <= path.length; skip++) if (matchSegments(pattern, path, p + 1, skip)) return true
    return false
  }
  if (s >= path.length) return false
  if (token.startsWith(':') && token.length > 1) return path[s] !== '' && matchSegments(pattern, path, p + 1, s + 1)
  return token === path[s] && matchSegments(pattern, path, p + 1, s + 1)
}

/** `pattern` is a path pattern such as `/products/:id` or `/docs/*`. */
export function matchPathPattern(pattern: string, path: string): boolean {
  if (!pattern.startsWith('/')) return false
  return matchSegments(segments(pattern), segments(path))
}

function matchText(op: UrlRule['op'], actual: string, expected: string): boolean {
  switch (op) {
    case 'equals':
      return actual === expected
    case 'starts_with':
      return actual.startsWith(expected)
    case 'contains':
      return actual.includes(expected)
    default:
      return false
  }
}

/** One rule against a parsed URL. */
export function matchSingleRule(rule: UrlRule, url: ParsedUrl): boolean {
  switch (rule.part) {
    case 'domain':
      return matchText(rule.op, url.domain, rule.value.toLowerCase())
    case 'path':
      if (rule.op === 'pattern') return matchPathPattern(rule.value, url.path)
      if (rule.op === 'equals') return stripTrailingSlash(url.path) === stripTrailingSlash(rule.value)
      return matchText(rule.op, url.path, rule.value)
    case 'hash':
      return matchText(rule.op, url.hash, rule.value.replace(/^#/, ''))
    case 'query': {
      if (!rule.param || !(rule.param in url.query)) return false
      return matchText(rule.op, url.query[rule.param], rule.value)
    }
    case 'url':
      if (rule.op === 'equals') return url.full.replace(/\/$/, '') === rule.value.replace(/\/$/, '')
      return matchText(rule.op, url.full, rule.value)
    default:
      return false
  }
}

/** The one matcher of the trigger: some include rule matches and no exclude rule does. */
export function matchUrlRule(rules: { include: UrlRule[]; exclude?: UrlRule[] }, url: string): boolean {
  const parsed = parseUrl(url)
  if (!rules.include || rules.include.length === 0) return false
  if ((rules.exclude || []).some((rule) => matchSingleRule(rule, parsed))) return false
  return rules.include.some((rule) => matchSingleRule(rule, parsed))
}
