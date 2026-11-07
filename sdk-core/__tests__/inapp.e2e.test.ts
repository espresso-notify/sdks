// feature: inapp.api
// feature: inapp.bundle-sync
// feature: inapp.events
//
// The engine end to end against a fake server of the set and the events (IAM-12, IAM-13, IAM-18): fetch, preload, trigger, show, click, dismiss, send the batch,
// go offline, come back. The host here is the smallest one that behaves like a frame: it reports the message displayed and then the button or the dismissal
// the test asks for. The real web host (jsdom) and the real React Native host (fake WebView) run the same flow in `sdk-web/__tests__/inapp/e2e.test.ts` and
// `sdk/__tests__/inapp-e2e.test.ts`.
import { createHttp } from '../src/http'
import { IDENTITY_TOKEN_EXPIRED } from '../src/identity'
import { createMemoryStorage } from '../src/storage'
import { InAppEnv, createInAppController } from '../src/inapp/controller'
import { createResourceLoader } from '../src/inapp/loader'
import type { LifecycleHandlers } from '../src/session'
import type { DeviceFacts } from '../src/inapp/types'
import type { ShowRequest } from '../src/inapp-render/hostkit'
import { FakeClock, FakeServer, flushPromises } from './helpers/fakes'
import { bundle as makeBundle, doc as makeDoc, item as makeItem } from './helpers/inapp'

const BASE = 'https://api.example.test'
const DEVICE = '22222222-2222-4222-8222-222222222222'
const SECRET = 'device-secret-0123456789abcdefghijklmnopqrstuvwxyz'

const DOCUMENT = makeDoc({
  blocks: [
    { id: 't1', type: 'title', text: 'Welcome' },
    { id: 'b1', type: 'button', label: 'Go', action: { type: 'custom', name: 'go' } },
    { id: 'b2', type: 'button', label: 'More', action: { type: 'open_url', url: 'https://example.com/more' } },
  ],
  data: { campaign: 'welcome' },
})
const BUILT = makeItem('11111111-1111-4111-8111-111111111111', { triggers: [{ type: 'session_start' }], controls: { frequency: { mode: 'every_trigger' } } }, DOCUMENT)

interface World {
  clock: FakeClock
  server: FakeServer
  shown: ShowRequest[]
  hidden: { count: number }
  lifecycle: { handlers: LifecycleHandlers | null }
  fetched: string[]
  controller: ReturnType<typeof createInAppController>
  events: Array<{ batch: number; id: string; type: string; button_id?: string; reason?: string; grant_id?: string }>
  batches: number[]
  down: { value: boolean }
  settle(): Promise<void>
  display(): Promise<void>
}

function world(options: { startAt?: number; storage?: ReturnType<typeof createMemoryStorage>; tokenSource?: { get(): Promise<string | null>; renew(): Promise<string> } } = {}): World {
  const clock = new FakeClock(options.startAt)
  const server = new FakeServer()
  const ports = clock.ports({ fetch: server.fetch })
  const shown: ShowRequest[] = []
  const hidden = { count: 0 }
  const lifecycle: World['lifecycle'] = { handlers: null }
  const fetched: string[] = []
  const events: World['events'] = []
  const batches: number[] = []
  const down = { value: false }
  const seen = new Set<string>()
  const facts: DeviceFacts = { platform: 'ios', appVersion: '2.0.0', locale: 'en-US', permission: 'default' }
  const env: InAppEnv = {
    ports,
    http: createHttp({ baseUrl: BASE, ports, headers: () => ({ Authorization: 'Bearer pk_test_1' }), tokenSource: options.tokenSource }),
    projectKey: 'pk_test_1',
    storage: options.storage || createMemoryStorage(),
    loader: createResourceLoader(async (url) => {
      fetched.push(url)
      if (url !== BUILT.item.content_url) return { status: 404, contentType: null, bytes: new Uint8Array() }
      return { status: 200, contentType: 'application/json', bytes: new Uint8Array(Array.from(BUILT.text).map((c) => c.charCodeAt(0))) }
    }),
    sessionRule: { kind: 'app', outOfFocusMs: 30_000 },
    lifecycle: (handlers) => {
      lifecycle.handlers = handlers
      return () => undefined
    },
    facts: () => facts,
    device: { id: () => DEVICE, secret: () => SECRET },
    externalId: () => null,
    show: (request) => shown.push(request),
    hide: () => {
      hidden.count += 1
    },
    actions: { openUrl: async () => undefined, setAttribute: async () => undefined },
  }
  const controller = createInAppController(env)
  server.handler = (call) => {
    if (down.value) return { status: -1 }
    if (call.path === '/v1/in-app/bundle') {
      if (call.headers['If-None-Match'] === 'W/"v1"') return { status: 304 }
      return { status: 200, body: makeBundle([BUILT.item]), headers: { ETag: 'W/"v1"' } }
    }
    if (call.path === '/v1/in-app/events') {
      const list = call.body.events as Array<{ id: string; type: string; button_id?: string; reason?: string; grant_id?: string }>
      batches.push(list.length)
      const accepted: Array<{ id: string; reason: string }> = []
      const duplicates: Array<{ id: string; reason: string }> = []
      for (const e of list) {
        if (seen.has(e.id)) duplicates.push({ id: e.id, reason: 'duplicate' })
        else {
          seen.add(e.id)
          accepted.push({ id: e.id, reason: 'accepted' })
          events.push({ batch: batches.length, id: e.id, type: e.type, button_id: e.button_id, reason: e.reason, grant_id: e.grant_id })
        }
      }
      return { status: 202, body: { accepted, duplicates, rejected: [] } }
    }
    return { status: 404, body: {} }
  }
  const settle = async (): Promise<void> => {
    await flushPromises(150)
  }
  // The frame says it is ready: the impression is recorded.
  const display = async (): Promise<void> => {
    await settle()
    controller.control.sink.reportDisplayed()
    await settle()
  }
  return { clock, server, shown, hidden, lifecycle, fetched, controller, events, batches, down, settle, display }
}

describe('the whole flow against a fake server (IAM-12, IAM-13)', () => {
  it('fetches the set, preloads the document, shows it, takes the click on b1 and the dismissal by action, and sends one batch of three events', async () => {
    const w = world()
    await w.controller.start()
    await w.display()
    // fetch and preload
    const bundleCalls = w.server.calls.filter((c) => c.path === '/v1/in-app/bundle')
    expect(bundleCalls).toHaveLength(1)
    expect(bundleCalls[0].headers['X-In-App-Device-Secret']).toBe(SECRET)
    expect(w.fetched).toEqual([BUILT.item.content_url])
    // trigger and show
    expect(w.shown).toHaveLength(1)
    expect(w.shown[0].content.blocks[0].text).toBe('Welcome')
    // click and dismissal
    const clicks: Array<{ button_id: string; action: string; name?: string }> = []
    w.controller.on('click', (e) => clicks.push({ button_id: e.button_id, action: e.action, name: e.name }))
    w.controller.control.sink.runButton('b1')
    await w.settle()
    expect(clicks).toEqual([{ button_id: 'b1', action: 'custom', name: 'go' }])
    expect(w.hidden.count).toBeGreaterThan(0)
    // the batch leaves after the flush interval, with unique ids
    expect(w.server.calls.filter((c) => c.path === '/v1/in-app/events')).toHaveLength(0)
    await w.clock.advance(31_000)
    await w.settle()
    const posts = w.server.calls.filter((c) => c.path === '/v1/in-app/events')
    expect(posts).toHaveLength(1)
    expect(posts[0].headers['X-Device-Id']).toBe(DEVICE)
    expect(w.batches).toEqual([3])
    expect(w.events.map((e) => e.type)).toEqual(['impression', 'click', 'dismiss'])
    expect(new Set(w.events.map((e) => e.id)).size).toBe(3)
    expect(w.events[1].button_id).toBe('b1')
    expect(w.events[2].reason).toBe('action')
  })

  it('sends the same batch again after a lost answer and the server counts each event once (idempotent)', async () => {
    const w = world()
    await w.controller.start()
    await w.display()
    w.controller.control.sink.runButton('b1')
    await w.settle()
    // The server takes the batch and its answer is lost: the first POST is recorded, then the network fails once.
    const original = w.server.handler
    let lost = false
    w.server.handler = (call, index) => {
      const reply = original(call, index) as { status: number }
      if (call.path === '/v1/in-app/events' && !lost) {
        lost = true
        return { status: -1 }
      }
      return reply
    }
    await w.clock.advance(31_000)
    await w.settle()
    expect(w.events).toHaveLength(3) // the server recorded the first batch before the answer was lost
    await w.clock.advance(10_000) // the backoff
    await w.settle()
    const posts = w.server.calls.filter((c) => c.path === '/v1/in-app/events')
    expect(posts.length).toBeGreaterThanOrEqual(2)
    expect(posts[1].body.events.map((e: { id: string }) => e.id)).toEqual(posts[0].body.events.map((e: { id: string }) => e.id))
    expect(w.events).toHaveLength(3) // still three, not six
    await w.clock.advance(60_000)
    await w.settle()
    expect(w.server.calls.filter((c) => c.path === '/v1/in-app/events')).toHaveLength(posts.length) // the queue is empty: nothing more is sent
  })
})

describe('offline on the second open (IAM-12.3)', () => {
  it('shows the cached message with the server down, keeps the events, and sends them when the network is back', async () => {
    const storage = createMemoryStorage()
    const first = world({ storage })
    await first.controller.start()
    await first.display()
    first.controller.control.sink.runButton('b1')
    await first.settle()
    await first.clock.advance(31_000)
    await first.settle()
    first.controller.control.destroy()

    // The app is opened again ten minutes later.
    const second = world({ storage, startAt: Date.parse('2026-11-04T12:10:00Z') })
    second.down.value = true
    await second.controller.start()
    await second.display()
    expect(second.shown).toHaveLength(1)
    expect(second.shown[0].content.blocks[0].text).toBe('Welcome')
    second.controller.control.sink.runButton('b1')
    await second.settle()
    await second.clock.advance(31_000)
    await second.settle()
    expect(second.events).toHaveLength(0) // nothing reached the server
    second.down.value = false
    second.lifecycle.handlers!.online()
    await second.settle()
    await second.clock.advance(5_000)
    await second.settle()
    expect(second.events.map((e) => e.type)).toEqual(['impression', 'click', 'dismiss'])
  })
})

describe('an expired identity token during the sync (IAM-12.7)', () => {
  it('renews it once, repeats the call once and shows the message', async () => {
    let renewals = 0
    const tokens = { current: 'token-old' }
    const w = world({
      tokenSource: {
        get: async () => tokens.current,
        renew: async () => {
          renewals += 1
          tokens.current = 'token-new'
          return 'token-new'
        },
      },
    })
    const original = w.server.handler
    w.server.handler = (call, index) => {
      if (call.path === '/v1/in-app/bundle' && call.headers['X-Identity-Token'] === 'token-old') return { status: 401, body: { code: IDENTITY_TOKEN_EXPIRED } }
      return original(call, index)
    }
    await w.controller.start()
    await w.display()
    const bundleCalls = w.server.calls.filter((c) => c.path === '/v1/in-app/bundle')
    expect(bundleCalls.map((c) => c.headers['X-Identity-Token'])).toEqual(['token-old', 'token-new'])
    expect(renewals).toBe(1)
    expect(w.shown).toHaveLength(1)
  })
})
