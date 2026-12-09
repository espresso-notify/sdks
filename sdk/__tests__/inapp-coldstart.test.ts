/**
 * @jest-environment node
 */
// feature: identity.identify
// feature: identity.logout
//
// The in-app messages of a person do not outlive them across a cold start (IAM-12.5): user A's bundle, state and queued events are erased by the next
// identify, register or logout of a new process, whether its in-app engine never started, started anonymous or started after the identify. The real client
// and engine run against fakes of react-native, expo-notifications and the transport; the tests read the keys left in the storage.
import { createHash } from 'crypto'

export {}

const sha = (text: string) => createHash('sha256').update(text).digest('hex')
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

interface Campaign {
  id: string
  triggers: unknown[]
  blocks?: unknown[]
  kit?: Record<string, unknown>
}

const OK = { id: 'b-ok', type: 'button', label: 'Got it', action: { type: 'dismiss' } }

function build(campaigns: Campaign[]) {
  const texts: Record<string, string> = {}
  const items = campaigns.map((c, i) => {
    const doc = { schema: 1, format: 'modal', dismiss: { mode: 'dismissible', backdrop: true }, blocks: c.blocks ?? [{ id: 't', type: 'title', text: 'Hello ' + c.id }, OK], data: {} }
    const text = JSON.stringify(doc)
    const hash = sha(text)
    texts[`https://cdn.example.test/${hash}.json`] = text
    return { id: c.id, version: i + 1, content_hash: hash, content_url: `https://cdn.example.test/${hash}.json`, asset_urls: [], assets: {}, kit: c.kit ?? {}, triggers: c.triggers, targeting: {}, controls: { frequency: { mode: 'every_trigger' } }, priority: 'normal', variant: '', control: false, state: null, conversion: null }
  })
  return { items, texts }
}

class FakeStore {
  readonly map = new Map<string, string>()
  async getItem(key: string) {
    return this.map.get(key) ?? null
  }
  async setItem(key: string, value: string) {
    this.map.set(key, value)
  }
  async removeItem(key: string) {
    this.map.delete(key)
  }
}

interface Booted {
  client: any
  calls: Array<{ path: string; method: string; body: any }>
  bundleCalls(): number
  linking: { openURL: jest.Mock; openSettings: jest.Mock }
  permission: { status: string; request: jest.Mock }
  adapter: { open(info: any): void; received(): void }
  appState: { fire(state: string): void }
  shown(): any
}

function boot(campaigns: Campaign[], options: { permission?: string; locale?: string; platform?: 'ios' | 'android'; store?: FakeStore; eventsDown?: boolean; down?: string[]; expo?: { respond?: (response: any) => void } } = {}): Booted {
  jest.resetModules()
  const linking = { openURL: jest.fn(async () => undefined), openSettings: jest.fn(async () => undefined) }
  const state = { listener: null as null | ((s: string) => void) }
  const permission = { status: options.permission ?? 'undetermined', request: jest.fn() }
  permission.request.mockImplementation(async () => {
    permission.status = 'granted'
    return { status: 'granted' }
  })
  jest.doMock(
    'react-native',
    () => ({
      Platform: { OS: options.platform ?? 'ios', Version: 17 },
      AppState: { currentState: 'active', addEventListener: (_: string, fn: (s: string) => void) => ((state.listener = fn), { remove: () => undefined }) },
      Linking: linking,
    }),
    { virtual: true },
  )
  jest.doMock(
    'expo-notifications',
    () => ({
      getPermissionsAsync: async () => ({ status: permission.status, granted: permission.status === 'granted' }),
      requestPermissionsAsync: (...args: any[]) => permission.request(...args),
      addNotificationResponseReceivedListener: (cb: (response: any) => void) => {
        if (options.expo) options.expo.respond = cb
        return { remove: () => undefined }
      },
      addNotificationReceivedListener: () => ({ remove: () => undefined }),
      getLastNotificationResponseAsync: async () => null,
    }),
    { virtual: true },
  )
  jest.doMock('expo-localization', () => ({ getLocales: () => [{ languageTag: options.locale ?? 'pt-BR' }], getCalendars: () => [] }), { virtual: true })
  const sdk = require('../src/index')
  const { items, texts } = build(campaigns)
  const calls: Booted['calls'] = []
  const transport = {
    request: jest.fn(async (path: string, init: any = {}) => {
      const body = init.body ? JSON.parse(init.body) : undefined
      calls.push({ path: path.split('?')[0], method: init.method ?? 'GET', body })
      if (options.down?.includes(path)) throw new Error('offline')
      if (path.indexOf('/v1/in-app/bundle') === 0) return { version: 'v1', server_time: new Date(Date.now()).toISOString(), settings: { paused: false, min_interval_seconds: 0, daily_cap: null }, campaigns: items, grants: [] }
      if (path.indexOf('/v1/in-app/events') === 0 && options.eventsDown) throw new Error('offline')
      if (path.indexOf('/v1/in-app/events') === 0) return { accepted: [], duplicates: [], rejected: [] }
      return {}
    }),
  }
  const handlers: { open: (info: any) => void; received: () => void } = { open: () => undefined, received: () => undefined }
  const adapter = {
    onResponse: () => () => undefined,
    onOpened: (cb: (info: any) => void) => ((handlers.open = cb), () => undefined),
    onReceived: (cb: () => void) => ((handlers.received = cb), () => undefined),
    onDismissed: () => () => undefined,
    supportsCategories: () => false,
    setCategories: async () => undefined,
  }
  const store = options.store ?? new FakeStore()
  const client = new sdk.PushClient({
    projectId: 'pk_live_wiring',
    pushToken: 'ExponentPushToken[wiring]',
    platform: options.platform ?? 'ios',
    transport,
    ...(options.expo ? {} : { displayAdapter: adapter }),
    autoTrack: false,
    inApp: { autoStart: false },
    _keyStore: store,
    _queueStore: store,
  })
  ;(global as any).fetch = jest.fn(async (url: string): Promise<any> => {
    const body: string | undefined = texts[url]
    if (body === undefined) return { status: 404, headers: { get: () => null }, text: async () => '', arrayBuffer: async () => new ArrayBuffer(0) }
    return { status: 200, headers: { get: () => 'application/json' }, text: async () => body, arrayBuffer: async () => new Uint8Array(Array.from(body).map((c) => c.charCodeAt(0))).buffer }
  })
  return {
    client,
    calls,
    bundleCalls: () => calls.filter((c) => c.path === '/v1/in-app/bundle').length,
    linking,
    permission,
    adapter: { open: (info) => handlers.open(info), received: () => handlers.received() },
    appState: { fire: (next) => state.listener && state.listener(next) },
    shown: () => client._inApp.hostStore.get(),
  }
}

async function until(cond: () => boolean, ms = 3000): Promise<void> {
  const end = Date.now() + ms
  while (!cond() && Date.now() < end) await sleep(5)
  if (!cond()) throw new Error('condition not reached')
}

afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})


const campaign: Campaign = { id: 'hello', triggers: [{ type: 'session_start' }] }
const ns = 'esp.inapp.' + sha('pk_live_wiring').slice(0, 12)
const partition = (id: string) => 'u' + sha(id).slice(0, 16)
const keysOf = (store: FakeStore, p: string) => [...store.map.keys()].filter((k) => k.startsWith(`${ns}.p.${p}.`) && store.map.get(k))
const TOKEN = 'ExponentPushToken[wiring]'

/** Run 1 of the app: user A identifies, the messages start, an event waits offline; then the process ends. */
async function firstRunAsA(): Promise<FakeStore> {
  const store = new FakeStore()
  const a = boot([campaign], { store, eventsDown: true })
  await a.client.devices.identify({ externalId: 'user-a', name: 'A' }, TOKEN)
  await a.client.inApp.start()
  await until(() => a.shown() !== null)
  a.client.inApp.track('cart_viewed')
  a.client._inApp.api.control.sink.reportDisplayed()
  await sleep(80)
  a.client.destroy()
  await sleep(30)
  return store
}

describe('the in-app data of a previous user after a cold start', () => {
  it('control: a switch inside one process erases A', async () => {
    const shared = new FakeStore()
    const b = boot([campaign], { store: shared, eventsDown: true })
    await b.client.devices.identify({ externalId: 'user-a', name: 'A' }, TOKEN)
    await b.client.inApp.start()
    await until(() => keysOf(shared, partition('user-a')).length > 0)
    await sleep(60)
    await b.client.devices.identify({ externalId: 'user-b', name: 'B' }, TOKEN)
    await sleep(200)
    expect(keysOf(shared, partition('user-a'))).toEqual([])
    b.client.destroy()
  })

  it.each([
    ['identify(B), messages never started', async (c: any) => { await c.devices.identify({ externalId: 'user-b', name: 'B' }, TOKEN) }],
    ['messages started anonymous, then identify(B)', async (c: any) => { await c.inApp.start(); await sleep(60); await c.devices.identify({ externalId: 'user-b', name: 'B' }, TOKEN) }],
    ['identify(B), then messages start', async (c: any) => { await c.devices.identify({ externalId: 'user-b', name: 'B' }, TOKEN); await sleep(30); await c.inApp.start() }],
    ['register({user: B}) after messages started', async (c: any) => { await c.inApp.start(); await sleep(60); await c.devices.register({ user: { externalId: 'user-b', name: 'B' } }) }],
    ['logout: unregister(), messages never started', async (c: any) => { await c.devices.unregister() }],
    ['logout: messages started anonymous, then unregister()', async (c: any) => { await c.inApp.start(); await sleep(60); await c.devices.unregister() }],
  ])('cold start, %s: nothing of A stays', async (_n, act) => {
    const store = await firstRunAsA()
    expect(keysOf(store, partition('user-a')).length).toBeGreaterThan(0)
    const next = boot([campaign], { store, eventsDown: true })
    await act(next.client)
    await sleep(250)
    expect(keysOf(store, partition('user-a'))).toEqual([])
    next.client.destroy()
  })

  it.each([
    ['wipeLocalData', async (c: any) => { await c.wipeLocalData() }],
  ])('control, cold start, %s erases A', async (_n, act) => {
    const store = await firstRunAsA()
    const next = boot([campaign], { store, eventsDown: true })
    await act(next.client)
    await sleep(200)
    expect(keysOf(store, partition('user-a'))).toEqual([])
    next.client.destroy()
  })
})

describe('a sign out whose request fails (it erases on the device first)', () => {
  const UNREGISTER = '/v1/devices/unregister'

  it.each([
    ['messages never started', false],
    ['messages started', true],
  ])('cold start, %s: unregister() rejects and nothing of A stays', async (_n, started) => {
    const store = await firstRunAsA()
    const next = boot([campaign], { store, eventsDown: true, down: [UNREGISTER] })
    if (started) await next.client.inApp.start()
    await expect(next.client.devices.unregister()).rejects.toThrow()
    await sleep(250)
    expect(keysOf(store, partition('user-a'))).toEqual([])
    next.client.destroy()
  })

  it('same process: the client holds no user afterwards, and the retry that works records who left', async () => {
    const shared = new FakeStore()
    const down = [UNREGISTER]
    const b = boot([campaign], { store: shared, eventsDown: true, down })
    await b.client.devices.identify({ externalId: 'user-a', name: 'A' }, TOKEN)
    await b.client.inApp.start()
    await until(() => keysOf(shared, partition('user-a')).length > 0)
    await sleep(60)
    await expect(b.client.devices.unregister()).rejects.toThrow()
    await sleep(250)
    expect(keysOf(shared, partition('user-a'))).toEqual([])
    expect(b.client.devices._currentExternalId()).toBeUndefined()
    const identity = jest.spyOn(b.client.devices, 'recordLifecycle')
    down.length = 0
    await b.client.devices.unregister()
    expect(identity.mock.calls.map((c) => c.slice(0, 3))).toEqual([['identity', 'user-a', '']])
    b.client.destroy()
  })
})

/** Run 1 of the app as A, in a storage that also still holds what an earlier run kept for B. */
async function storeOfAWithB(): Promise<FakeStore> {
  const earlier = new FakeStore()
  const b = boot([campaign], { store: earlier, eventsDown: true })
  await b.client.devices.identify({ externalId: 'user-b', name: 'B' }, TOKEN)
  await b.client.inApp.start()
  await until(() => b.shown() !== null)
  b.client.inApp.track('cart_viewed')
  b.client._inApp.api.control.sink.reportDisplayed()
  await sleep(80)
  b.client.destroy()
  await sleep(30)
  const store = await firstRunAsA()
  const indexKey = `${ns}.index`
  const index = JSON.parse(store.map.get(indexKey)!)
  index.partitions[partition('user-b')] = JSON.parse(earlier.map.get(indexKey)!).partitions[partition('user-b')]
  for (const key of keysOf(earlier, partition('user-b'))) store.map.set(key, earlier.map.get(key)!)
  store.map.set(indexKey, JSON.stringify(index))
  return store
}

describe('a switch of user keeps what the device holds for the user coming in', () => {
  it.each([
    ['identify(B)', false, async (c: any) => { await c.devices.identify({ externalId: 'user-b', name: 'B' }, TOKEN) }],
    ['register({ user: B })', false, async (c: any) => { await c.devices.register({ user: { externalId: 'user-b', name: 'B' } }) }],
    ['identify(B) that fails', true, async (c: any) => { await expect(c.devices.identify({ externalId: 'user-b', name: 'B' }, TOKEN)).rejects.toThrow() }],
  ])('%s: what is stored for B stays and nothing of A does', async (_n, fails, act) => {
    const store = await storeOfAWithB()
    const ofB = keysOf(store, partition('user-b')).sort()
    expect(ofB.length).toBeGreaterThan(0)
    const next = boot([campaign], { store, eventsDown: true, down: fails ? ['/v1/devices/identify'] : [] })
    await act(next.client)
    await sleep(250)
    expect(keysOf(store, partition('user-b')).sort()).toEqual(ofB)
    expect(keysOf(store, partition('user-a'))).toEqual([])
    next.client.destroy()
  })
})
