// feature: inapp.messages
// feature: inapp.events
import { createHttp } from '../src/http'
import { createInAppEventQueue, toWire } from '../src/inapp/eventQueue'
import { createBundleClient } from '../src/inapp/bundleClient'
import { ANON_PARTITION, createInAppStore } from '../src/inapp/store'
import { createMemoryStorage } from '../src/storage'
import { FakeClock, FakeServer, flushPromises } from './helpers/fakes'
import { bundle } from './helpers/inapp'

const BASE = 'https://api.example.test'
const DEVICE = '22222222-2222-4222-8222-222222222222'

function setup(opts: { token?: { current: string | null }; enabled?: boolean } = {}) {
  const clock = new FakeClock()
  const server = new FakeServer()
  const ports = clock.ports({ fetch: server.fetch })
  const tokenSource = opts.token ? { get: async () => opts.token!.current } : undefined
  const http = createHttp({ baseUrl: BASE, ports, headers: () => ({ Authorization: 'Bearer pk_test_1' }), tokenSource })
  const storage = createMemoryStorage()
  const rejected: unknown[][] = []
  const errors: string[] = []
  const queue = createInAppEventQueue({ ports, http, storage, deviceId: () => DEVICE, enabled: opts.enabled, onRejected: (r) => rejected.push(r), onError: (c) => errors.push(c) })
  server.handler = (call) => ({ status: 202, body: { accepted: (call.body.events as any[]).map((e) => ({ id: e.id, reason: 'accepted' })), duplicates: [], rejected: [] } })
  return { clock, server, queue, storage, rejected, errors, http, ports }
}

const impression = (n: number) => ({ type: 'impression' as const, campaignId: 'c' + n, version: 1 })

describe('batches (IAM-11, IAM-12.3)', () => {
  it('sends a batch of 100 whole and the 101st in another batch', async () => {
    const { queue, server, clock } = setup()
    server.handler = () => ({ status: -1 })
    for (let i = 0; i < 101; i++) await queue.record(impression(i))
    await flushPromises(80)
    server.handler = (call) => ({ status: 202, body: { accepted: (call.body.events as any[]).map((e) => ({ id: e.id, reason: 'accepted' })), duplicates: [], rejected: [] } })
    await clock.advance(10 * 60_000)
    const ok = server.calls.filter((c) => c.body && c.body.events).slice(-2)
    expect(ok.map((c) => c.body.events.length)).toEqual([100, 1])
    expect(queue.size()).toBe(0)
  })

  it('sends at 20 events, or 30 seconds after the first', async () => {
    const { queue, server, clock } = setup()
    for (let i = 0; i < 19; i++) await queue.record(impression(i))
    await flushPromises()
    expect(server.calls).toHaveLength(0)
    await clock.advance(30_000)
    expect(server.calls).toHaveLength(1)
    expect(server.calls[0].body.events).toHaveLength(19)
    for (let i = 0; i < 20; i++) await queue.record(impression(100 + i))
    await flushPromises(60)
    expect(server.calls).toHaveLength(2)
  })

  it('posts to /v1/in-app/events with the device and key headers, and the id, type, campaign, version and at of each event', async () => {
    const { queue, server, ports } = setup()
    await queue.record({ type: 'click', campaignId: 'c1', version: 3, variant: 'b', grantId: 'g1', buttonId: 'btn' })
    await queue.flush()
    const call = server.calls[0]
    expect(call.method).toBe('POST')
    expect(call.path).toBe('/v1/in-app/events')
    expect(call.headers['X-Device-Id']).toBe(DEVICE)
    expect(call.headers.Authorization).toBe('Bearer pk_test_1')
    expect(call.body.events).toEqual([{ id: expect.stringMatching(/^[0-9a-f-]{36}$/), type: 'click', campaign_id: 'c1', version: 3, at: new Date(ports.now()).toISOString(), variant: 'b', grant_id: 'g1', button_id: 'btn' }])
  })

  it('keeps the same ids when it resends after a failure (idempotent)', async () => {
    const { queue, server, clock } = setup()
    let fail = 2
    server.handler = (call) => (fail-- > 0 ? { status: 503, body: {} } : { status: 202, body: { accepted: (call.body.events as any[]).map((e) => ({ id: e.id, reason: 'accepted' })), duplicates: [], rejected: [] } })
    await queue.record(impression(1))
    await queue.record({ type: 'dismiss', campaignId: 'c1', version: 1, reason: 'close_button' })
    await queue.flush()
    await clock.advance(2_000)
    await clock.advance(4_000)
    const ids = server.calls.map((c) => c.body.events.map((e: any) => e.id))
    expect(server.calls).toHaveLength(3)
    expect(ids[0]).toEqual(ids[1])
    expect(ids[1]).toEqual(ids[2])
    expect(queue.size()).toBe(0)
  })

  it('offline: keeps the events locally and sends them when the network returns', async () => {
    const { queue, server } = setup()
    server.handler = () => ({ status: -1 })
    await queue.record(impression(1))
    await queue.record(impression(2))
    await queue.flush()
    expect(queue.size()).toBe(2)
    server.handler = (call) => ({ status: 202, body: { accepted: (call.body.events as any[]).map((e) => ({ id: e.id, reason: 'accepted' })), duplicates: [], rejected: [] } })
    await queue.nudge()
    expect(queue.size()).toBe(0)
    expect(server.calls[server.calls.length - 1].body.events).toHaveLength(2)
  })

  it('a 202 with rejected events removes the whole batch and reports only the rejected ones', async () => {
    const { queue, server, rejected } = setup()
    await queue.record(impression(1))
    await queue.record(impression(2))
    server.handler = (call) => ({ status: 202, body: { accepted: [{ id: call.body.events[0].id, reason: 'accepted' }], duplicates: [], rejected: [{ id: call.body.events[1].id, reason: 'campaign_not_found' }] } })
    await queue.flush()
    expect(queue.size()).toBe(0)
    expect(rejected).toEqual([[{ id: expect.any(String), reason: 'campaign_not_found' }]])
    expect(server.calls).toHaveLength(1)
  })

  it('drops a batch the server refuses with 400 and goes on with the next one', async () => {
    const { queue, server, errors } = setup()
    server.handler = (_c, i) => (i === 0 ? { status: 400, body: { code: 'invalid_request' } } : { status: 202, body: { accepted: [], duplicates: [], rejected: [] } })
    for (let i = 0; i < 20; i++) await queue.record(impression(i))
    await flushPromises(80)
    expect(queue.size()).toBe(0)
    expect(errors).toEqual(['invalid_request'])
  })

  it('survives a restart: the events saved by the storage are sent by the next queue', async () => {
    const { queue, server, storage, http, ports } = setup()
    server.handler = () => ({ status: -1 })
    await queue.record(impression(1))
    queue.stop()
    server.handler = (call) => ({ status: 202, body: { accepted: (call.body.events as any[]).map((e) => ({ id: e.id, reason: 'accepted' })), duplicates: [], rejected: [] } })
    const next = createInAppEventQueue({ ports, http, storage, deviceId: () => DEVICE })
    await next.load()
    expect(next.size()).toBe(1)
    await next.flush()
    expect(next.size()).toBe(0)
  })
})

describe('identify after anonymous use (IAM-12.10)', () => {
  it('the next bundle call and events batch carry the token and the same X-Device-Id, and the anonymous cache stays', async () => {
    const token = { current: null as string | null }
    const { server, queue, http, ports } = setup({ token })
    const client = createBundleClient({ http, ports, deviceId: () => DEVICE, facts: () => ({ platform: 'web' }) })
    const store = createInAppStore({ ports, loader: { loadText: async () => ({ text: '', bytes: 0 }), loadImage: async () => ({ data: '', bytes: 0 }) }, projectKey: 'pk_test_1' })
    await store.init()
    server.handler = (call) => (call.path === '/v1/in-app/bundle' ? { status: 200, body: { version: 'v', server_time: '2026-11-04T12:00:00Z', settings: {}, campaigns: [], grants: [] } } : { status: 202, body: { accepted: [], duplicates: [], rejected: [] } })

    await client.sync()
    await queue.record(impression(1))
    await queue.flush()
    await store.saveBundle(ANON_PARTITION, 'anon-etag', bundle([]))
    expect(server.calls.map((c) => c.headers['X-Identity-Token'])).toEqual([undefined, undefined])

    token.current = 'jwt-of-ana'
    await client.sync({ force: true })
    await queue.record(impression(2))
    await queue.flush()
    expect(server.calls.map((c) => c.headers['X-Identity-Token'])).toEqual([undefined, undefined, 'jwt-of-ana', 'jwt-of-ana'])
    expect(new Set(server.calls.map((c) => c.headers['X-Device-Id']))).toEqual(new Set([DEVICE]))
    expect((await store.restore(ANON_PARTITION))?.etag).toBe('anon-etag')
  })
})

describe('conversion (IAM-20.6)', () => {
  const conversion = { event: 'order_completed', window_hours: 24 }
  const exposed = (q: ReturnType<typeof setup>['queue']) => q.record({ type: 'impression', campaignId: 'c1', version: 2, variant: 'a', conversion })
  // the conversions queued and the ones already posted (a timer of 30 s sends the queue while a test moves the clock)
  const conversions = (queue: ReturnType<typeof setup>['queue'], server?: FakeServer) => [
    ...queue.pending().filter((e) => e.type === 'conversion'),
    ...(server ? server.calls.flatMap((c) => (c.body?.events || []).filter((e: any) => e.type === 'conversion')) : []),
  ]

  it('sends one conversion when the event is tracked inside the window after an impression', async () => {
    const { queue, clock } = setup()
    await exposed(queue)
    await clock.advance(23 * 3_600_000)
    await queue.trackBusinessEvent('order_completed')
    expect(conversions(queue)).toEqual([expect.objectContaining({ type: 'conversion', campaign_id: 'c1', version: 2, variant: 'a' })])
  })

  it('counts the window from a control_eligible too', async () => {
    const { queue } = setup()
    await queue.record({ type: 'control_eligible', campaignId: 'c9', version: 1, conversion })
    await queue.trackBusinessEvent('order_completed')
    expect(conversions(queue)).toEqual([expect.objectContaining({ campaign_id: 'c9' })])
  })

  it('does not send one outside the window: 24 hours exactly counts, one millisecond later does not', async () => {
    const a = setup()
    await exposed(a.queue)
    await a.clock.advance(24 * 3_600_000)
    await a.queue.trackBusinessEvent('order_completed')
    expect(conversions(a.queue)).toHaveLength(1)

    const b = setup()
    await exposed(b.queue)
    await b.clock.advance(24 * 3_600_000 + 1)
    await b.queue.trackBusinessEvent('order_completed')
    expect(conversions(b.queue)).toHaveLength(0)
  })

  it('sends one per window: a second tracking is ignored, a new impression opens a new window', async () => {
    const { queue, clock, server } = setup()
    await exposed(queue)
    await queue.trackBusinessEvent('order_completed')
    await queue.trackBusinessEvent('order_completed')
    expect(conversions(queue, server)).toHaveLength(1)
    await clock.advance(3_600_000)
    await exposed(queue)
    await queue.trackBusinessEvent('order_completed')
    expect(conversions(queue, server)).toHaveLength(2)
  })

  it('ignores another event name and a campaign with no conversion rule', async () => {
    const { queue } = setup()
    await exposed(queue)
    await queue.record({ type: 'impression', campaignId: 'plain', version: 1 })
    await queue.trackBusinessEvent('something_else')
    await queue.trackBusinessEvent('order_completed')
    expect(conversions(queue).map((e) => e.campaign_id)).toEqual(['c1'])
  })

  it('remembers the window after a restart', async () => {
    const { queue, storage, http, ports } = setup()
    await exposed(queue)
    queue.stop()
    const next = createInAppEventQueue({ ports, http, storage, deviceId: () => DEVICE })
    await next.load()
    await next.trackBusinessEvent('order_completed')
    expect(next.pending().filter((e) => e.type === 'conversion')).toHaveLength(1)
  })
})

describe('consent and privacy (IAM-12.6, IAM-23.4, IAM-23.5)', () => {
  it('with the module disabled it calls no route, keeps no event and does not even write the storage', async () => {
    const { queue, server, storage, clock } = setup({ enabled: false })
    await queue.record(impression(1))
    await queue.trackBusinessEvent('x')
    await queue.flush()
    await queue.nudge()
    await clock.advance(10 * 60_000)
    expect(server.calls).toHaveLength(0)
    expect(queue.size()).toBe(0)
    expect(await storage.get('events')).toBeNull()
  })

  it('setEnabled(false) stops the sending of what was queued, and setEnabled(true) sends it', async () => {
    const { queue, server, clock } = setup()
    await queue.record(impression(1))
    queue.setEnabled(false)
    await queue.record(impression(2))
    await clock.advance(10 * 60_000)
    expect(server.calls).toHaveLength(0)
    expect(queue.size()).toBe(1)
    queue.setEnabled(true)
    await flushPromises(60)
    expect(server.calls).toHaveLength(1)
    expect(server.calls[0].body.events).toHaveLength(1)
  })

  it('an event carries no resolved text or variable value: the wire keeps only the contract fields', async () => {
    const { queue, server } = setup()
    // @ts-expect-error the input type has no text field
    await queue.record({ type: 'click', campaignId: 'c1', version: 1, buttonId: 'b', text: 'Olá Ana', resolved: { first_name: 'Ana' } })
    await queue.flush()
    const sent = server.calls[0].body.events[0]
    expect(Object.keys(sent).sort()).toEqual(['at', 'button_id', 'campaign_id', 'id', 'type', 'version'])
    expect(JSON.stringify(server.calls[0].body)).not.toContain('Ana')
    expect(Object.keys(toWire({ id: 'i', type: 'impression', campaign_id: 'c', version: 1, at: 'x', extra: 'leak' } as any))).toEqual(['id', 'type', 'campaign_id', 'version', 'at'])
  })

  it('clear erases the queued events and the conversion windows of the person', async () => {
    const { queue, storage } = setup()
    await queue.record({ type: 'impression', campaignId: 'c1', version: 1, conversion: { event: 'e', window_hours: 1 } })
    await queue.clear()
    expect(queue.size()).toBe(0)
    expect(await storage.get('events')).toBeNull()
    expect(await storage.get('exposures')).toBeNull()
  })
})
