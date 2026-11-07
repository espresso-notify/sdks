/**
 * @jest-environment node
 */
// feature: inapp.triggers
// feature: inapp.actions
//
// What the app tells the in-app messages without a call (IAM-18.4, IAM-12.1) and what a button does on a phone (IAM-16.2): the permission of the system,
// the settings of the app, the store, the attribute, the tap on a push and the push received. The real client, engine and executor run against fakes of
// react-native, expo-notifications and the transport; the tests read what the host was given and what the system was asked.
import { createHash } from 'crypto'
import { buttonLabelOverride, presentButton } from '../src/core/inapp/actions'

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
const ALLOW = { id: 'b-allow', type: 'button', label: 'Allow notifications', label_denied: undefined, action: { type: 'request_push_permission' } }
const MORE = { id: 'b-more', type: 'button', label: 'Read more', action: { type: 'open_url', url: 'https://example.com/more' } }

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

function boot(campaigns: Campaign[], options: { permission?: string; locale?: string; platform?: 'ios' | 'android'; expo?: { respond?: (response: any) => void } } = {}): Booted {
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
      if (path.indexOf('/v1/in-app/bundle') === 0) return { version: 'v1', server_time: new Date(Date.now()).toISOString(), settings: { paused: false, min_interval_seconds: 0, daily_cap: null }, campaigns: items, grants: [] }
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
  const store = new FakeStore()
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

const permissionCampaign: Campaign = { id: 'ask', triggers: [{ type: 'session_start' }], blocks: [{ id: 't', type: 'title', text: 'Stay in touch' }, ALLOW, MORE, OK] }

describe('the permission button on a phone (IAM-16.2)', () => {
  it('never asked: the button is drawn and a tap makes the system request, once', async () => {
    const b = boot([permissionCampaign], { permission: 'undetermined' })
    await b.client.inApp.start()
    await until(() => b.shown() !== null)
    expect(b.shown().device.permission).toBe('default')
    expect(presentButton(ALLOW as any, b.shown().device, {}).visible).toBe(true)
    b.client._inApp.api.control.sink.runButton('b-allow')
    await until(() => b.permission.request.mock.calls.length === 1)
    expect(b.linking.openSettings).not.toHaveBeenCalled()
  })

  it('denied: the button says "Abrir ajustes" (in the language of the device) and opens the settings of the app', async () => {
    const b = boot([permissionCampaign], { permission: 'denied', locale: 'pt-BR' })
    await b.client.inApp.start()
    await until(() => b.shown() !== null)
    expect(b.shown().device.permission).toBe('denied')
    expect(buttonLabelOverride(ALLOW as any, b.shown().device)).toBe('Abrir ajustes')
    b.client._inApp.api.control.sink.runButton('b-allow')
    await until(() => b.linking.openSettings.mock.calls.length === 1)
    expect(b.permission.request).not.toHaveBeenCalled()
  })

  it('granted: the button is hidden, and the message is shown for its other button', async () => {
    const b = boot([permissionCampaign], { permission: 'granted' })
    await b.client.inApp.start()
    await until(() => b.shown() !== null)
    expect(b.shown().device.permission).toBe('granted')
    expect(presentButton(ALLOW as any, b.shown().device, {}).visible).toBe(false)
    expect(presentButton(MORE as any, b.shown().device, {}).visible).toBe(true)
  })
})

describe('the other actions (IAM-16)', () => {
  it('open_store opens the store address of the kit for the platform of the device', async () => {
    const store = { id: 'b-store', type: 'button', label: 'Update', action: { type: 'open_store' } }
    const b = boot([{ id: 'store', triggers: [{ type: 'session_start' }], blocks: [{ id: 't', type: 'title', text: 'New version' }, store], kit: { ios_store_url: 'https://apps.apple.com/app/id123', android_store_url: 'https://play.google.com/store/apps/details?id=x' } }])
    await b.client.inApp.start()
    await until(() => b.shown() !== null)
    b.client._inApp.api.control.sink.runButton('b-store')
    await until(() => b.linking.openURL.mock.calls.length === 1)
    expect(b.linking.openURL).toHaveBeenCalledWith('https://apps.apple.com/app/id123')
  })

  it('set_attribute goes through PUT /v1/devices/metadata with the push token of the device', async () => {
    const b = boot([{ id: 'plan', triggers: [{ type: 'session_start' }], blocks: [{ id: 't', type: 'title', text: 'Plan' }, { id: 'b-pro', type: 'button', label: 'Pro', action: { type: 'set_attribute', key: 'plan', value: 'pro' } }] }])
    await b.client.inApp.start()
    await until(() => b.shown() !== null)
    b.client._inApp.api.control.sink.runButton('b-pro')
    await until(() => b.calls.some((c) => c.path === '/v1/devices/metadata'))
    const call = b.calls.find((c) => c.path === '/v1/devices/metadata')!
    expect(call.method).toBe('PUT')
    expect(call.body).toEqual({ push_token: 'ExponentPushToken[wiring]', metadata: { plan: 'pro' } })
  })
})

describe('push open and push received (IAM-18.4, IAM-12.1)', () => {
  const campaigns: Campaign[] = [
    { id: 'promo', triggers: [{ type: 'push_open', category: 'promo' }] },
    { id: 'news', triggers: [{ type: 'push_open', category: 'news' }], blocks: [{ id: 't', type: 'title', text: 'News' }, OK] },
  ]

  it('push_open fires with the category of the notification that was tapped, and not for a dismissal', async () => {
    const b = boot(campaigns)
    await b.client.inApp.start()
    await until(() => b.bundleCalls() === 1)
    b.adapter.open({ notificationId: 1, dismissed: true, category: 'promo', data: {} })
    await sleep(40)
    expect(b.shown()).toBeNull()
    b.adapter.open({ notificationId: 2, category: 'promo', data: {} })
    await until(() => b.shown() !== null)
    expect(b.shown().content.blocks[0].text).toBe('Hello promo')
  })

  it('reads the category from the data of the push when the adapter gives none', async () => {
    const b = boot(campaigns)
    await b.client.inApp.start()
    await until(() => b.bundleCalls() === 1)
    b.adapter.open({ notificationId: 3, data: { categoryId: 'news' } })
    await until(() => b.shown() !== null)
    expect(b.shown().content.blocks[0].text).toBe('News')
  })

  it('the Expo adapter hands over the categoryIdentifier of the tapped notification', async () => {
    const expo: { respond?: (response: any) => void } = {}
    const b = boot(campaigns, { expo })
    await b.client.inApp.start()
    await until(() => b.bundleCalls() === 1 && typeof expo.respond === 'function')
    expo.respond!({ actionIdentifier: 'expo.modules.notifications.actions.DEFAULT', notification: { request: { identifier: 'n1', content: { data: { notificationId: 5 }, categoryIdentifier: 'promo' } } } })
    await until(() => b.shown() !== null)
    expect(b.shown().content.blocks[0].text).toBe('Hello promo')
  })

  it('a push received in the foreground refreshes the set, subject to the 60 second rule', async () => {
    jest.useFakeTimers({ now: Date.parse('2026-11-04T12:00:00Z'), doNotFake: ['setTimeout', 'clearTimeout', 'setImmediate', 'nextTick'] })
    const b = boot(campaigns)
    await b.client.inApp.start()
    await until(() => b.bundleCalls() === 1)
    b.adapter.received()
    await sleep(40)
    expect(b.bundleCalls()).toBe(1)
    jest.setSystemTime(Date.now() + 61_000)
    b.adapter.received()
    await until(() => b.bundleCalls() === 2)
  })

  it('returning to the foreground refreshes the set only after 15 minutes', async () => {
    jest.useFakeTimers({ now: Date.parse('2026-11-04T12:00:00Z'), doNotFake: ['setTimeout', 'clearTimeout', 'setImmediate', 'nextTick'] })
    const b = boot(campaigns)
    await b.client.inApp.start()
    await until(() => b.bundleCalls() === 1)
    b.appState.fire('background')
    jest.setSystemTime(Date.now() + 5 * 60_000)
    b.appState.fire('active')
    await sleep(40)
    expect(b.bundleCalls()).toBe(1)
    b.appState.fire('background')
    jest.setSystemTime(Date.now() + 11 * 60_000)
    b.appState.fire('active')
    await until(() => b.bundleCalls() === 2)
  })
})
