/**
 * @jest-environment node
 *
 * native-parity T62 (NPA-17, Q12): before identifying another user, what the previous one left pending goes out while
 * the token is still theirs: the delivery reports that wait in the batcher, the requests still on their way and the
 * offline queue. Then the one identify call goes.
 *
 * feature: identity.identify
 */
const T0 = 1_700_000_000_000
const TOKEN = 'ExponentPushToken[switch-device]'
const BATCH = '/v1/notifications/track/batch'
const TRACK = '/v1/notifications/track'
const IDENTIFY = '/v1/devices/identify'
const LIFECYCLE = '/v1/devices/lifecycle'

class FakeStore {
  readonly map = new Map<string, string>()
  async getItem(key: string) { return this.map.get(key) ?? null }
  async setItem(key: string, value: string) { this.map.set(key, value) }
}

type Req = { path: string; body: any }

function boot(config: Record<string, unknown> = {}) {
  jest.resetModules()
  jest.doMock('react-native', () => ({
    Platform: { OS: 'ios', Version: 17 },
    AppState: { currentState: 'active', addEventListener: jest.fn(() => ({ remove: jest.fn() })) },
  }), { virtual: true })
  const sdk = require('../src/index')
  const transport = { request: jest.fn() }
  /** Every request in the order it left, and the ones the "server" took. */
  const sent: Req[] = []
  const taken: Req[] = []
  const server: { answer: (req: Req) => Promise<unknown> } = { answer: async () => ({}) }
  transport.request.mockImplementation(async (path: string, init: any) => {
    const req = { path, body: JSON.parse(init.body) }
    sent.push(req)
    const answer = await server.answer(req)
    taken.push(req)
    return answer
  })
  const client = new sdk.PushClient({
    projectId: 'pk_live_switch', pushToken: TOKEN, platform: 'ios', transport, autoTrack: false,
    _queueStore: new FakeStore(), ...config,
  })
  return { sdk, client, sent, taken, server }
}

/** What a request carries, in few words: the events of a track call, the user of an identify. */
function label(req: Req): string[] {
  if (req.path === BATCH) return req.body.events.map((e: any) => `${e.event}:${e.notification_id}`)
  if (req.path === TRACK) return [req.body.notification_id === undefined ? req.body.event : `${req.body.event}:${req.body.notification_id}`]
  if (req.path === IDENTIFY) return [`identify:${req.body.user.external_id}`]
  if (req.path === LIFECYCLE) return [`lifecycle:${req.body.from}>${req.body.to}`]
  return [req.path]
}
const labels = (reqs: Req[]) => reqs.flatMap(label)
const offline = () => Promise.reject(new TypeError('Network request failed'))

beforeEach(() => {
  jest.useFakeTimers({ now: T0 })
  jest.spyOn(console, 'warn').mockImplementation(() => {})
  jest.spyOn(Math, 'random').mockReturnValue(0.9) // a delivery report waits about 27 s in the batcher
})
afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

describe('identify of another user sends what the previous one left pending', () => {
  it('sends the waiting delivery reports and the offline queue before the identify, in one identify call', async () => {
    const { client, taken, server } = boot()
    await client.devices.identify({ externalId: 'user-a' })
    server.answer = offline
    await client.devices.trackEvent('cart_opened') // fails: waits in the offline queue behind its backoff
    await client.devices.trackReceived(11) // waits its random delay in the batcher
    await client.devices.trackDismissed(12)
    server.answer = async () => ({})
    taken.length = 0

    await client.devices.identify({ externalId: 'user-b' })

    const order = labels(taken)
    const at = order.indexOf('identify:user-b')
    expect(order.slice(0, at).sort()).toEqual(['cart_opened', 'dismissed:12', 'received:11'])
    expect(order.slice(at)).toEqual(['identify:user-b', 'lifecycle:user-a>user-b'])
    expect(order).not.toContain('/v1/devices/unregister')
    expect(await client.queueStats()).toEqual({ pending: 0, dropped: 0 })
  })

  it('waits for a report still waiting for its answer, and sends it again first when it fails', async () => {
    const { client, sent, taken, server } = boot()
    await client.devices.identify({ externalId: 'user-a' })
    let fail!: (e: Error) => void
    server.answer = () => new Promise((_, reject) => { fail = reject })
    const tracked = client.devices.trackEvent('checkout')
    server.answer = async () => ({})
    sent.length = 0
    taken.length = 0

    const switching = client.devices.identify({ externalId: 'user-b' })
    await jest.advanceTimersByTimeAsync(0)
    expect(labels(sent)).toEqual([]) // nothing of the switch leaves while the report of user-a is on its way
    fail(new TypeError('Network request failed'))
    await Promise.all([tracked, switching])

    expect(labels(taken)).toEqual(['checkout', 'identify:user-b', 'lifecycle:user-a>user-b'])
  })

  // AD-299 replaces what T62 kept: an event the one flush could not send is deleted, never sent under the new user.
  it('goes on with the switch when the server cannot take an event, which is deleted', async () => {
    const { client, taken, server } = boot()
    await client.devices.identify({ externalId: 'user-a' })
    server.answer = async (req) => (req.path === TRACK ? offline() : {})
    await client.devices.trackEvent('cart_opened')
    taken.length = 0

    await client.devices.identify({ externalId: 'user-b' })

    expect(labels(taken)).toEqual(['identify:user-b', 'lifecycle:user-a>user-b'])
    expect(await client.queueStats()).toEqual({ pending: 0, dropped: 1 })
  })

  it('sends the queue with the token of the call when the client holds none', async () => {
    const { client, taken, server } = boot({ pushToken: undefined })
    await client.devices.identify({ externalId: 'user-a' }, TOKEN)
    server.answer = offline
    await client.devices.trackEvent('cart_opened', TOKEN)
    server.answer = async () => ({})
    taken.length = 0

    await client.devices.identify({ externalId: 'user-b' }, TOKEN)

    expect(labels(taken).slice(0, 2)).toEqual(['cart_opened', 'identify:user-b'])
    expect(taken[0].body.push_token).toBe(TOKEN)
  })

  it('holds nothing up for the same user or from anonymous', async () => {
    const { client, sent } = boot()
    await client.devices.trackReceived(21)
    await client.devices.identify({ externalId: 'user-a' })
    await client.devices.identify({ externalId: 'user-a' })

    expect(labels(sent)).not.toContain('received:21') // it still waits its delay
    await jest.advanceTimersByTimeAsync(30_000)
    expect(labels(sent)).toContain('received:21')
  })

  it('switches with the offline queue turned off', async () => {
    const { client, taken } = boot({ offlineQueue: { enabled: false } })
    await client.devices.identify({ externalId: 'user-a' })
    taken.length = 0
    await client.devices.identify({ externalId: 'user-b' })
    expect(labels(taken)[0]).toBe('identify:user-b')
  })
})
