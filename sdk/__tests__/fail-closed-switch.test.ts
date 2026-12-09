/**
 * @jest-environment node
 *
 * native-parity T140 (NPA-57, NPA-58, Q12 as amended by AD-299 and AD-300): a switch of user fails closed, and nothing
 * the previous user left pending is ever sent under the new one.
 *
 *   FS-1   a switch that works: one identify, no unregister; an entry refused in the flush is deleted before the
 *          identify goes out; an event tracked during the identify stays and goes after it, never during.
 *   FS-2   identify fails (5xx, 403, metadata refused before any request): one unregister of the token, the identify
 *          error unchanged, the previous user gone, lifecycle from them to none.
 *   FS-3   identify and unregister both fail: the mark holds the push token only and a new client that calls nothing
 *          sends one unregister.
 *   FS-4   with a mark set, the next identify sends the attempt first and goes on when it fails.
 *   FS-5   what clears the mark and what keeps it.
 *   FS-6   nothing tries again on its own.
 *   FS-7   with no push token the previous user is cleared and nothing is marked.
 *   FS-8   an identify whose answer is lost: the next attempt sends only the unregister.
 *   FS-9   a process killed during a switch: what the next client does with each state it can find.
 *   FS-10  what happens to the reports made while the switch is in flight.
 *   FS-11  register with another user is a switch too; with no user or the same one it is not.
 *   FS-12  a switch refused by consent or by a disabled SDK fails closed at once.
 *   FS-13  the reports on their way, in the batcher and the in-memory entries.
 *   FS-14  the linked-user fingerprint of a cold start, and the stores.
 *
 * feature: identity.identify
 * feature: identity.logout
 */
export {}

const T0 = 1_700_000_000_000
const DAY = 24 * 60 * 60 * 1000
const TOKEN = 'ExponentPushToken[switch-device]'
const TRACK = '/v1/notifications/track'
const BATCH = '/v1/notifications/track/batch'
const IDENTIFY = '/v1/devices/identify'
const REGISTER = '/v1/devices/register'
const UNREGISTER = '/v1/devices/unregister'
const LIFECYCLE = '/v1/devices/lifecycle'
const PROJECT = 'pk_live_failclosed'
const MARK = `espresso.unlinkPending.${PROJECT}`
const LINKED = `espresso.linkedUser.${PROJECT}`
const A = 'user-1001'
const B = 'user-2002'
const WARNING = '[espresso-notify] unlink_not_confirmed:'

class FakeStore {
  readonly map = new Map<string, string>()
  async getItem(key: string) { return this.map.get(key) ?? null }
  async setItem(key: string, value: string) { this.map.set(key, value) }
  async removeItem(key: string) { this.map.delete(key) }
}

type Req = { path: string; method: string; body: any }
type Answer = (req: Req, sdk: any) => Promise<unknown>

let warn: jest.SpyInstance

function boot(options: { store?: any; answer?: Answer; config?: Record<string, unknown> } = {}) {
  jest.resetModules()
  jest.doMock('react-native', () => ({
    Platform: { OS: 'ios', Version: 17 },
    AppState: { currentState: 'active', addEventListener: jest.fn(() => ({ remove: jest.fn() })) },
  }), { virtual: true })
  const sdk = require('../src/index')
  const store: FakeStore = options.store ?? new FakeStore()
  /** Every request in the order it left, and the ones the "server" took. */
  const sent: Req[] = []
  const taken: Req[] = []
  const server: { answer: Answer } = { answer: options.answer ?? (async () => ({})) }
  const transport = {
    request: jest.fn(async (path: string, init: any = {}) => {
      const req: Req = { path, method: init.method ?? 'GET', body: init.body ? JSON.parse(init.body) : undefined }
      sent.push(req)
      const answer = await server.answer(req, sdk)
      taken.push(req)
      return answer
    }),
  }
  const client = new sdk.PushClient({
    projectId: PROJECT, pushToken: TOKEN, platform: 'ios', transport, autoTrack: false, _queueStore: store, ...options.config,
  })
  return { sdk, client, store, sent, taken, server, transport }
}

/** What a request carries, in few words. */
function label(req: Req): string[] {
  if (req.path === BATCH) return req.body.events.map((e: any) => `${e.event}:${e.notification_id}`)
  if (req.path === TRACK) return [req.body.notification_id === undefined ? req.body.event : `${req.body.event}:${req.body.notification_id}`]
  if (req.path === IDENTIFY) return [`identify:${req.body.user.external_id}`]
  if (req.path === REGISTER) return [`register:${req.body.user?.external_id ?? ''}`]
  if (req.path === UNREGISTER) return [`unregister:${req.body.pushToken}`]
  if (req.path === LIFECYCLE) return [`lifecycle:${req.body.from}>${req.body.to}`]
  return [`${req.method} ${req.path}`]
}
const labels = (reqs: Req[]) => reqs.flatMap(label)
const count = (reqs: Req[], path: string) => reqs.filter((r) => r.path === path).length

const offline = () => Promise.reject(new TypeError('Network request failed'))
const http = (sdk: any, status: number, code?: string, path = IDENTIFY) =>
  Promise.reject(new sdk.EspressoNotifyHttpError(`HTTP ${status}`, status, code, path))
/** Fails the routes of `failures`, answers everything else. */
const failing = (failures: Record<string, (sdk: any) => Promise<unknown>>): Answer =>
  async (req, sdk) => (failures[req.path] ? failures[req.path](sdk) : {})
const server500 = (path: string) => (sdk: any) => http(sdk, 500, undefined, path)
const hang = () => new Promise<never>(() => undefined)

function deferred() {
  let resolve!: (v?: unknown) => void
  let reject!: (e: unknown) => void
  const promise = new Promise((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

const marked = (store: FakeStore): string[] => JSON.parse(store.map.get(MARK) || '[]')
const everything = (store: FakeStore) => [...store.map.entries()].map(([k, v]) => `${k}=${v}`).join('\n')
/** The stored shards of the offline queue (the `.n` key only counts them). */
const queued = (store: FakeStore) =>
  [...store.map.entries()].filter(([k]) => k.startsWith('espresso.eventQueue.') && !k.endsWith('.n')).map(([, v]) => v).join('')
const tick = () => jest.advanceTimersByTimeAsync(0)
const settled = async (p: Promise<unknown>): Promise<any> => p.then(() => { throw new Error('expected a rejection') }, (e) => e)

/** A client linked to user A, with an event of A the server did not take (it waits in the offline queue). */
async function linked(options: Parameters<typeof boot>[0] = {}) {
  const rig = boot(options)
  await rig.client.devices.identify({ externalId: A, identityToken: 'jwt-user-a' })
  const before = rig.server.answer
  rig.server.answer = offline
  await rig.client.devices.trackEvent('order.before')
  rig.server.answer = before
  rig.sent.length = 0
  rig.taken.length = 0
  return rig
}

beforeEach(() => {
  jest.useFakeTimers({ now: T0 })
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  jest.spyOn(Math, 'random').mockReturnValue(0.9) // a delivery report waits about 27 s in the batcher
})
afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

const unlinkWarnings = () => warn.mock.calls.filter(([text]) => String(text).startsWith(WARNING))

describe('FS-1 a switch that works', () => {
  it('deletes what the flush could not send before the identify, keeps what comes during it and sends it after', async () => {
    const rig = await linked()
    const during = deferred()
    let queueAtIdentify = ''
    rig.server.answer = async (req, sdk) => {
      if (req.path === TRACK && req.body.event === 'order.before') return http(sdk, 503, undefined, TRACK)
      if (req.path === IDENTIFY) {
        queueAtIdentify = queued(rig.store)
        await during.promise
      }
      return {}
    }

    const switching = rig.client.devices.identify({ externalId: B })
    await tick()
    expect(labels(rig.sent)).toEqual(['order.before', `identify:${B}`])
    expect(queueAtIdentify).not.toContain('order.before') // deleted before the identify went out
    await rig.client.devices.trackEvent('order.during')
    await rig.client.flush()
    await jest.advanceTimersByTimeAsync(60_000)
    expect(labels(rig.sent)).toEqual(['order.before', `identify:${B}`]) // nothing leaves while the switch is in flight
    during.resolve()
    await switching
    await jest.advanceTimersByTimeAsync(60_000)

    const after = labels(rig.sent).slice(2)
    expect(after.sort()).toEqual([`lifecycle:${A}>${B}`, 'order.during'])
    expect(count(rig.sent, UNREGISTER)).toBe(0)
    expect(count(rig.sent, IDENTIFY)).toBe(1)
    expect(marked(rig.store)).toEqual([])
    expect(rig.client.devices._currentExternalId()).toBe(B)
    expect(await rig.client.queueStats()).toEqual({ pending: 0, dropped: 1 })
  })
})

describe('FS-2 a switch whose identify fails', () => {
  const cases: Array<[string, (sdk: any) => Promise<unknown>, Record<string, unknown> | undefined]> = [
    ['500', server500(IDENTIFY), undefined],
    ['403 identity_verification_failed', (sdk) => http(sdk, 403, 'identity_verification_failed'), undefined],
    ['no network', offline, undefined],
    ['metadata over 4096 bytes', async () => ({}), { note: 'x'.repeat(4097) }],
  ]

  it.each(cases)('%s: one unregister of the token, the error of identify, the previous user gone', async (name, identify, metadata) => {
    const rig = await linked()
    rig.server.answer = failing({ [IDENTIFY]: identify, [TRACK]: server500(TRACK) })
    const inApp = jest.spyOn(rig.client.devices._inApp, 'identityChanged')

    const error = await settled(rig.client.devices.identify({ externalId: B, identityToken: 'jwt-user-b', metadata }))

    if (metadata) {
      expect(error.code).toBe('METADATA_TOO_LARGE')
      expect(count(rig.sent, IDENTIFY)).toBe(0)
    } else {
      expect(String(error.message)).toContain('[espresso-notify] identify failed')
      if (name.startsWith('5')) expect(error.status).toBe(500)
      if (name.startsWith('403')) expect(error.code).toBe('identity_verification_failed')
      expect(count(rig.sent, IDENTIFY)).toBe(1)
    }
    expect(labels(rig.sent).filter((l) => l.startsWith('unregister'))).toEqual([`unregister:${TOKEN}`])
    expect(rig.client.devices._currentExternalId()).toBeUndefined()
    expect(rig.client.devices._identityTokens.size).toBe(0)
    expect(rig.client.devices._lastRegister).toBeUndefined()
    expect(inApp).toHaveBeenLastCalledWith(null, B)
    expect(rig.store.map.has(LINKED)).toBe(false)
    expect(marked(rig.store)).toEqual([])
    expect(queued(rig.store)).not.toContain('order.before')
    expect(labels(rig.taken)).toContain(`lifecycle:${A}>`)
    await jest.advanceTimersByTimeAsync(DAY)
    expect(labels(rig.sent).filter((l) => l === 'order.before')).toHaveLength(1) // the one attempt of the flush
  })

  it('counts a 404 token_not_found of the unregister as released', async () => {
    const rig = await linked()
    rig.server.answer = failing({ [IDENTIFY]: server500(IDENTIFY), [UNREGISTER]: (sdk) => http(sdk, 404, 'token_not_found', UNREGISTER) })

    await settled(rig.client.devices.identify({ externalId: B }))
    await tick()

    expect(marked(rig.store)).toEqual([])
    expect(labels(rig.sent)).toContain(`lifecycle:${A}>`)
    expect(unlinkWarnings()).toHaveLength(0)
  })

  it.each([
    ['500', server500(UNREGISTER)],
    ['404 with another code', (sdk: any) => http(sdk, 404, 'not_found', UNREGISTER)],
    ['no network', offline],
  ])('keeps the mark and warns once when the unregister answers %s', async (_name, unregister) => {
    const rig = await linked()
    rig.server.answer = failing({ [IDENTIFY]: server500(IDENTIFY), [UNREGISTER]: unregister })

    const error = await settled(rig.client.devices.identify({ externalId: B }))

    expect(error.status).toBe(500) // the error of identify, not the one of the unregister
    expect(marked(rig.store)).toEqual([TOKEN])
    expect(labels(rig.sent).some((l) => l.startsWith('lifecycle'))).toBe(false)
    expect(unlinkWarnings()).toHaveLength(1)
    expect(String(unlinkWarnings()[0][0])).not.toContain(TOKEN)
  })

  it('unregisters and marks the token of the call when the client holds none', async () => {
    const rig = boot({ config: { pushToken: undefined } })
    await rig.client.devices.identify({ externalId: A }, TOKEN)
    rig.sent.length = 0
    rig.server.answer = failing({ [IDENTIFY]: server500(IDENTIFY), [UNREGISTER]: offline })

    await settled(rig.client.devices.identify({ externalId: B }, TOKEN))

    expect(labels(rig.sent)).toEqual([`identify:${B}`, `unregister:${TOKEN}`])
    expect(marked(rig.store)).toEqual([TOKEN])
  })

  it('forgets that an identify was remembered, so the hook identifies again', async () => {
    const rig = await linked()
    await rig.client.registration.commit(await rig.client.registration.plan('identify', { token: TOKEN, userId: A }))
    rig.server.answer = failing({ [IDENTIFY]: server500(IDENTIFY) })

    await settled(rig.client.devices.identify({ externalId: B }))

    expect(await rig.client.registration.remembers('identify')).toBe(false)
  })
})

describe('FS-3 identify and unregister both fail', () => {
  it('keeps the push token only, and a new client with no call sends one unregister and nothing of the previous user', async () => {
    const first = await linked()
    first.server.answer = offline
    await settled(first.client.devices.identify({ externalId: B }))
    expect(first.store.map.get(MARK)).toBe(JSON.stringify([TOKEN]))
    expect(queued(first.store)).not.toContain('order.before')
    first.client.destroy()
    expect(marked(first.store)).toEqual([TOKEN])

    const second = boot({ store: first.store })
    await jest.advanceTimersByTimeAsync(60_000)

    expect(labels(second.sent)).toEqual([`unregister:${TOKEN}`])
    expect(marked(second.store)).toEqual([])
  })

  it('adds no persisted field to an event of the queue', async () => {
    const rig = await linked()
    const during = deferred()
    rig.server.answer = async (req) => { if (req.path === IDENTIFY) await during.promise; return req.path === TRACK ? offline() : {} }
    const switching = rig.client.devices.identify({ externalId: B })
    await tick()
    await rig.client.devices.trackOpen(7)
    const items = JSON.parse(queued(rig.store)).items
    expect(items).toHaveLength(1)
    expect(Object.keys(items[0]).sort()).toEqual(['at', 'attempts', 'body', 'id', 'next', 'path'])
    during.resolve()
    await switching
  })
})

describe('FS-4 a mark and the next identify', () => {
  it('sends the attempt first, only the unregister, and identifies even when it fails', async () => {
    const rig = await linked()
    rig.server.answer = offline
    await settled(rig.client.devices.identify({ externalId: B }))
    rig.sent.length = 0
    rig.server.answer = failing({ [UNREGISTER]: server500(UNREGISTER) })

    await rig.client.devices.identify({ externalId: B })
    await jest.advanceTimersByTimeAsync(DAY)

    expect(labels(rig.sent).slice(0, 2)).toEqual([`unregister:${TOKEN}`, `identify:${B}`])
    expect(count(rig.sent, UNREGISTER)).toBe(1)
    expect(marked(rig.store)).toEqual([])
    expect(labels(rig.sent)).not.toContain('order.before')
  })
})

describe('FS-5 what clears the mark and what keeps it', () => {
  /** A client over a store with a mark, whose start-up attempt got no answer. */
  async function withMark(config: Record<string, unknown> = {}, signing = false) {
    const store = new FakeStore()
    store.map.set(MARK, JSON.stringify([TOKEN]))
    if (signing) store.map.set('espresso.deviceId', 'device-0001')
    const rig = boot({ store, answer: failing({ [UNREGISTER]: offline }), config })
    await tick()
    expect(labels(rig.sent)).toEqual([`unregister:${TOKEN}`])
    rig.sent.length = 0
    return rig
  }

  it.each([
    ['an unregister answered 200', async () => ({})],
    ['an unregister answered 404 token_not_found', (sdk: any) => http(sdk, 404, 'token_not_found', UNREGISTER)],
  ])('is cleared by %s', async (_name, unregister) => {
    const rig = await withMark()
    rig.server.answer = failing({ [UNREGISTER]: unregister })
    await rig.client.devices.unregister().catch(() => undefined)
    expect(marked(rig.store)).toEqual([])
  })

  it('is cleared by a forgetDevice answered 204', async () => {
    const rig = await withMark()
    rig.server.answer = async () => ({})
    await rig.client.devices.forgetDevice()
    expect(marked(rig.store)).toEqual([])
  })

  it('is cleared by a confirmed wipe and kept by an unconfirmed one', async () => {
    const unconfirmed = await withMark({}, true)
    unconfirmed.server.answer = offline
    await unconfirmed.client.wipeLocalData()
    expect(marked(unconfirmed.store)).toEqual([TOKEN])

    const confirmed = await withMark({}, true)
    confirmed.server.answer = async () => ({})
    await confirmed.client.wipeLocalData()
    expect(marked(confirmed.store)).toEqual([])
  })

  it('is cleared by a register that links a user on that token, and kept by an anonymous one', async () => {
    const rig = await withMark()
    rig.server.answer = failing({ [UNREGISTER]: offline })
    await rig.client.devices.register({})
    expect(marked(rig.store)).toEqual([TOKEN])
    await rig.client.devices.register({ user: { externalId: B, name: 'Bia' } })
    expect(marked(rig.store)).toEqual([])
  })

  it('is cleared by a successful identify on that token', async () => {
    const rig = await withMark()
    rig.server.answer = failing({ [UNREGISTER]: offline })
    await rig.client.devices.identify({ externalId: B })
    expect(marked(rig.store)).toEqual([])
  })

  it('is kept across a failed logout, consent withdrawal, disableSDK and destroy', async () => {
    const rig = await withMark({ requireConsent: false })
    await settled(rig.client.devices.unregister())
    await rig.client.setConsent(false)
    await rig.client.disableSDK()
    rig.client.destroy()
    expect(marked(rig.store)).toEqual([TOKEN])
  })

  it('is kept across consent withdrawal', async () => {
    const store = new FakeStore()
    store.map.set(MARK, JSON.stringify([TOKEN]))
    const rig = boot({ store, config: { requireConsent: true } })
    await tick()
    await rig.client.setConsent(false)
    expect(rig.sent).toEqual([])
    expect(marked(store)).toEqual([TOKEN])
    await rig.client.setConsent(true) // the first moment the client may send: the attempt of the start
    await tick()
    expect(labels(rig.sent)).toEqual([`unregister:${TOKEN}`])
    expect(marked(store)).toEqual([])
  })
})

describe('FS-6 nothing tries again on its own', () => {
  it('sends no attempt as time passes, and none from a register', async () => {
    const rig = await linked()
    rig.server.answer = failing({ [IDENTIFY]: server500(IDENTIFY), [UNREGISTER]: offline })
    await settled(rig.client.devices.identify({ externalId: B }))
    rig.sent.length = 0

    await jest.advanceTimersByTimeAsync(DAY)
    await rig.client.devices.register({})

    expect(count(rig.sent, UNREGISTER)).toBe(0)
  })
})

describe('FS-7 with no push token', () => {
  it('clears the previous user and deletes their entries, with no mark', async () => {
    const rig = boot({ config: { pushToken: undefined } })
    await rig.client.devices.identify({ externalId: A }, TOKEN)
    rig.server.answer = offline
    await rig.client.devices.trackEvent('order.before', TOKEN)
    rig.sent.length = 0
    rig.server.answer = async () => ({})

    const error = await settled(rig.client.devices.identify({ externalId: B }))

    expect(String(error.message)).toContain("'pushToken' is required")
    expect(rig.client.devices._currentExternalId()).toBeUndefined()
    expect(rig.store.map.has(MARK)).toBe(false)
    expect(rig.sent).toEqual([])
    expect((await rig.client.queueStats()).pending).toBe(0)
  })
})

describe('FS-8 an identify whose answer is lost', () => {
  it('sends only the unregister at the next attempt', async () => {
    const first = await linked()
    first.server.answer = failing({ [IDENTIFY]: offline, [UNREGISTER]: offline, [TRACK]: server500(TRACK) })
    await settled(first.client.devices.identify({ externalId: B }))
    first.client.destroy()

    const second = boot({ store: first.store })
    await jest.advanceTimersByTimeAsync(DAY)

    expect(labels(second.sent)).toEqual([`unregister:${TOKEN}`])
  })
})

describe('FS-9 a process killed during a switch', () => {
  it('after the mark was written and the identify went out: the next client forgets the user and sends one unregister', async () => {
    const first = await linked()
    first.server.answer = failing({ [IDENTIFY]: hang })
    void first.client.devices.identify({ externalId: B }).catch(() => undefined)
    await tick()
    expect(labels(first.sent)).toContain(`identify:${B}`)
    expect(marked(first.store)).toEqual([TOKEN])
    expect(first.store.map.has(LINKED)).toBe(true)

    const second = boot({ store: first.store })
    await tick()

    expect(labels(second.sent)).toEqual([`unregister:${TOKEN}`])
    expect(second.store.map.has(LINKED)).toBe(false)
  })

  it('after the previous user was cleared and before the fallback answered', async () => {
    const first = await linked()
    first.server.answer = failing({ [IDENTIFY]: server500(IDENTIFY), [UNREGISTER]: hang })
    void first.client.devices.identify({ externalId: B }).catch(() => undefined)
    await tick()
    expect(first.store.map.has(LINKED)).toBe(false)
    expect(marked(first.store)).toEqual([TOKEN])

    const second = boot({ store: first.store })
    await tick()

    expect(labels(second.sent)).toEqual([`unregister:${TOKEN}`])
  })

  it('during the flush, before the mark: the previous user stays linked and their events go under them', async () => {
    const first = await linked()
    first.server.answer = hang
    void first.client.devices.identify({ externalId: B }).catch(() => undefined)
    await tick()
    expect(first.store.map.has(MARK)).toBe(false)
    expect(first.store.map.has(LINKED)).toBe(true)
    expect(queued(first.store)).toContain('order.before')

    const second = boot({ store: first.store })
    await jest.advanceTimersByTimeAsync(60 * 60 * 1000)

    expect(labels(second.sent)).toEqual(['order.before'])
  })

  it('a mark that names only an older token leaves the user who linked the current one', async () => {
    const first = boot()
    await first.client.devices.identify({ externalId: A })
    first.client.destroy()
    first.store.map.set(MARK, JSON.stringify(['ExponentPushToken[older]']))

    const second = boot({ store: first.store })
    await tick()

    expect(labels(second.sent)).toEqual(['unregister:ExponentPushToken[older]'])
    expect(second.store.map.has(LINKED)).toBe(true)
  })

  it('sends the attempt of a new client before an identify called at once', async () => {
    const store = new FakeStore()
    store.map.set(MARK, JSON.stringify([TOKEN]))
    const rig = boot({ store })

    await rig.client.devices.identify({ externalId: B })

    expect(labels(rig.sent).slice(0, 2)).toEqual([`unregister:${TOKEN}`, `identify:${B}`])
  })
})

describe('FS-10 reports made while the switch is in flight', () => {
  it('keeps an app_opened and a delivery report and sends them after the switch', async () => {
    const rig = await linked()
    const during = deferred()
    rig.server.answer = async (req) => { if (req.path === IDENTIFY) await during.promise; return {} }
    const switching = rig.client.devices.identify({ externalId: B })
    await tick()
    const opened = rig.client.devices.trackAppOpened()
    await rig.client.devices.trackOpen(31)
    await rig.client.devices.trackReceived(32)
    await jest.advanceTimersByTimeAsync(60_000)
    expect(labels(rig.sent)).toEqual(['order.before', `identify:${B}`])
    during.resolve()
    await Promise.all([switching, opened])
    await jest.advanceTimersByTimeAsync(60_000)

    expect(labels(rig.sent).slice(2).sort()).toEqual(['app_opened:0', `lifecycle:${A}>${B}`, 'opened:31', 'received:32'])
  })

  it('holds them too with the offline queue turned off', async () => {
    const rig = boot({ config: { offlineQueue: { enabled: false } } })
    await rig.client.devices.identify({ externalId: A })
    rig.sent.length = 0
    const during = deferred()
    rig.server.answer = async (req) => { if (req.path === IDENTIFY) await during.promise; return {} }
    const switching = rig.client.devices.identify({ externalId: B })
    await tick()
    const tracked = rig.client.devices.trackEvent('order.during')
    await tick()
    expect(labels(rig.sent)).toEqual([`identify:${B}`])
    during.resolve()
    await Promise.all([switching, tracked])
    expect(labels(rig.sent)).toContain('order.during')
  })

  it('runs one identity change at a time', async () => {
    const rig = await linked()
    const during = deferred()
    rig.server.answer = async (req) => { if (req.path === IDENTIFY && req.body.user.external_id === B) await during.promise; return {} }
    const first = rig.client.devices.identify({ externalId: B })
    const second = rig.client.devices.identify({ externalId: 'user-3003' })
    await tick()
    expect(labels(rig.sent)).not.toContain('identify:user-3003')
    during.resolve()
    await Promise.all([first, second])
    expect(rig.client.devices._currentExternalId()).toBe('user-3003')
  })

  it('gives the in-app messages the new user even when the identify answers at once', async () => {
    const rig = await linked()
    const control = rig.client._inApp.api.control
    const real = control.identityChanged.bind(control)
    const done: Array<string | null> = []
    let busy = 0
    let overlapped = false
    jest.spyOn(control, 'identityChanged').mockImplementation(async (id: any) => {
      if (busy > 0) overlapped = true
      busy += 1
      await new Promise((resolve) => setTimeout(resolve, 50))
      await real(id)
      done.push(id)
      busy -= 1
    })

    await rig.client.devices.identify({ externalId: B })
    await jest.advanceTimersByTimeAsync(1000)

    expect(done).toEqual([null, B])
    expect(overlapped).toBe(false)
  })
})

describe('FS-11 register with another user', () => {
  it('flushes first and fails closed', async () => {
    const rig = await linked()
    rig.server.answer = failing({ [REGISTER]: server500(REGISTER), [TRACK]: server500(TRACK) })

    const error = await settled(rig.client.devices.register({ user: { externalId: B, name: 'Bia' } }))

    expect(error.status).toBe(500)
    expect(String(error.message)).toContain('[espresso-notify] register failed')
    expect(labels(rig.sent).slice(0, 3)).toEqual(['order.before', `register:${B}`, `unregister:${TOKEN}`])
    expect(rig.client.devices._currentExternalId()).toBeUndefined()
    expect(queued(rig.store)).not.toContain('order.before')
  })

  it('deletes what the flush left before a register that works', async () => {
    const rig = await linked()
    let atRegister = 'not sent'
    rig.server.answer = async (req, sdk) => {
      if (req.path === TRACK) return http(sdk, 503, undefined, TRACK)
      if (req.path === REGISTER) atRegister = queued(rig.store)
      return {}
    }

    await rig.client.devices.register({ user: { externalId: B, name: 'Bia' } })

    expect(atRegister).not.toContain('order.before')
    expect(rig.client.devices._currentExternalId()).toBe(B)
    expect(count(rig.sent, UNREGISTER)).toBe(0)
    expect(marked(rig.store)).toEqual([])
    expect(labels(rig.sent)).toContain(`lifecycle:${A}>${B}`)
  })

  it.each([
    ['no user', {}],
    ['the same user', { user: { externalId: A, name: 'Ana' } }],
  ])('is no switch with %s', async (_name, data) => {
    const rig = await linked()
    rig.server.answer = failing({ [REGISTER]: server500(REGISTER) })

    await settled(rig.client.devices.register(data))

    expect(labels(rig.sent)).toEqual([`register:${'user' in data ? A : ''}`])
    expect(rig.client.devices._currentExternalId()).toBe(A)
    expect((await rig.client.queueStats()).pending).toBe(1)
  })

  it('marks the token of the register and the held one, and unregisters the one it sent', async () => {
    const rig = await linked()
    rig.server.answer = failing({ [REGISTER]: server500(REGISTER), [UNREGISTER]: offline })

    await settled(rig.client.devices.register({ pushToken: 'ExponentPushToken[new]', user: { externalId: B, name: 'Bia' } }))

    expect(marked(rig.store).sort()).toEqual([TOKEN, 'ExponentPushToken[new]'].sort())
    expect(labels(rig.sent).filter((l) => l.startsWith('unregister'))).toEqual(['unregister:ExponentPushToken[new]'])
  })
})

describe('FS-12 a switch refused by a gate', () => {
  async function consented() {
    const rig = boot({ config: { requireConsent: true } })
    await rig.client.setConsent(true)
    await rig.client.devices.identify({ externalId: A })
    rig.sent.length = 0
    return rig
  }

  it.each([
    ['identify', (client: any) => client.devices.identify({ externalId: B })],
    ['register', (client: any) => client.devices.register({ user: { externalId: B, name: 'Bia' } })],
  ])('consent withdrawn, %s: fails closed, deletes the held events at once and unregisters when consent is back', async (operation, call) => {
    const rig = await consented()
    await rig.client.setConsent(false)
    await rig.client.devices.trackEvent('order.held')
    await rig.client.devices.trackOpen(41)
    expect((await rig.client.queueStats()).pending).toBe(2)

    const error = await settled(call(rig.client))

    expect(error.code).toBe('CONSENT_REQUIRED')
    expect(String(error.message)).toContain(`[espresso-notify] ${operation} failed`)
    expect(rig.sent).toEqual([])
    expect(rig.client.devices._currentExternalId()).toBeUndefined()
    expect(marked(rig.store)).toEqual([TOKEN])
    expect((await rig.client.queueStats()).pending).toBe(0)

    await rig.client.setConsent(true)
    await jest.advanceTimersByTimeAsync(60_000)

    expect(labels(rig.sent)).toEqual([`unregister:${TOKEN}`])
    expect(marked(rig.store)).toEqual([])
  })

  it('disabled SDK: fails closed and unregisters once it is enabled', async () => {
    const rig = await linked()
    await rig.client.disableSDK()

    const error = await settled(rig.client.devices.identify({ externalId: B }))

    expect(error.code).toBe('SDK_DISABLED')
    expect(rig.sent).toEqual([])
    expect(rig.client.devices._currentExternalId()).toBeUndefined()
    expect(marked(rig.store)).toEqual([TOKEN])

    await rig.client.enableSDK()
    await jest.advanceTimersByTimeAsync(60_000)

    expect(labels(rig.sent)).toEqual([`unregister:${TOKEN}`])
  })
})

describe('FS-13 reports of the previous user on their way', () => {
  it('waits for a send in flight; when it fails it goes once in the flush and is never sent under the new user', async () => {
    const rig = await linked()
    const flight = deferred()
    let first = true
    rig.server.answer = async (req, sdk) => {
      if (req.path === TRACK && req.body.event === 'order.flight') {
        if (first) { first = false; await flight.promise }
        return http(sdk, 503, undefined, TRACK)
      }
      return {}
    }
    const tracked = rig.client.devices.trackEvent('order.flight')
    await tick()
    const switching = rig.client.devices.identify({ externalId: B })
    await tick()
    expect(count(rig.sent, IDENTIFY)).toBe(0)
    flight.reject(new TypeError('Network request failed'))
    await Promise.all([tracked, switching])
    const upTo = rig.sent.findIndex((r) => r.path === IDENTIFY)
    await jest.advanceTimersByTimeAsync(DAY)

    expect(labels(rig.sent.slice(upTo))).not.toContain('order.flight')
    expect((await rig.client.queueStats()).pending).toBe(0)
  })

  it('removes a report that waited in the batcher and the server refused in the flush', async () => {
    const rig = await linked()
    await rig.client.devices.trackReceived(51)
    rig.server.answer = async (req, sdk) => (req.path === TRACK || req.path === BATCH ? http(sdk, 503, undefined, req.path) : {})

    await rig.client.devices.identify({ externalId: B })
    const upTo = rig.sent.findIndex((r) => r.path === IDENTIFY)
    rig.server.answer = async () => ({})
    await jest.advanceTimersByTimeAsync(DAY)

    expect(labels(rig.sent.slice(0, upTo))).toContain('order.before')
    expect(labels(rig.sent.slice(upTo))).not.toContain('received:51')
    expect(labels(rig.sent.slice(upTo))).not.toContain('order.before')
    expect(queued(rig.store)).not.toContain('"notification_id":51')
  })

  it('moves the in-app messages and the inbox to anonymous when the switch fails', async () => {
    const rig = await linked()
    const seen: Array<[string | null, string | undefined]> = []
    const hook = rig.client.devices._inApp
    const original = hook.identityChanged.bind(hook)
    hook.identityChanged = (id: string | null) => { seen.push([id, rig.client.devices._currentExternalId()]); original(id) }
    rig.server.answer = failing({ [IDENTIFY]: server500(IDENTIFY) })

    await settled(rig.client.devices.identify({ externalId: B }))

    expect(seen).toEqual([[null, A], [null, undefined]])
  })
})

describe('FS-14 the user of an earlier run', () => {
  it('stores a hash of the linked user, never the id', async () => {
    const rig = boot()
    await rig.client.devices.identify({ externalId: A })
    expect(rig.store.map.get(LINKED)).toMatch(/^[0-9a-f]{14}$/)
    expect(everything(rig.store)).not.toContain(A)
  })

  it('a new client switches for another user: the events the first one persisted are flushed, and a failure unregisters', async () => {
    const first = await linked()
    first.client.destroy()
    const second = boot({ store: first.store, answer: failing({ [IDENTIFY]: server500(IDENTIFY), [TRACK]: server500(TRACK) }) })

    await settled(second.client.devices.identify({ externalId: B }))

    expect(labels(second.sent).slice(0, 3)).toEqual(['order.before', `identify:${B}`, `unregister:${TOKEN}`])
    expect(queued(second.store)).not.toContain('order.before')
  })

  it('a new client runs no switch for the same user', async () => {
    const first = await linked()
    first.client.destroy()
    const second = boot({ store: first.store, answer: failing({ [IDENTIFY]: server500(IDENTIFY), [TRACK]: server500(TRACK) }) })

    await settled(second.client.devices.identify({ externalId: A }))

    expect(count(second.sent, UNREGISTER)).toBe(0)
    expect(second.store.map.has(LINKED)).toBe(true)
    expect(queued(second.store)).toContain('order.before')
  })

  it.each([
    ['unregister', async (client: any) => client.devices.unregister()],
    ['forgetDevice', async (client: any) => client.devices.forgetDevice()],
    ['wipeLocalData', async (client: any) => client.wipeLocalData()],
  ])('forgets the linked user on %s', async (_name, call) => {
    const rig = boot()
    await rig.client.devices.identify({ externalId: A })
    expect(rig.store.map.has(LINKED)).toBe(true)
    await call(rig.client)
    expect(rig.store.map.has(LINKED)).toBe(false)
  })

  it('remembers the user of a register', async () => {
    const rig = boot()
    await rig.client.devices.register({ user: { externalId: A, name: 'Ana' } })
    expect(rig.store.map.has(LINKED)).toBe(true)
  })

  it('keeps the mark in memory only with MemoryKeyStore: a new client has none', async () => {
    const memory = new (require('../src/index').MemoryKeyStore)()
    const first = boot({ store: memory, answer: async () => ({}) })
    await first.client.devices.identify({ externalId: A })
    first.server.answer = offline
    await settled(first.client.devices.identify({ externalId: B }))
    expect(await memory.getItem(MARK)).toBe(JSON.stringify([TOKEN]))
    first.client.destroy()

    const second = boot({ store: new (require('../src/index').MemoryKeyStore)() })
    await jest.advanceTimersByTimeAsync(60_000)

    expect(second.sent).toEqual([])
  })
})
