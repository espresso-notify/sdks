// feature: inapp.messages
// feature: inapp.bundle-sync
import { CoreError, createHttp } from '../src/http'
import { createBundleClient, parseBundle } from '../src/inapp/bundleClient'
import { FakeClock, FakeServer, flushPromises } from './helpers/fakes'

const BASE = 'https://api.example.test'
const DEVICE = '11111111-1111-4111-8111-111111111111'

function bundleBody(extra: Record<string, unknown> = {}) {
  return {
    version: 'v1',
    server_time: '2026-11-04T12:00:10Z',
    settings: { paused: false, min_interval_seconds: 30, daily_cap: null },
    campaigns: [{ id: 'c1', version: 2, content_hash: 'h', content_url: 'https://cdn.example.test/h.json', asset_urls: [], assets: {}, kit: {}, triggers: [{ type: 'session_start' }], targeting: {}, controls: {}, priority: 'normal', variant: '', control: false, state: null, conversion: null }],
    grants: [],
    ...extra,
  }
}

function setup(token: { get: () => Promise<string | null>; renew?: () => Promise<string> } | undefined = undefined) {
  const clock = new FakeClock()
  const server = new FakeServer()
  const ports = clock.ports({ fetch: server.fetch })
  const http = createHttp({ baseUrl: BASE, ports, headers: () => ({ Authorization: 'Bearer pk_test_1' }), tokenSource: token })
  const errors: string[] = []
  const client = createBundleClient({ http, ports, deviceId: () => DEVICE, facts: () => ({ platform: 'web', appVersion: '2.1.0', locale: 'pt-BR' }), onError: (c) => errors.push(c) })
  return { clock, server, client, errors }
}

describe('bundle client (IAM-12)', () => {
  it('stores the ETag on a 200 and sends it back; a 304 keeps the cache (IAM-12.8)', async () => {
    const { server, client, clock } = setup()
    server.handler = (call) => (call.headers['If-None-Match'] === 'W/"abc"' ? { status: 304 } : { status: 200, body: bundleBody(), headers: { ETag: 'W/"abc"' } })

    const first = await client.sync()
    expect(first.kind).toBe('updated')
    expect(client.etag()).toBe('W/"abc"')
    if (first.kind === 'updated') {
      expect(first.bundle.campaigns).toHaveLength(1)
      expect(first.bundle.campaigns[0].id).toBe('c1')
      expect(first.bundle.settings).toEqual({ paused: false, min_interval_seconds: 30, daily_cap: null })
    }

    await clock.advance(61_000)
    const second = await client.sync()
    expect(second).toEqual({ kind: 'not_modified' })
    expect(server.calls[1].headers['If-None-Match']).toBe('W/"abc"')
    expect(client.etag()).toBe('W/"abc"')
  })

  it('sends the device, public key and facts in headers and query, never the device id or a token in the URL', async () => {
    const { server, client } = setup({ get: async () => 'tok-secret-1' })
    server.handler = () => ({ status: 200, body: bundleBody() })
    await client.sync()
    const call = server.calls[0]
    expect(call.method).toBe('GET')
    expect(call.path).toBe('/v1/in-app/bundle')
    expect(call.query).toEqual({ platform: 'web', app_version: '2.1.0', locale: 'pt-BR' })
    expect(call.url).not.toContain(DEVICE)
    expect(call.url).not.toContain('tok-secret-1')
    expect(call.headers['X-Device-Id']).toBe(DEVICE)
    expect(call.headers['X-Identity-Token']).toBe('tok-secret-1')
    expect(call.headers.Authorization).toBe('Bearer pk_test_1')
  })

  it('asks for no more than one call per 60 seconds on its own, and a forced call goes through (IAM-12.1)', async () => {
    const { server, client, clock } = setup()
    server.handler = () => ({ status: 200, body: bundleBody() })
    await client.sync()
    await clock.advance(59_000)
    expect((await client.sync()).kind).toBe('skipped')
    expect(server.calls).toHaveLength(1)
    expect((await client.sync({ force: true })).kind).toBe('updated')
    expect(server.calls).toHaveLength(2)
    await clock.advance(60_000)
    expect((await client.sync()).kind).toBe('updated')
  })

  it('syncs on a foreground only when the last good sync is 15 minutes old or more (IAM-12.1)', async () => {
    const { server, client, clock } = setup()
    server.handler = () => ({ status: 200, body: bundleBody() })
    await client.sync()
    await clock.advance(14 * 60_000 + 59_000)
    expect((await client.syncOnForeground()).kind).toBe('skipped')
    await clock.advance(1_000)
    expect((await client.syncOnForeground()).kind).toBe('updated')
    expect(server.calls).toHaveLength(2)
  })

  it('respects Retry-After on a 429 and does not call before it (IAM-12.8)', async () => {
    const { server, client, clock, errors } = setup()
    server.handler = () => ({ status: 429, body: { code: 'rate_limited' }, headers: { 'Retry-After': '120' } })
    const result = await client.sync()
    expect(result).toMatchObject({ kind: 'failed', code: 'rate_limited', status: 429 })
    expect(client.blockedUntil()).toBe(clock.nowMs + 120_000)
    expect(errors).toEqual(['rate_limited'])
    await clock.advance(119_000)
    expect((await client.sync({ force: true })).kind).toBe('skipped')
    await clock.advance(1_000)
    server.handler = () => ({ status: 200, body: bundleBody() })
    expect((await client.sync({ force: true })).kind).toBe('updated')
  })

  it('backs off 2 s doubled up to 5 minutes on a 5xx or no network, and clears nothing (IAM-12.8)', async () => {
    const { server, client, clock } = setup()
    server.handler = () => ({ status: 200, body: bundleBody() })
    const good = await client.sync()
    expect(good.kind).toBe('updated')
    const etagBefore = client.etag()

    const waits: number[] = []
    server.handler = (_call, i) => (i % 2 === 0 ? { status: 503, body: {} } : { status: -1 })
    for (let i = 0; i < 9; i++) {
      await clock.advance(client.blockedUntil() > clock.nowMs ? client.blockedUntil() - clock.nowMs : 0)
      const before = clock.nowMs
      const result = await client.sync({ force: true })
      expect(result.kind).toBe('failed')
      waits.push(client.blockedUntil() - before)
    }
    expect(waits).toEqual([2000, 4000, 8000, 16000, 32000, 64000, 128000, 256000, 300000])
    expect(client.etag()).toBe(etagBefore)
  })

  it('applies jitter below the backoff and never above the cap', async () => {
    const { server, clock } = setup()
    const ports = clock.ports({ fetch: server.fetch, random: () => 0.999 })
    const http = createHttp({ baseUrl: BASE, ports })
    const client = createBundleClient({ http, ports, deviceId: () => DEVICE, facts: () => ({ platform: 'ios' }) })
    server.handler = () => ({ status: 500, body: {} })
    await client.sync()
    const wait = client.blockedUntil() - clock.nowMs
    expect(wait).toBeLessThan(2000)
    expect(wait).toBeGreaterThanOrEqual(1500)
  })

  it('renews the token once on 401 identity_token_expired and repeats the call once (IAM-12.7)', async () => {
    let renews = 0
    const { server, client } = setup({
      get: async () => 'old',
      renew: async () => {
        renews += 1
        return 'new'
      },
    })
    server.handler = (call) => (call.headers['X-Identity-Token'] === 'new' ? { status: 200, body: bundleBody() } : { status: 401, body: { code: 'identity_token_expired' } })
    expect((await client.sync()).kind).toBe('updated')
    expect(renews).toBe(1)
    expect(server.calls.map((c) => c.headers['X-Identity-Token'])).toEqual(['old', 'new'])
  })

  it('does not loop when the second answer is still expired: one renewal, one repeat, then the error event', async () => {
    let renews = 0
    const { server, client, errors } = setup({
      get: async () => 'old',
      renew: async () => {
        renews += 1
        return 'new'
      },
    })
    server.handler = () => ({ status: 401, body: { code: 'identity_token_expired' } })
    const result = await client.sync()
    expect(result).toMatchObject({ kind: 'failed', code: 'identity_token_expired', status: 401 })
    expect(renews).toBe(1)
    expect(server.calls).toHaveLength(2)
    expect(errors).toEqual(['identity_token_expired'])
  })

  it('never treats another 401 as an expired token', async () => {
    let renews = 0
    const { server, client, errors } = setup({
      get: async () => 'old',
      renew: async () => {
        renews += 1
        return 'new'
      },
    })
    server.handler = () => ({ status: 401, body: { code: 'unauthorized_context' } })
    const result = await client.sync()
    expect(result).toMatchObject({ kind: 'failed', code: 'unauthorized_context', status: 401 })
    expect(renews).toBe(0)
    expect(server.calls).toHaveLength(1)
    expect(errors).toEqual(['unauthorized_context'])
  })

  it('reports a 403 identity_verification_failed to the error event without a repeat', async () => {
    const { server, client, errors } = setup({ get: async () => 'bad' })
    server.handler = () => ({ status: 403, body: { code: 'identity_verification_failed' } })
    const result = await client.sync()
    expect(result).toMatchObject({ kind: 'failed', code: 'identity_verification_failed', status: 403 })
    expect(server.calls).toHaveLength(1)
    expect(errors).toEqual(['identity_verification_failed'])
  })

  it('sends the device secret header when the device has one', async () => {
    const clock = new FakeClock()
    const server = new FakeServer()
    const ports = clock.ports({ fetch: server.fetch })
    const http = createHttp({ baseUrl: BASE, ports })
    const client = createBundleClient({ http, ports, deviceId: () => DEVICE, deviceSecret: () => 's3cret', facts: () => ({ platform: 'android' }) })
    server.handler = () => ({ status: 200, body: bundleBody() })
    await client.sync()
    expect(server.calls[0].headers['X-In-App-Device-Secret']).toBe('s3cret')
    expect(server.calls[0].url).not.toContain('s3cret')
  })

  it('tracks the server clock from server_time', async () => {
    const { server, client, clock } = setup()
    server.handler = () => ({ status: 200, body: bundleBody() })
    await client.sync()
    expect(client.serverOffsetMs()).toBe(10_000)
    expect(client.serverNow()).toBe(clock.nowMs + 10_000)
  })
})

describe('parseBundle', () => {
  it('gives every field a safe default and rejects a body that is not a bundle', () => {
    const b = parseBundle({ campaigns: [{ id: 'x' }] })
    expect(b.settings).toEqual({ paused: false, min_interval_seconds: 30, daily_cap: null })
    expect(b.campaigns[0]).toMatchObject({ id: 'x', priority: 'normal', control: false, triggers: [], asset_urls: [], variant: '', state: null, conversion: null })
    expect(b.grants).toEqual([])
    expect(() => parseBundle({})).toThrow(CoreError)
    expect(() => parseBundle(null)).toThrow(CoreError)
  })
})

describe('http single renewal (INB-17.6, IAM-12.7)', () => {
  it('three concurrent calls with an expired token cause one renewal and three repeats', async () => {
    const clock = new FakeClock()
    const server = new FakeServer()
    let renews = 0
    let release!: (t: string) => void
    const renewal = new Promise<string>((resolve) => (release = resolve))
    const http = createHttp({
      baseUrl: BASE,
      ports: clock.ports({ fetch: server.fetch }),
      tokenSource: {
        get: async () => 'old',
        renew: () => {
          renews += 1
          return renewal
        },
      },
    })
    server.handler = (call) => (call.headers['X-Identity-Token'] === 'new' ? { status: 200, body: { ok: true } } : { status: 401, body: { code: 'identity_token_expired' } })
    const all = Promise.all([http.request({ method: 'GET', path: '/a' }), http.request({ method: 'GET', path: '/b' }), http.request({ method: 'GET', path: '/c' })])
    await flushPromises()
    release('new')
    const results = await all
    expect(results.map((r) => r.status)).toEqual([200, 200, 200])
    expect(renews).toBe(1)
    expect(server.calls.filter((c) => c.headers['X-Identity-Token'] === 'new')).toHaveLength(3)
  })

  it('rejects without a loop when there is no renew, with a typed error and no interface text', async () => {
    const clock = new FakeClock()
    const server = new FakeServer()
    const http = createHttp({ baseUrl: BASE, ports: clock.ports({ fetch: server.fetch }), tokenSource: { get: async () => 'old' } })
    server.handler = () => ({ status: 401, body: { code: 'identity_token_expired', error: 'Texto da interface' } })
    const err = await http.request({ method: 'GET', path: '/a' }).catch((e) => e)
    expect(err).toBeInstanceOf(CoreError)
    expect(err.code).toBe('identity_token_expired')
    expect(err.status).toBe(401)
    expect(err.message).toBe('identity_token_expired')
    expect(server.calls).toHaveLength(1)
  })

  it.each([
    [401, 'unauthorized_context'],
    [403, 'identity_verification_failed'],
    [404, 'message_not_found'],
    [429, 'rate_limited'],
    [503, 'identity_verification_unavailable'],
  ])('answers %i with a typed error carrying the code', async (status, code) => {
    const clock = new FakeClock()
    const server = new FakeServer()
    const http = createHttp({ baseUrl: BASE, ports: clock.ports({ fetch: server.fetch }) })
    server.handler = () => ({ status, body: { code } })
    const err = await http.request({ method: 'GET', path: '/a' }).catch((e) => e)
    expect(err).toMatchObject({ code, status })
  })

  it('answers a dead network with network_error and status 0', async () => {
    const clock = new FakeClock()
    const server = new FakeServer()
    const http = createHttp({ baseUrl: BASE, ports: clock.ports({ fetch: server.fetch }) })
    server.handler = () => ({ status: -1 })
    const err = await http.request({ method: 'GET', path: '/a' }).catch((e) => e)
    expect(err).toMatchObject({ code: 'network_error', status: 0 })
  })
})
