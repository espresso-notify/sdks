// feature: tracking.on-opened-callback
/**
 * @jest-environment jsdom
 *
 * security-audit-fixes-run2-front3, NV-13 (FE-21): the SDK treats as a tap on an Espresso Notify message ONLY a
 * response whose push data carries the id the server writes (`notificationId`, a positive whole number). Any other
 * response of expo-notifications (a local notification, a push of another sender, an Intent another app started) is
 * not touched: no handler of `onNotificationOpened`, no `push_open` trigger of the in-app messages, no deep link,
 * and no `opened`, `clicked` or `dismissed` event.
 */

const flushPromises = () => new Promise((r) => setTimeout(r, 0))

const DEFAULT_ACTION = 'expo.modules.notifications.actions.DEFAULT'
const DISMISS_ACTION = 'expo.modules.notifications.actions.DISMISS'
const PUSH_TOKEN = 'ExponentPushToken[abc]'

/** An expo-notifications response, shaped as the library delivers it. */
function response(
  data: Record<string, unknown> | undefined,
  extra: { id?: string | null; action?: string; date?: number } = {},
) {
  return {
    actionIdentifier: extra.action ?? DEFAULT_ACTION,
    notification: {
      date: extra.date ?? 1_700_000_000,
      request: { identifier: extra.id === undefined ? 'req-1' : extra.id, content: { data } },
    },
  }
}

function expoMock(opts: { last?: any } = {}) {
  const listeners: Array<(r: any) => void> = []
  const mod: any = {
    DEFAULT_ACTION_IDENTIFIER: DEFAULT_ACTION,
    DISMISS_ACTION_IDENTIFIER: DISMISS_ACTION,
    addNotificationResponseReceivedListener: jest.fn((cb: (r: any) => void) => {
      listeners.push(cb)
      return { remove: jest.fn() }
    }),
    addNotificationReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
    getLastNotificationResponseAsync: jest.fn().mockResolvedValue(opts.last ?? null),
  }
  return { mod, fire: (r: any) => listeners.forEach((l) => l(r)) }
}

const fetchMock = jest.fn()
const openURL = jest.fn().mockResolvedValue(true)

function makeClient(expo: ReturnType<typeof expoMock>, extra: Record<string, unknown> = {}) {
  jest.resetModules()
  fetchMock.mockReset()
  openURL.mockClear()
  fetchMock.mockResolvedValue({ ok: true, text: async () => '' })
  ;(globalThis as any).fetch = fetchMock
  jest.doMock('expo-notifications', () => expo.mod, { virtual: true })
  jest.doMock('react-native', () => ({ Platform: { OS: 'ios', Version: 17 }, AppState: null, Linking: { openURL } }), { virtual: true })
  const sdk = require('../src/index')
  const client = new sdk.PushClient({ projectId: 'pk_live_test', pushToken: PUSH_TOKEN, platform: 'ios', ...extra })
  const pushOpened = jest.spyOn(client._inApp.api.control, 'pushOpened')
  return { client, pushOpened }
}

/** Every delivery event posted so far (single and batch route). */
function tracked(): any[] {
  return fetchMock.mock.calls.flatMap(([url, init]) => {
    if (String(url).endsWith('/v1/notifications/track')) return [JSON.parse(init.body)]
    if (String(url).endsWith('/v1/notifications/track/batch')) return JSON.parse(init.body).events
    return []
  })
}

describe('a tap on an Espresso Notify push', () => {
  it('fires the handler, the in-app trigger, the opened event and the deep link', async () => {
    const expo = expoMock()
    const { client, pushOpened } = makeClient(expo, { handleDeepLinks: true, deepLinkAllowList: ['myapp://'] })
    const handler = jest.fn()
    client.onNotificationOpened(handler)

    expo.fire(response({ notificationId: '42', url: 'myapp://orders/1' }))
    await flushPromises()

    expect(handler).toHaveBeenCalledTimes(1)
    expect(handler.mock.calls[0][0]).toMatchObject({ notificationId: '42', url: 'myapp://orders/1' })
    expect(pushOpened).toHaveBeenCalledTimes(1)
    expect(tracked()).toEqual([{ notification_id: 42, event: 'opened', push_token: PUSH_TOKEN }])
    expect(openURL).toHaveBeenCalledWith('myapp://orders/1')
  })

  it('fires the clicked event, the handler and the trigger for a button of it', async () => {
    const expo = expoMock()
    const { client, pushOpened } = makeClient(expo)
    const handler = jest.fn()
    client.onNotificationOpened(handler)

    expo.fire(response({ notificationId: '42' }, { action: 'reply' }))
    await flushPromises()

    expect(handler).toHaveBeenCalledTimes(1)
    expect(pushOpened).toHaveBeenCalledTimes(1)
    expect(tracked()).toEqual([{ notification_id: 42, event: 'clicked', action_id: 'reply', push_token: PUSH_TOKEN }])
  })

  it('fires everything for the push that launched the app, read at start', async () => {
    const expo = expoMock({ last: response({ notificationId: '77', url: 'myapp://a' }, { id: 'launch' }) })
    const { client, pushOpened } = makeClient(expo)
    await flushPromises()
    const handler = jest.fn()
    client.onNotificationOpened(handler)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(handler.mock.calls[0][0]).toMatchObject({ notificationId: '77' })
    expect(pushOpened).toHaveBeenCalledTimes(1)
    expect(tracked()).toEqual([{ notification_id: 77, event: 'opened', push_token: PUSH_TOKEN }])
  })

  it('records dismissed for a dismissal of it', async () => {
    const expo = expoMock()
    const { client } = makeClient(expo)
    expo.fire(response({ notificationId: '42' }, { action: DISMISS_ACTION }))
    await flushPromises()
    await client.flush() // dismissed waits a random 0 to 30 s; flush() sends what waits

    expect(tracked()).toEqual([{ notification_id: 42, event: 'dismissed', push_token: PUSH_TOKEN }])
  })
})

describe('a response that is not a tap on an Espresso Notify push', () => {
  /** Each is a response the app could get with no Espresso push behind it. */
  const FOREIGN: Array<[string, Record<string, unknown> | undefined]> = [
    ['a local notification (scheduleNotificationAsync, no id)', { screen: 'orders', url: 'myapp://orders/1' }],
    ['a notification with no data at all', undefined],
    ['an id of 0', { notificationId: '0' }],
    ['a negative id', { notificationId: '-5' }],
    ['an id with letters', { notificationId: 'abc' }],
    ['an id that is a number in text form with an exponent', { notificationId: '1e3' }],
    ['an id with a suffix', { notificationId: '42; drop table' }],
    ['an id with a leading zero', { notificationId: '042' }],
    ['an id that is too long to be an id', { notificationId: '12345678901234567890' }],
    ['a decimal id', { notificationId: 1.5 }],
    ['an id of 0 as a number', { notificationId: 0 }],
    ['a negative id as a number', { notificationId: -5 }],
    ['an id of 16 digits', { notificationId: '1234567890123456' }],
    ['an id with a prefix', { notificationId: 'x42' }],
    ['an id that is a list that reads as a number', { notificationId: [5] }],
    ['an unsafe number id', { notificationId: 2 ** 60 }],
    ['an id that is an object', { notificationId: { $gt: 0 } }],
    ['an id that is a boolean', { notificationId: true }],
    ['an empty id', { notificationId: '' }],
    ['the legacy key with a forged value', { notification_id: 'x' }],
    ['the legacy key with a well-formed value (no longer read, owner decision of 2026-11-30)', { notification_id: 7 }],
    ['the legacy key as text of digits', { notification_id: '7' }],
  ]

  it.each(FOREIGN)('fires nothing for %s', async (_name, data) => {
    const expo = expoMock()
    const { client, pushOpened } = makeClient(expo, { handleDeepLinks: true, deepLinkAllowList: ['myapp://'] })
    const handler = jest.fn()
    client.onNotificationOpened(handler)

    expo.fire(response(data))
    expo.fire(response(data, { action: 'reply', id: 'req-2' }))
    expo.fire(response(data, { action: DISMISS_ACTION, id: 'req-3' }))
    await flushPromises()
    await client.flush()

    expect(handler).not.toHaveBeenCalled()
    expect(pushOpened).not.toHaveBeenCalled()
    expect(tracked()).toEqual([])
    expect(openURL).not.toHaveBeenCalled()
  })

  it('fires nothing for a local notification that launched the app, and keeps nothing for a handler added later', async () => {
    const expo = expoMock({ last: response({ screen: 'orders' }, { id: 'local-launch' }) })
    const { client, pushOpened } = makeClient(expo)
    await flushPromises()
    const handler = jest.fn()
    client.onNotificationOpened(handler)
    await flushPromises()

    expect(handler).not.toHaveBeenCalled()
    expect(pushOpened).not.toHaveBeenCalled()
    expect(tracked()).toEqual([])
  })

  it('still fires everything for an Espresso push after a foreign one', async () => {
    const expo = expoMock()
    const { client, pushOpened } = makeClient(expo)
    const handler = jest.fn()
    client.onNotificationOpened(handler)

    expo.fire(response({ screen: 'orders' }, { id: 'local-1' }))
    expo.fire(response({ notificationId: '9' }, { id: 'push-1' }))
    await flushPromises()

    expect(handler).toHaveBeenCalledTimes(1)
    expect(handler.mock.calls[0][0]).toMatchObject({ notificationId: '9' })
    expect(pushOpened).toHaveBeenCalledTimes(1)
    expect(tracked()).toEqual([{ notification_id: 9, event: 'opened', push_token: PUSH_TOKEN }])
  })

  it('is as before for a launcher-only response (no identifier, no id)', async () => {
    const launcherOnly = response({ start_reason: 3, anim_from_item_click: true }, { id: null, date: 0 })
    const expo = expoMock({ last: launcherOnly })
    const { client, pushOpened } = makeClient(expo)
    await flushPromises()
    const handler = jest.fn()
    client.onNotificationOpened(handler)
    expo.fire(launcherOnly)
    await flushPromises()

    expect(handler).not.toHaveBeenCalled()
    expect(pushOpened).not.toHaveBeenCalled()
    expect(tracked()).toEqual([])
  })
})

describe('React Native CLI mode', () => {
  it('fires nothing for a notification of notify-kit that carries no Espresso id, and everything for one that does', async () => {
    jest.resetModules()
    fetchMock.mockReset()
    fetchMock.mockResolvedValue({ ok: true, text: async () => '' })
    ;(globalThis as any).fetch = fetchMock
    const listeners: Array<(e: any) => void> = []
    jest.doMock('react-native-notify-kit', () => ({
      default: {
        onForegroundEvent: (cb: any) => { listeners.push(cb); return () => undefined },
        getInitialNotification: () => Promise.resolve(null),
      },
      EventType: { PRESS: 1, ACTION_PRESS: 2, DISMISSED: 3, DELIVERED: 4 },
    }), { virtual: true })
    jest.doMock('expo-notifications', () => { throw new Error('not found') }, { virtual: true })
    jest.doMock('react-native', () => ({ Platform: { OS: 'android', Version: 34 }, AppState: null }), { virtual: true })
    const sdk = require('../src/index')
    const client = new sdk.PushClient({ projectId: 'pk_live_test', pushToken: PUSH_TOKEN, platform: 'android' })
    const pushOpened = jest.spyOn(client._inApp.api.control, 'pushOpened')
    const handler = jest.fn()
    client.onNotificationOpened(handler)

    for (const l of listeners) {
      l({ type: 1, detail: { notification: { id: 'a', data: { screen: 'orders' } } } })
      l({ type: 1, detail: { notification: { id: 'b', data: { notificationId: 'nope' } } } })
    }
    await flushPromises()
    await client.flush()
    expect(handler).not.toHaveBeenCalled()
    expect(pushOpened).not.toHaveBeenCalled()
    expect(tracked()).toEqual([])

    for (const l of listeners) l({ type: 1, detail: { notification: { id: 'c', data: { notificationId: '5' } } } })
    await flushPromises()
    expect(handler).toHaveBeenCalledTimes(1)
    expect(pushOpened).toHaveBeenCalledTimes(1)
    expect(tracked()).toEqual([{ notification_id: 5, event: 'opened', push_token: PUSH_TOKEN }])
  })
})

describe('an adapter of the app (config.displayAdapter)', () => {
  /** A client with an adapter that reports what a test hands it; `reportsData` decides whether it has `onOpened`. */
  function withAdapter(reportsData: boolean) {
    jest.resetModules()
    fetchMock.mockReset()
    fetchMock.mockResolvedValue({ ok: true, text: async () => '' })
    ;(globalThis as any).fetch = fetchMock
    jest.doMock('expo-notifications', () => { throw new Error('not found') }, { virtual: true })
    jest.doMock('react-native', () => ({ Platform: { OS: 'ios', Version: 17 }, AppState: null }), { virtual: true })
    const sdk = require('../src/index')
    const calls: { open: any; response: any; received: any; dismissed: any } = { open: null, response: null, received: null, dismissed: null }
    const adapter: any = {
      onResponse: (cb: any) => { calls.response = cb; return () => undefined },
      onReceived: (cb: any) => { calls.received = cb; return () => undefined },
      onDismissed: (cb: any) => { calls.dismissed = cb; return () => undefined },
      supportsCategories: () => false,
      setCategories: async () => undefined,
    }
    if (reportsData) adapter.onOpened = (cb: any) => { calls.open = cb; return () => undefined }
    const client = new sdk.PushClient({ projectId: 'pk_live_test', pushToken: PUSH_TOKEN, platform: 'ios', displayAdapter: adapter })
    const pushOpened = jest.spyOn(client._inApp.api.control, 'pushOpened')
    return { client, calls, pushOpened }
  }

  it('that reports the data of a tap: only an Espresso id reaches the handler and the trigger', async () => {
    const { client, calls, pushOpened } = withAdapter(true)
    const handler = jest.fn()
    client.onNotificationOpened(handler)

    calls.open({ notificationId: 'forged', data: { screen: 'a' } })
    calls.open({ data: { screen: 'a' } })
    expect(handler).not.toHaveBeenCalled()
    expect(pushOpened).not.toHaveBeenCalled()

    calls.open({ notificationId: 12, data: { screen: 'a' } })
    expect(handler).toHaveBeenCalledTimes(1)
    expect(pushOpened).toHaveBeenCalledTimes(1)
  })

  it('that reports only the response: only an Espresso id reaches the handler and the trigger', async () => {
    const { client, calls, pushOpened } = withAdapter(false)
    const handler = jest.fn()
    client.onNotificationOpened(handler)

    calls.response({ notificationId: 'forged' })
    calls.response({})
    expect(handler).not.toHaveBeenCalled()
    expect(pushOpened).not.toHaveBeenCalled()

    calls.response({ notificationId: '12' })
    expect(handler).toHaveBeenCalledTimes(1)
    expect(pushOpened).toHaveBeenCalledTimes(1)
  })

  it('records received and dismissed only for an Espresso id', async () => {
    const { client, calls } = withAdapter(true)
    calls.received({ notificationId: 'forged' })
    calls.dismissed({ notificationId: 'forged' })
    calls.received({ notificationId: 0 })
    calls.dismissed({ notificationId: 0 })
    await client.flush()
    expect(tracked()).toEqual([])

    calls.received({ notificationId: '31' })
    calls.dismissed({ notificationId: '32' })
    await client.flush()
    expect(tracked().map((e) => [e.notification_id, e.event]).sort()).toEqual([[31, 'received'], [32, 'dismissed']])
  })
})

describe('isEspressoNotificationId', () => {
  const { isEspressoNotificationId } = require('../src/tap-origin')

  it.each([['1'], ['42'], ['999999999999999'], [1], [42], [Number.MAX_SAFE_INTEGER]])('accepts %p', (id) => {
    expect(isEspressoNotificationId(id)).toBe(true)
  })

  it.each([
    [undefined], [null], [''], ['0'], ['-1'], ['01'], ['1.5'], ['1e3'], [' 1'], ['1 '], ['1\n'], ['a1'], ['1a'], ['1234567890123456'],
    [0], [-1], [1.5], [NaN], [Infinity], [2 ** 53], [true], [[5]], [{ toString: () => '5' }], [() => '5'],
  ])('refuses %p', (id) => {
    expect(isEspressoNotificationId(id)).toBe(false)
  })
})

// A module, not a script: ts-jest type-checks script files in one shared scope, where two of them declaring the same
// top-level name (flushPromises) fail to compile.
export {}
