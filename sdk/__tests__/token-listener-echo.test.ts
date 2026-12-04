/**
 * @jest-environment jsdom
 *
 * feature: registration.token-rotation
 *
 * The token listener of ExpoPushProvider must never read a token from expo-notifications.
 *
 * expo-notifications emits `onDevicePushToken` AFTER `getDevicePushTokenAsync` resolved (Swift: `didRegister`, Kotlin:
 * `promise.resolve(token)` then `onNewToken(token)`), and `getExpoPushTokenAsync` calls `getDevicePushTokenAsync` unless
 * it gets `options.devicePushToken`. A listener that asks for the Expo token without that option therefore sets off
 * its own event again, for ever. The fake module below does exactly that, and stops the loop at STOP native reads so a
 * failure is a number and not a hung test.
 */
const STOP = 50

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

interface Fake {
  native: number
  asked: any[]
  deviceToken: string
  failing: boolean
  delay: number
  emit(raw: any, type?: string): void
  notifications: any
}

function load(options: Record<string, unknown> = { expoProjectId: 'eas-project' }) {
  jest.resetModules()
  const listeners = new Set<(t: any) => void>()
  const fake: Fake = {
    native: 0,
    asked: [],
    deviceToken: 'apns-A',
    failing: false,
    delay: 5,
    emit: (raw, type = 'ios') => listeners.forEach((l) => l({ type, data: raw })),
    notifications: null,
  }
  const getDevicePushTokenAsync = () => new Promise<any>((resolve) => {
    fake.native++
    const token = fake.deviceToken
    // The native module resolves, and the event comes as a later task.
    setTimeout(() => {
      resolve({ type: 'ios', data: token })
      if (fake.native < STOP) setTimeout(() => fake.emit(token), 0)
    }, 0)
  })
  fake.notifications = {
    requestPermissionsAsync: jest.fn(),
    getDevicePushTokenAsync,
    getExpoPushTokenAsync: async (o: any = {}) => {
      fake.asked.push(o)
      const device = o.devicePushToken || (await getDevicePushTokenAsync())
      await sleep(fake.delay)
      if (fake.failing) throw new Error('offline')
      return { type: 'expo', data: `ExponentPushToken[${device.data}]` }
    },
    addPushTokenListener: (l: (t: any) => void) => {
      listeners.add(l)
      return { remove: () => { listeners.delete(l) } }
    },
  }
  jest.doMock('expo-notifications', () => fake.notifications, { virtual: true })
  jest.doMock('react-native', () => ({ Platform: { OS: 'ios' } }), { virtual: true })
  const { ExpoPushProvider } = require('../src/index')
  const provider = new ExpoPushProvider(options)
  const cb = jest.fn()
  return { fake, provider, cb, subscribe: () => provider.onTokenRefresh(cb) as () => void }
}

describe('ExpoPushProvider token listener: no loop (feature: registration.token-rotation)', () => {
  it('hands the device token of the event to Expo and reads no token from the native module', async () => {
    const { fake, provider, cb, subscribe } = load()
    await provider.getToken()
    await sleep(30)
    const off = subscribe()
    const before = fake.native

    fake.deviceToken = 'apns-B'
    fake.emit('apns-B')
    await sleep(100)
    off()

    expect(fake.native - before).toBe(0)
    expect(fake.asked[fake.asked.length - 1]).toEqual({ projectId: 'eas-project', devicePushToken: { type: 'ios', data: 'apns-B' } })
    expect(cb).toHaveBeenCalledTimes(1)
    expect(cb).toHaveBeenCalledWith({ token: 'ExponentPushToken[apns-B]', provider: 'expo' })
  })

  it('stays quiet when the app itself reads a token while subscribed (the echo of that read)', async () => {
    const { fake, provider, cb, subscribe } = load()
    await provider.getToken()
    await sleep(30)
    const off = subscribe()
    const nativeBefore = fake.native
    const askedBefore = fake.asked.length

    await fake.notifications.getExpoPushTokenAsync({ projectId: 'eas-project' })
    await sleep(200)
    off()

    expect(fake.native - nativeBefore).toBe(1) // the app's own read; the listener adds none
    expect(fake.asked.length - askedBefore).toBeLessThanOrEqual(2) // the app's call and at most one answer to the echo
    expect(cb).not.toHaveBeenCalled()
  })

  it('reads nothing from the native module when Expo does not answer', async () => {
    const { fake, provider, cb, subscribe } = load()
    await provider.getToken()
    await sleep(30)
    const off = subscribe()
    const before = fake.native

    fake.failing = true
    fake.emit('apns-A')
    await sleep(100)
    off()

    expect(fake.native - before).toBe(0)
    expect(cb).not.toHaveBeenCalled()
  })

  it('asks Expo once for the same device token while the answer is on its way', async () => {
    const { fake, cb, subscribe } = load()
    const off = subscribe()

    fake.emit('apns-B')
    fake.emit('apns-B')
    fake.emit('apns-B')
    await sleep(100)
    off()

    expect(fake.asked).toHaveLength(1)
    expect(cb).toHaveBeenCalledTimes(1)
  })

  it('does not ask Expo again for a device token it already answered for', async () => {
    const { fake, cb, subscribe } = load()
    const off = subscribe()

    fake.emit('apns-B')
    await sleep(60)
    fake.emit('apns-B')
    await sleep(60)
    off()

    expect(fake.asked).toHaveLength(1)
    expect(cb).toHaveBeenCalledTimes(1)
  })

  it('retries after a failed request: the next event of the same device token is not swallowed', async () => {
    const { fake, cb, subscribe } = load()
    const off = subscribe()

    fake.failing = true
    fake.emit('apns-B')
    await sleep(60)
    expect(cb).not.toHaveBeenCalled()

    fake.failing = false
    fake.emit('apns-B')
    await sleep(60)
    off()

    expect(fake.asked).toHaveLength(2)
    expect(cb).toHaveBeenCalledTimes(1)
    expect(cb).toHaveBeenCalledWith({ token: 'ExponentPushToken[apns-B]', provider: 'expo' })
  })

  it('delivers only the answer for the newest device token when two rotations overlap', async () => {
    const { fake, cb, subscribe } = load()
    const off = subscribe()

    fake.emit('apns-B')
    fake.emit('apns-C')
    await sleep(100)
    off()

    expect(cb).toHaveBeenCalledTimes(1)
    expect(cb).toHaveBeenCalledWith({ token: 'ExponentPushToken[apns-C]', provider: 'expo' })
  })

  it('a failed older request does not drop the answer of the same device token asked again', async () => {
    const { fake, cb, subscribe } = load()
    const off = subscribe()

    fake.failing = true
    fake.emit('apns-B')
    fake.emit('apns-C')
    fake.failing = false
    fake.emit('apns-B')
    await sleep(100)
    off()

    expect(cb).toHaveBeenCalledTimes(1)
    expect(cb).toHaveBeenCalledWith({ token: 'ExponentPushToken[apns-B]', provider: 'expo' })
  })

  it('does not remember an answer that came after unsubscribe: the next subscription still gets the rotation', async () => {
    const { fake, cb, subscribe } = load()
    const off = subscribe()

    fake.emit('apns-B')
    off()
    await sleep(60)
    expect(cb).not.toHaveBeenCalled()

    const off2 = subscribe()
    fake.emit('apns-B')
    await sleep(60)
    off2()

    expect(cb).toHaveBeenCalledTimes(1)
    expect(cb).toHaveBeenCalledWith({ token: 'ExponentPushToken[apns-B]', provider: 'expo' })
  })

  it('ignores an event without a token', async () => {
    const { fake, cb, subscribe } = load()
    const off = subscribe()

    fake.emit('')
    fake.emit(undefined)
    fake.emit({ endpoint: 'https://example.test' })
    await sleep(40)
    off()

    expect(fake.asked).toHaveLength(0)
    expect(cb).not.toHaveBeenCalled()
  })

  it('without a project id it still passes the device token (Expo infers the project)', async () => {
    const { fake, cb, subscribe } = load({})
    const off = subscribe()

    fake.emit('apns-B')
    await sleep(60)
    off()

    expect(fake.asked).toEqual([{ devicePushToken: { type: 'ios', data: 'apns-B' } }])
    expect(cb).toHaveBeenCalledTimes(1)
  })
})

describe("ExpoPushProvider token listener, tokenStrategy 'device'", () => {
  it('does not report the echo of the token getToken() returned as a rotation', async () => {
    const { fake, provider, cb, subscribe } = load({ tokenStrategy: 'device' })
    const off = subscribe()

    await provider.getToken()
    await sleep(60)
    off()

    expect(fake.native).toBe(1)
    expect(cb).not.toHaveBeenCalled()
  })

  it('reports a different device token once, and a token that comes back after another one', async () => {
    const { fake, provider, cb, subscribe } = load({ tokenStrategy: 'device' })
    const off = subscribe()
    await provider.getToken()
    await sleep(30)

    fake.emit('apns-B')
    fake.emit('apns-B')
    fake.emit('apns-A')
    off()

    expect(cb.mock.calls).toEqual([
      [{ token: 'apns-B', provider: 'apns' }],
      [{ token: 'apns-A', provider: 'apns' }],
    ])
  })

  it('maps the platform of the event: fcm on Android', async () => {
    const { fake, cb, subscribe } = load({ tokenStrategy: 'device' })
    const off = subscribe()

    fake.emit('fcm-1', 'android')
    off()

    expect(cb).toHaveBeenCalledWith({ token: 'fcm-1', provider: 'fcm' })
  })

  it('ignores an event without a token', async () => {
    const { fake, cb, subscribe } = load({ tokenStrategy: 'device' })
    const off = subscribe()

    fake.emit('')
    fake.emit(undefined)
    off()

    expect(cb).not.toHaveBeenCalled()
  })
})
