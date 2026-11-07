/**
 * @jest-environment node
 */
// feature: inapp.api
// feature: inapp.bundle-sync
// feature: inapp.device-secret
//
// The public API of the React Native SDK (IAM-18.1, IAM-18.2, IAM-18.5) and the secret of the device (IAM-19.9). The tests read the calls the client makes
// through its transport and what it keeps in its stores; they never read the code that builds either.
import { createHash } from 'crypto'

export {}

const KEY = 'pk_live_inapp'
const SECRET = 'issued-secret-0123456789abcdefghijklmnopqrstuvwxyz'
const sha = (text: string) => createHash('sha256').update(text).digest('hex')

const DOC = { schema: 1, format: 'modal', dismiss: { mode: 'dismissible', backdrop: true }, blocks: [{ id: 't', type: 'title', text: 'Hello' }, { id: 'b', type: 'button', label: 'Go', action: { type: 'open_url', url: 'https://example.com/x' } }], data: {} }
const DOC_TEXT = JSON.stringify(DOC)
const HASH = sha(DOC_TEXT)
const ITEM = {
  id: '11111111-2222-4333-8444-555555555555',
  version: 1,
  content_hash: HASH,
  content_url: `https://cdn.example.test/${HASH}.json`,
  asset_urls: [],
  assets: {},
  kit: {},
  triggers: [{ type: 'custom_event', name: 'cart_viewed' }],
  targeting: {},
  controls: {},
  priority: 'normal',
  variant: '',
  control: false,
  state: null,
  conversion: null,
}

class FakeStore {
  readonly map = new Map<string, string>()
  readonly written: string[] = []
  async getItem(key: string) {
    return this.map.get(key) ?? null
  }
  async setItem(key: string, value: string) {
    this.written.push(value)
    this.map.set(key, value)
  }
  async removeItem(key: string) {
    this.map.delete(key)
  }
}

interface Call {
  path: string
  method: string
  headers: Record<string, string>
  body: any
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
async function until(cond: () => boolean, ms = 3000): Promise<void> {
  const end = Date.now() + ms
  while (!cond() && Date.now() < end) await sleep(5)
  if (!cond()) throw new Error('condition not reached')
}

let logs: string[]

function boot(options: { inApp?: { autoStart?: boolean }; registerAnswer?: any; stores?: { queue: FakeStore; key: FakeStore } } = {}) {
  jest.resetModules()
  jest.doMock('react-native', () => ({ Platform: { OS: 'ios', Version: 17 }, AppState: { currentState: 'active', addEventListener: jest.fn(() => ({ remove: jest.fn() })) }, Linking: { openURL: jest.fn(async () => undefined) } }), { virtual: true })
  const sdk = require('../src/index')
  const calls: Call[] = []
  const answers = { register: options.registerAnswer ?? { success: true, id: 1, in_app_device_id: 'srv-1', in_app_device_secret: SECRET } }
  const transport = {
    request: jest.fn(async (path: string, init: any = {}) => {
      const call: Call = { path: path.split('?')[0], method: init.method ?? 'GET', headers: { ...(init.headers ?? {}) }, body: init.body ? JSON.parse(init.body) : undefined }
      calls.push(call)
      if (call.path === '/v1/devices/register') return answers.register
      if (call.path === '/v1/in-app/bundle') return { version: 'v1', server_time: new Date().toISOString(), settings: { paused: false, min_interval_seconds: 0, daily_cap: null }, campaigns: [ITEM], grants: [] }
      if (call.path === '/v1/in-app/events') return { accepted: (call.body.events as any[]).map((e) => ({ id: e.id, reason: 'accepted' })), duplicates: [], rejected: [] }
      return {}
    }),
  }
  const stores = options.stores ?? { queue: new FakeStore(), key: new FakeStore() }
  const client = new sdk.PushClient({
    projectId: KEY,
    pushToken: 'ExponentPushToken[inapp]',
    platform: 'ios',
    transport,
    autoTrack: false,
    inApp: options.inApp ?? { autoStart: false },
    identityTokenProvider: async (id: string) => 'renewed-for-' + id,
    _keyStore: stores.key,
    _queueStore: stores.queue,
  })
  return { sdk, client, calls, transport, stores, answers }
}

const callsTo = (calls: Call[], path: string) => calls.filter((c) => c.path === path)

beforeEach(() => {
  logs = []
  for (const level of ['log', 'warn', 'error', 'debug', 'info'] as const) jest.spyOn(console, level).mockImplementation((...args: unknown[]) => void logs.push(args.map(String).join(' ')))
  const resources: Record<string, string> = { [ITEM.content_url]: DOC_TEXT }
  ;(global as any).fetch = jest.fn(async (url: string): Promise<any> => {
    const body: string | undefined = resources[url]
    if (body === undefined) return { status: 404, headers: { get: () => null }, text: async () => '', arrayBuffer: async () => new ArrayBuffer(0) }
    return { status: 200, headers: { get: () => 'application/json' }, text: async () => body, arrayBuffer: async () => new Uint8Array(Array.from(body).map((c) => c.charCodeAt(0))).buffer }
  })
})
afterEach(() => {
  jest.restoreAllMocks()
})

describe('client.inApp (IAM-18.1)', () => {
  it('lists the family of in-app keys in RN_STORAGE_KEYS, the same prefix the module writes under', () => {
    const { sdk } = boot()
    expect(sdk.RN_STORAGE_KEYS.inApp).toBe(require('../src/inapp/keys').IN_APP_KEY_PREFIX)
  })

  it('has the sixteen methods of the web SDK, with the same names', () => {
    const { client } = boot()
    const names = ['start', 'pause', 'resume', 'setEnabled', 'screen', 'track', 'setContext', 'refresh', 'explain', 'onBeforeDisplay', 'on', 'registerRenderer', 'dismissCurrent', 'notifyReady', 'suppressUntil', 'clear']
    expect(Object.keys(client.inApp).sort()).toEqual([...names].sort())
    for (const name of names) expect(typeof (client.inApp as any)[name]).toBe('function')
    // The web SDK carries the same copy of the engine: the list of methods is one constant in it.
    const { INAPP_API_METHODS } = require('../src/core/inapp/controller')
    expect([...INAPP_API_METHODS]).toEqual(names)
  })

  it('asks the API for nothing until it starts: not at construction, not for screen() or track()', async () => {
    const { client, calls } = boot()
    client.inApp.screen('Cart')
    client.inApp.track('cart_viewed')
    await sleep(30)
    expect(calls).toHaveLength(0)
    await client.inApp.start()
    expect(callsTo(calls, '/v1/in-app/bundle')).toHaveLength(1)
  })

  it('autoStart: true starts it with the client', async () => {
    const { calls } = boot({ inApp: { autoStart: true } })
    await until(() => callsTo(calls, '/v1/in-app/bundle').length === 1)
  })

  it('without the option the host component starts it, so a client that never mounts the host asks for nothing', async () => {
    const { client, calls } = boot({ inApp: undefined as any })
    await sleep(30)
    expect(calls).toHaveLength(0)
    expect(client._inApp.hostStartsIt).toBe(false)
  })
})

describe('devices.trackEvent feeds the engine with no second call (IAM-18.2)', () => {
  it('fires the custom_event trigger of a campaign and puts the message in front of the host', async () => {
    const { client, calls } = boot()
    await client.inApp.start()
    await until(() => callsTo(calls, '/v1/in-app/bundle').length === 1)
    expect(client._inApp.hostStore.get()).toBeNull()
    await client.devices.trackEvent('cart_viewed')
    await until(() => client._inApp.hostStore.get() !== null)
    const shown = client._inApp.hostStore.get()
    expect(shown.content.blocks[0].text).toBe('Hello')
    expect(shown.device.platform).toBe('ios')
  })
})

describe('the secret of the device (IAM-19.9)', () => {
  async function registered(options: Parameters<typeof boot>[0] = {}) {
    const booted = boot(options)
    await booted.client.devices.register({ pushToken: 'ExponentPushToken[inapp]', platform: 'ios' })
    await sleep(10)
    return booted
  }
  const secretKeys = (store: FakeStore) => [...store.map.keys()].filter((k) => (store.map.get(k) as string).includes(SECRET))

  it('keeps the secret of the registration answer once, in the secure store, under the in-app prefix', async () => {
    const { stores } = await registered()
    expect(secretKeys(stores.queue)).toHaveLength(1)
    expect(secretKeys(stores.queue)[0].startsWith('esp.inapp.secret.')).toBe(true)
    expect(stores.queue.written.filter((text) => text.includes(SECRET))).toHaveLength(1)
  })

  it('sends the id the device registered with and the secret in the headers of the bundle, and in no URL, body or log', async () => {
    const { client, calls } = await registered()
    const registerCall = callsTo(calls, '/v1/devices/register')[0]
    await client.inApp.start()
    await until(() => callsTo(calls, '/v1/in-app/bundle').length === 1)
    const bundle = callsTo(calls, '/v1/in-app/bundle')[0]
    expect(bundle.headers['X-Device-Id']).toBe(registerCall.body.device_id)
    expect(bundle.headers['X-In-App-Device-Secret']).toBe(SECRET)
    expect(calls.filter((c) => c.body !== undefined && JSON.stringify(c.body).includes(SECRET))).toEqual([])
    expect(logs.join('\n')).not.toContain(SECRET)
    expect((global as any).fetch.mock.calls.some(([url]: [string]) => String(url).includes(SECRET))).toBe(false)
  })

  it('a second run reads the secret back from the store', async () => {
    const first = await registered()
    const second = boot({ stores: first.stores, registerAnswer: { success: true, id: 1, in_app_device_id: 'srv-1' } })
    await second.client.inApp.start()
    await until(() => callsTo(second.calls, '/v1/in-app/bundle').length === 1)
    expect(callsTo(second.calls, '/v1/in-app/bundle')[0].headers['X-In-App-Device-Secret']).toBe(SECRET)
  })

  it('loss: with no secret in the store the header is left out, and a later registration answer without one changes nothing', async () => {
    const { client, calls } = await registered({ registerAnswer: { success: true, id: 1, in_app_device_id: 'srv-1' } })
    await client.inApp.start()
    await until(() => callsTo(calls, '/v1/in-app/bundle').length === 1)
    expect(Object.keys(callsTo(calls, '/v1/in-app/bundle')[0].headers)).not.toContain('X-In-App-Device-Secret')
  })

  it('a new binding: wipeLocalData drops the secret and the cache, and the next install id is a new device', async () => {
    const { client, stores, calls } = await registered()
    await client.inApp.start()
    await sleep(50)
    await client.wipeLocalData()
    expect([...stores.queue.map.keys()].filter((k) => k.startsWith('esp.inapp.') && stores.queue.map.get(k) !== '')).toEqual([])
    expect(secretKeys(stores.queue)).toEqual([])
    const before = calls.filter((c) => c.path === '/v1/devices/register')[0].body.device_id
    await client.devices.register({ pushToken: 'ExponentPushToken[inapp]', platform: 'ios' })
    const after = calls.filter((c) => c.path === '/v1/devices/register').pop()!.body.device_id
    expect(after).toBeTruthy()
    expect(after).not.toBe(before)
  })
})

describe('identity (IAM-18.5, IAM-12.10)', () => {
  it('identify() sends the token of the user with the same device id; the logout (unregister) goes back to the anonymous cache', async () => {
    const { client, calls } = boot()
    await client.devices.register({ pushToken: 'ExponentPushToken[inapp]', platform: 'ios' })
    await client.inApp.start()
    await until(() => callsTo(calls, '/v1/in-app/bundle').length === 1)
    const id = callsTo(calls, '/v1/in-app/bundle')[0].headers['X-Device-Id']
    await client.devices.identify({ externalId: 'user-1', identityToken: 'eyJ.user.token' })
    await until(() => callsTo(calls, '/v1/in-app/bundle').length === 2)
    const second = callsTo(calls, '/v1/in-app/bundle')[1]
    expect(second.headers['X-Identity-Token']).toBe('eyJ.user.token')
    expect(second.headers['X-Device-Id']).toBe(id)
    expect(Object.keys(callsTo(calls, '/v1/in-app/bundle')[0].headers)).not.toContain('X-Identity-Token')
    await client.devices.unregister()
    await until(() => callsTo(calls, '/v1/in-app/bundle').length === 3)
    expect(Object.keys(callsTo(calls, '/v1/in-app/bundle')[2].headers)).not.toContain('X-Identity-Token')
  })
})
