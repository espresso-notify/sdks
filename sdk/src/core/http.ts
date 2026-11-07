import type { FetchResponse, Ports } from './ports'
import { IDENTITY_TOKEN_EXPIRED, TokenSource } from './identity'

/** An error that carries the machine-readable `code` and the HTTP `status` (0 for the network) and never a user-facing text. */
export class CoreError extends Error {
  readonly code: string
  readonly status: number
  /** Seconds the server asked to wait (Retry-After), when it sent one. */
  readonly retryAfterSeconds?: number
  constructor(code: string, status: number, retryAfterSeconds?: number) {
    super(code)
    this.name = 'CoreError'
    this.code = code
    this.status = status
    this.retryAfterSeconds = retryAfterSeconds
  }
}

export interface HttpOptions {
  baseUrl: string
  ports: Ports
  /** Headers on every request (the public key, the SDK version, the device id). */
  headers?: () => Record<string, string> | Promise<Record<string, string>>
  tokenSource?: TokenSource
}

export interface HttpRequest {
  method: 'GET' | 'POST'
  path: string
  /** Query values, appended in order. They never carry a device id, token or external id. */
  query?: Record<string, string>
  headers?: Record<string, string>
  body?: unknown
}

export interface HttpResult {
  status: number
  headers: FetchResponse['headers']
  body: any
}

export interface Http {
  /** Resolves for 2xx and 304; rejects with a CoreError for everything else, the network included. */
  request(req: HttpRequest): Promise<HttpResult>
}

function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined
  const n = Number(value)
  return Number.isFinite(n) && n >= 0 ? n : undefined
}

function encodeQuery(query: Record<string, string> | undefined): string {
  if (!query) return ''
  const parts: string[] = []
  for (const key of Object.keys(query)) parts.push(encodeURIComponent(key) + '=' + encodeURIComponent(query[key]))
  return parts.length ? '?' + parts.join('&') : ''
}

export function createHttp(options: HttpOptions): Http {
  const { ports, tokenSource } = options
  let inflight: Promise<string> | null = null
  let renewed: { from: string; to: string } | null = null

  // One renewal serves every request that failed with the same expired token (INB-17.6, IAM-12.7).
  function renewShared(expired: string): Promise<string> {
    if (renewed && renewed.from === expired) return Promise.resolve(renewed.to)
    if (inflight) return inflight
    if (!tokenSource || !tokenSource.renew) return Promise.reject(new CoreError(IDENTITY_TOKEN_EXPIRED, 401))
    inflight = tokenSource.renew().then(
      (fresh) => {
        inflight = null
        renewed = { from: expired, to: fresh }
        return fresh
      },
      () => {
        inflight = null
        throw new CoreError(IDENTITY_TOKEN_EXPIRED, 401)
      },
    )
    return inflight
  }

  async function send(req: HttpRequest, token: string | null): Promise<HttpResult> {
    const base = options.headers ? await options.headers() : {}
    const headers: Record<string, string> = { ...base, ...(req.headers || {}) }
    if (token) headers['X-Identity-Token'] = token
    let body: string | undefined
    if (req.body !== undefined) {
      body = JSON.stringify(req.body)
      headers['Content-Type'] = 'application/json'
    }
    let res: FetchResponse
    try {
      res = await ports.fetch(options.baseUrl + req.path + encodeQuery(req.query), { method: req.method, headers, body })
    } catch {
      throw new CoreError('network_error', 0)
    }
    if (res.status === 304) return { status: 304, headers: res.headers, body: null }
    let parsed: any = null
    try {
      const text = await res.text()
      parsed = text ? JSON.parse(text) : null
    } catch {
      parsed = null
    }
    if (res.status >= 200 && res.status < 300) return { status: res.status, headers: res.headers, body: parsed }
    const code = parsed && typeof parsed.code === 'string' ? parsed.code : 'http_' + res.status
    throw new CoreError(code, res.status, parseRetryAfter(res.headers.get('Retry-After')))
  }

  return {
    async request(req) {
      const token = tokenSource ? (await tokenSource.get()) || null : null
      try {
        return await send(req, token)
      } catch (err) {
        // Only the expired-token code is renewed; any other 401 is the caller's to handle (IAM-12.7). The retry happens once.
        if (token && err instanceof CoreError && err.status === 401 && err.code === IDENTITY_TOKEN_EXPIRED) {
          const fresh = await renewShared(token)
          return send(req, fresh)
        }
        throw err
      }
    },
  }
}
