// The request layer under the inbox: the identity header, the single renewal and the typed errors (INB-17.6, INB-17.7).
import { CoreError, createHttp } from '../src/http'
import { InboxError } from '../src/inbox/types'
import { FakeClock, FakeServer } from './helpers/fakes'

const BASE = 'https://api.test'

function setup(opts: { tokens: { current: string; renews: number; fresh?: () => Promise<string> | string; noRenew?: boolean } }) {
  const clock = new FakeClock()
  const server = new FakeServer()
  const t = opts.tokens
  const http = createHttp({
    baseUrl: BASE,
    ports: clock.ports({ fetch: server.fetch }),
    headers: () => ({ Authorization: 'Bearer pk_test' }),
    tokenSource: {
      get: async () => t.current,
      renew: t.noRenew
        ? undefined
        : async () => {
            t.renews += 1
            t.current = await (t.fresh ? t.fresh() : 'fresh-token')
            return t.current
          },
    },
  })
  return { http, server, t }
}

const expiredFor = (valid: string) => (call: { headers: Record<string, string> }) =>
  call.headers['X-Identity-Token'] === valid ? { status: 200, body: { ok: true } } : { status: 401, body: { error: 'x', code: 'identity_token_expired' } }

describe('the identity header and the single renewal (INB-17.6)', () => {
  it('sends the token of the source in X-Identity-Token and the project key in Authorization', async () => {
    const { http, server } = setup({ tokens: { current: 'tok-1', renews: 0 } })
    await http.request({ method: 'GET', path: '/v1/inbox/summary' })
    expect(server.calls[0].headers['X-Identity-Token']).toBe('tok-1')
    expect(server.calls[0].headers['Authorization']).toBe('Bearer pk_test')
  })

  it('three concurrent requests with an expired token cause one renewal and three repeats with the fresh token', async () => {
    const { http, server, t } = setup({ tokens: { current: 'old', renews: 0 } })
    server.handler = expiredFor('fresh-token')
    const results = await Promise.all([1, 2, 3].map((n) => http.request({ method: 'GET', path: '/v1/inbox/messages', query: { n: String(n) } })))
    expect(t.renews).toBe(1)
    expect(results.map((r) => r.status)).toEqual([200, 200, 200])
    expect(server.calls).toHaveLength(6)
    expect(server.calls.filter((c) => c.headers['X-Identity-Token'] === 'old')).toHaveLength(3)
    expect(server.calls.filter((c) => c.headers['X-Identity-Token'] === 'fresh-token')).toHaveLength(3)
  })

  it('a second failure after the renewal rejects with the error and sends no third request', async () => {
    const { http, server, t } = setup({ tokens: { current: 'old', renews: 0 } })
    server.handler = () => ({ status: 401, body: { error: 'x', code: 'identity_token_expired' } })
    await expect(http.request({ method: 'GET', path: '/v1/inbox/summary' })).rejects.toMatchObject({ code: 'identity_token_expired', status: 401 })
    expect(t.renews).toBe(1)
    expect(server.calls).toHaveLength(2)
  })

  it('without a renewal the request rejects at once, with no repeat', async () => {
    const { http, server } = setup({ tokens: { current: 'old', renews: 0, noRenew: true } })
    server.handler = () => ({ status: 401, body: { error: 'x', code: 'identity_token_expired' } })
    await expect(http.request({ method: 'GET', path: '/v1/inbox/summary' })).rejects.toMatchObject({ code: 'identity_token_expired', status: 401 })
    expect(server.calls).toHaveLength(1)
  })

  it('a renewal that fails rejects with the expired code and does not loop', async () => {
    const { http, server, t } = setup({ tokens: { current: 'old', renews: 0, fresh: () => Promise.reject(new Error('app down')) } })
    server.handler = () => ({ status: 401, body: { error: 'x', code: 'identity_token_expired' } })
    await expect(http.request({ method: 'GET', path: '/v1/inbox/summary' })).rejects.toMatchObject({ code: 'identity_token_expired', status: 401 })
    expect(t.renews).toBe(1)
    expect(server.calls).toHaveLength(1)
  })

  it('renews again for a later expiry of the new token, once more', async () => {
    const { http, server, t } = setup({ tokens: { current: 'old', renews: 0 } })
    server.handler = expiredFor('fresh-token')
    await http.request({ method: 'GET', path: '/v1/inbox/summary' })
    t.current = 'old-2'
    t.fresh = () => 'fresh-2'
    server.handler = expiredFor('fresh-2')
    await http.request({ method: 'GET', path: '/v1/inbox/summary' })
    expect(t.renews).toBe(2)
  })

  it('does not renew for a 401 or a 403 with another code', async () => {
    const { http, server, t } = setup({ tokens: { current: 'old', renews: 0 } })
    server.handler = () => ({ status: 403, body: { error: 'x', code: 'identity_verification_failed' } })
    await expect(http.request({ method: 'GET', path: '/v1/inbox/summary' })).rejects.toMatchObject({ code: 'identity_verification_failed', status: 403 })
    server.handler = () => ({ status: 401, body: { error: 'x', code: 'invalid_api_key' } })
    await expect(http.request({ method: 'GET', path: '/v1/inbox/summary' })).rejects.toMatchObject({ code: 'invalid_api_key', status: 401 })
    expect(t.renews).toBe(0)
  })
})

describe('typed errors (INB-17.7)', () => {
  const cases: Array<[string, number, unknown, Record<string, string> | undefined, string]> = [
    ['401', 401, { error: 'Unauthorized', code: 'invalid_api_key' }, undefined, 'invalid_api_key'],
    ['403', 403, { error: 'Forbidden', code: 'inbox_disabled' }, undefined, 'inbox_disabled'],
    ['404', 404, { error: 'Not found', code: 'message_not_found' }, undefined, 'message_not_found'],
    ['429', 429, { error: 'Slow down', code: 'rate_limited' }, { 'Retry-After': '7' }, 'rate_limited'],
    ['503', 503, { error: 'Down', code: 'inbox_unavailable' }, undefined, 'inbox_unavailable'],
    ['a body that is not JSON', 502, '<html>bad gateway</html>', undefined, 'http_502'],
  ]

  it.each(cases)('the %s answer rejects with the code and the status and no text for the user', async (_name, status, body, headers, code) => {
    const { http, server } = setup({ tokens: { current: 'tok', renews: 0 } })
    server.handler = () => ({ status, body, headers })
    const err = await http.request({ method: 'GET', path: '/v1/inbox/messages' }).catch((e) => e)
    expect(err).toBeInstanceOf(CoreError)
    expect(err.code).toBe(code)
    expect(err.status).toBe(status)
    expect(err.message).toBe(code)
  })

  it('the 429 carries the seconds of Retry-After', async () => {
    const { http, server } = setup({ tokens: { current: 'tok', renews: 0 } })
    server.handler = () => ({ status: 429, body: { error: 'x', code: 'rate_limited' }, headers: { 'Retry-After': '7' } })
    await expect(http.request({ method: 'GET', path: '/v1/inbox/messages' })).rejects.toMatchObject({ retryAfterSeconds: 7 })
  })

  it('a network that is down rejects with network_error and status 0', async () => {
    const { http, server } = setup({ tokens: { current: 'tok', renews: 0 } })
    server.handler = () => ({ status: -1 })
    await expect(http.request({ method: 'GET', path: '/v1/inbox/summary' })).rejects.toMatchObject({ code: 'network_error', status: 0 })
  })

  it('InboxError is a CoreError with the same code and status', () => {
    const err = new InboxError('inbox_disabled', 403)
    expect(err).toBeInstanceOf(CoreError)
    expect([err.name, err.code, err.status, err.message]).toEqual(['InboxError', 'inbox_disabled', 403, 'inbox_disabled'])
  })
})

describe('the token goes nowhere else (INB-17.6, INB-19.3)', () => {
  it('the token appears only in the header: not in the URL, the body, the other headers or the console', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => jest.spyOn(console, m).mockImplementation(() => undefined))
    const { http, server } = setup({ tokens: { current: 'SECRET-TOKEN-VALUE', renews: 0 } })
    server.handler = (call) => (call.method === 'POST' ? { status: 400, body: { error: 'x', code: 'invalid_request' } } : { status: 200, body: {} })
    await http.request({ method: 'GET', path: '/v1/inbox/messages', query: { limit: '20' } })
    await http.request({ method: 'POST', path: '/v1/inbox/counts', body: { filters: [] } }).catch(() => undefined)
    for (const call of server.calls) {
      expect(call.url).not.toContain('SECRET-TOKEN-VALUE')
      expect(JSON.stringify(call.body ?? null)).not.toContain('SECRET-TOKEN-VALUE')
      const others = Object.entries(call.headers).filter(([k]) => k !== 'X-Identity-Token')
      expect(JSON.stringify(others)).not.toContain('SECRET-TOKEN-VALUE')
    }
    for (const spy of spies) {
      expect(spy).not.toHaveBeenCalled()
      spy.mockRestore()
    }
  })
})
