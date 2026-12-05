// feature: inapp.api
// feature: inapp.bundle-sync
// feature: inapp.device-secret
// feature: inapp.events
import { createHttp } from '../src/http'
import { createMemoryStorage } from '../src/storage'
import { INAPP_API_METHODS, InAppEnv, createInAppController } from '../src/inapp/controller'
import { createResourceLoader, base64Encode, utf8Decode } from '../src/inapp/loader'
import type { DeviceFacts } from '../src/inapp/types'
import type { ShowRequest } from '../src/inapp-render/hostkit'
import { sha256Hex } from '../src/sha256'
import { FakeClock, FakeServer, flushPromises } from './helpers/fakes'
import { bundle as makeBundle, doc as makeDoc, item as makeItem } from './helpers/inapp'

const BASE = 'https://api.example.test'
const DEVICE = '11111111-1111-4111-8111-111111111111'
const SECRET = 'device-secret-value-that-is-long-enough-0123456789'

function setup(opts: { autoStart?: boolean; externalId?: () => string | null; storage?: ReturnType<typeof createMemoryStorage>; secret?: string | undefined } = {}) {
  const clock = new FakeClock()
  const server = new FakeServer()
  const ports = clock.ports({ fetch: server.fetch })
  const built = makeItem('c1', { triggers: [{ type: 'session_start' }, { type: 'custom_event', name: 'cart_viewed' }, { type: 'screen_view', screen: 'Cart' }] }, makeDoc())
  const second = makeItem('c2', { triggers: [{ type: 'custom_event', name: 'checkout', filters: [{ property: 'total', op: 'gt', value: 5 }] }] }, makeDoc({ blocks: [{ id: 'b1', type: 'title', text: 'second' }, { id: 'b2', type: 'button', label: 'Ok', action: { type: 'dismiss' } }] }))
  const texts: Record<string, string> = { [built.item.content_url]: built.text, [second.item.content_url]: second.text }
  const shown: ShowRequest[] = []
  let hides = 0
  const facts: DeviceFacts = { platform: 'web', appVersion: '2.0.0', locale: 'pt-BR', permission: 'default' }
  const env: InAppEnv = {
    ports,
    http: createHttp({ baseUrl: BASE, ports, headers: () => ({ Authorization: 'Bearer pk_test_1' }) }),
    projectKey: 'pk_test_1',
    storage: opts.storage || createMemoryStorage(),
    loader: createResourceLoader(async (url) => {
      const text = texts[url]
      if (text === undefined) return { status: 404, contentType: null, bytes: new Uint8Array() }
      return { status: 200, contentType: 'application/json', bytes: new Uint8Array(Array.from(text).map((c) => c.charCodeAt(0))) }
    }),
    sessionRule: { kind: 'web', inactivityMs: 30 * 60_000 },
    facts: () => facts,
    device: { id: () => DEVICE, secret: () => ('secret' in opts ? opts.secret : SECRET) },
    externalId: opts.externalId || (() => null),
    show: (request) => shown.push(request),
    hide: () => {
      hides += 1
    },
    actions: { openUrl: async () => undefined, setAttribute: async () => undefined },
    autoStart: opts.autoStart,
  }
  const controller = createInAppController(env)
  server.handler = (call) => {
    if (call.path === '/v1/in-app/bundle') return { status: 200, body: makeBundle([built.item, second.item]), headers: { ETag: 'W/"v1"' } }
    if (call.path === '/v1/in-app/events') return { status: 202, body: { accepted: (call.body.events as any[]).map((e) => ({ id: e.id, reason: 'accepted' })), duplicates: [], rejected: [] } }
    return { status: 404, body: {} }
  }
  const settle = async (): Promise<void> => {
    await flushPromises(120)
  }
  return { clock, server, controller, shown, env, facts, built, texts, settle, hides: () => hides }
}

describe('the in-app controller: public API (IAM-18.1)', () => {
  it('has the sixteen methods of the spec, and only those, with the control kept apart', () => {
    const { controller } = setup()
    expect([...INAPP_API_METHODS]).toEqual(['start', 'pause', 'resume', 'setEnabled', 'screen', 'track', 'setContext', 'refresh', 'explain', 'onBeforeDisplay', 'on', 'registerRenderer', 'dismissCurrent', 'notifyReady', 'suppressUntil', 'clear'])
    for (const name of INAPP_API_METHODS) expect(typeof (controller as any)[name]).toBe('function')
    expect(Object.keys(controller).sort()).toEqual([...INAPP_API_METHODS].sort())
    expect(typeof controller.control.sink.dismiss).toBe('function')
  })
})

describe('start, sync and the device secret (IAM-12, IAM-19.9)', () => {
  it('syncs the bundle with the device id and the secret in headers, never in the URL, and shows the session_start message', async () => {
    const { controller, server, shown, settle } = setup()
    await controller.start()
    await settle()
    const call = server.calls.find((c) => c.path === '/v1/in-app/bundle')!
    expect(call.headers['X-Device-Id']).toBe(DEVICE)
    expect(call.headers['X-In-App-Device-Secret']).toBe(SECRET)
    expect(call.url).not.toContain(DEVICE)
    expect(call.url).not.toContain(SECRET)
    expect(call.query).toEqual({ platform: 'web', app_version: '2.0.0', locale: 'pt-BR' })
    expect(shown).toHaveLength(1)
    expect(shown[0].content.blocks[0].text).toBe('t1')
    expect(shown[0].device.platform).toBe('web')
  })

  it('sends the secret with the events too, and the request body never carries it', async () => {
    const { controller, server, settle, clock } = setup()
    await controller.start()
    await settle()
    controller.control.sink.reportDisplayed()
    await settle()
    await clock.advance(31_000)
    await settle()
    const events = server.calls.filter((c) => c.path === '/v1/in-app/events')
    expect(events).toHaveLength(1)
    expect(events[0].headers['X-Device-Id']).toBe(DEVICE)
    expect(events[0].headers['X-In-App-Device-Secret']).toBe(SECRET)
    expect(JSON.stringify(events[0].body)).not.toContain(SECRET)
    expect(events[0].body.events.map((e: any) => e.type)).toEqual(['impression'])
  })

  it('without a secret (lost, or a device that never registered) the header is omitted and the campaigns still work', async () => {
    const { controller, server, shown, settle } = setup({ secret: undefined })
    await controller.start()
    await settle()
    const call = server.calls.find((c) => c.path === '/v1/in-app/bundle')!
    expect(Object.keys(call.headers)).not.toContain('X-In-App-Device-Secret')
    expect(shown).toHaveLength(1)
  })

  it('autoStart:false makes no call and shows nothing until start()', async () => {
    const { controller, server, shown, settle } = setup({ autoStart: false })
    controller.screen('Cart')
    controller.track('cart_viewed')
    await settle()
    expect(server.calls).toHaveLength(0)
    expect(shown).toHaveLength(0)
    expect(controller.control.started()).toBe(false)
    await controller.start()
    await settle()
    expect(server.calls.some((c) => c.path === '/v1/in-app/bundle')).toBe(true)
    expect(shown).toHaveLength(1)
  })

  it('setEnabled(false) stops every call and keeps no event; setEnabled(true) goes on', async () => {
    const { controller, server, settle, clock } = setup()
    await controller.start()
    await settle()
    controller.control.sink.reportDisplayed()
    await controller.setEnabled(false)
    const callsBefore = server.calls.length
    await clock.advance(120_000)
    controller.track('cart_viewed')
    await controller.refresh()
    await settle()
    expect(server.calls).toHaveLength(callsBefore)
    await controller.setEnabled(true)
    await settle()
    expect(server.calls.length).toBeGreaterThan(callsBefore)
  })
})

describe('feeding the engine (IAM-18.2, IAM-13.1)', () => {
  it('track() fires custom_event triggers over the properties of that call and screen() fires screen_view', async () => {
    const { controller, shown, settle, clock } = setup()
    await controller.start()
    await settle()
    controller.control.sink.reportDisplayed()
    controller.control.sink.dismiss('close_button')
    expect(shown).toHaveLength(1)
    await clock.advance(31_000)
    // Frequency "once" (default): the message that was shown is not shown again by another trigger.
    controller.track('cart_viewed', { total: 10 })
    controller.screen('Cart')
    await settle()
    expect(shown).toHaveLength(1)
    expect(controller.explain('c1')).toBe('frequency')
    // The filter reads the properties of that one call: 3 does not pass "total > 5", 9 does, with no second call by the app.
    controller.track('checkout', { total: 3 })
    await settle()
    expect(shown).toHaveLength(1)
    controller.track('checkout', { total: 9 })
    await clock.advance(1_000)
    await settle()
    expect(shown).toHaveLength(2)
    expect(shown[1].content.blocks[0].text).toBe('second')
  })

  it('setContext() values reach the request the host receives', async () => {
    const { controller, shown, settle } = setup()
    controller.setContext({ name: 'Ana' })
    await controller.start()
    await settle()
    expect(shown[0].variables).toEqual({ name: 'Ana' })
  })

  it('a registered renderer is read through the control, and its remover clears it', () => {
    const { controller } = setup()
    const renderer = jest.fn()
    const off = controller.registerRenderer(renderer)
    expect(controller.control.renderer()).toBe(renderer)
    off()
    expect(controller.control.renderer()).toBeNull()
  })
})

describe('identity: logout erases the person, the anonymous cache stays (IAM-12.5, IAM-12.10, IAM-18.5)', () => {
  it('a person who left leaves no cached bundle; the anonymous cache still serves the offline start', async () => {
    const storage = createMemoryStorage()
    let who: string | null = null
    const first = setup({ storage, externalId: () => who })
    await first.controller.start()
    await first.settle()
    who = 'user-1'
    await first.controller.control.identityChanged('user-1')
    await first.settle()
    // The bundle call after the change carries the same device id.
    const last = first.server.calls.filter((c) => c.path === '/v1/in-app/bundle').pop()!
    expect(last.headers['X-Device-Id']).toBe(DEVICE)
    who = null
    await first.controller.control.identityChanged(null)
    await first.settle()
    first.controller.control.destroy()

    // A new run, offline: the person's cache is gone, the anonymous one remains.
    const offlineUser = setup({ storage, externalId: () => 'user-1' })
    offlineUser.server.handler = () => ({ status: -1 })
    await offlineUser.controller.start()
    await offlineUser.settle()
    expect(offlineUser.shown).toHaveLength(0)
    offlineUser.controller.control.destroy()

    const offlineAnon = setup({ storage, externalId: () => null })
    offlineAnon.server.handler = () => ({ status: -1 })
    await offlineAnon.controller.start()
    await offlineAnon.settle()
    expect(offlineAnon.shown).toHaveLength(1)
  })

  it('clear() erases the anonymous cache as well', async () => {
    const storage = createMemoryStorage()
    const first = setup({ storage })
    await first.controller.start()
    await first.settle()
    await first.controller.clear()
    const offline = setup({ storage })
    offline.server.handler = () => ({ status: -1 })
    await offline.controller.start()
    await offline.settle()
    expect(offline.shown).toHaveLength(0)
  })
})

describe('identity after a restart: what an earlier run left is erased (IAM-12.5)', () => {
  const people = async (storage: ReturnType<typeof createMemoryStorage>, projectNs: string) => Object.keys(JSON.parse((await storage.get(projectNs + '.index')) || '{"partitions":{}}').partitions).filter((p) => p !== 'anon')
  const ns = 'esp.inapp.' + sha256Hex('pk_test_1').slice(0, 12)

  async function firstRunAsUser1(): Promise<ReturnType<typeof createMemoryStorage>> {
    const storage = createMemoryStorage()
    const run = setup({ storage, externalId: () => 'user-1' })
    await run.controller.start()
    await run.settle()
    run.controller.control.destroy()
    expect(await people(storage, ns)).toHaveLength(1)
    return storage
  }

  it.each([null, 'user-2'])('with no engine, identityChanged(%s) leaves nothing of user-1', async (next) => {
    const storage = await firstRunAsUser1()
    const run = setup({ storage })
    await run.controller.control.identityChanged(next)
    expect(await people(storage, ns)).toEqual([])
    run.controller.control.destroy()
  })

  it.each([null, 'user-2'])('with an anonymous engine, identityChanged(%s) leaves nothing of user-1', async (next) => {
    const storage = await firstRunAsUser1()
    let who: string | null = null
    const run = setup({ storage, externalId: () => who })
    await run.controller.start()
    await run.settle()
    who = next
    await run.controller.control.identityChanged(next)
    await run.settle()
    expect(await people(storage, ns)).toHaveLength(next ? 1 : 0)
    expect(await storage.get(`${ns}.p.u${sha256Hex('user-1').slice(0, 16)}.bundle`)).toBeNull()
    run.controller.control.destroy()
  })

  it('the person of the earlier run keeps their cache when they are identified again', async () => {
    const storage = await firstRunAsUser1()
    const run = setup({ storage })
    await run.controller.control.identityChanged('user-1')
    expect(await people(storage, ns)).toHaveLength(1)
    run.controller.control.destroy()
  })
})

describe('the resource loader helpers', () => {
  it('encodes base64 and decodes UTF-8 correctly', () => {
    expect(base64Encode(new Uint8Array([102, 111, 111, 98, 97]))).toBe('Zm9vYmE=')
    expect(utf8Decode(new Uint8Array([0xc3, 0xa9, 0xe2, 0x82, 0xac, 0xf0, 0x9f, 0x98, 0x80]))).toBe('é€😀')
  })

  it('turns an image into a data: address and refuses a type that is not an image', async () => {
    const loader = createResourceLoader(async (url) => (url.endsWith('.svg') ? { status: 200, contentType: 'image/svg+xml', bytes: new Uint8Array([1]) } : { status: 200, contentType: 'image/png; charset=binary', bytes: new Uint8Array([102, 111, 111]) }))
    expect(await loader.loadImage('https://x/a.png')).toEqual({ data: 'data:image/png;base64,Zm9v', bytes: 3 })
    await expect(loader.loadImage('https://x/a.svg')).rejects.toThrow('image_type')
  })

  it('a non-200 is an error and the text carries its byte length', async () => {
    const loader = createResourceLoader(async (url) => (url.endsWith('404') ? { status: 404, contentType: null, bytes: new Uint8Array() } : { status: 200, contentType: null, bytes: new Uint8Array([0xc3, 0xa9]) }))
    await expect(loader.loadText('https://x/404')).rejects.toThrow('http_404')
    expect(await loader.loadText('https://x/ok')).toEqual({ text: 'é', bytes: 2 })
  })
})
