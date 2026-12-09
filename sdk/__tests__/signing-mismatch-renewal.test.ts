/**
 * @jest-environment node
 *
 * native-parity T137 (NPA-56, Q22 as amended by AD-295, AD-296 and AD-298): 403 `signature_device_mismatch` and 401
 * `unknown_signing_key` are typed errors; a register refused by another device id gets one checked renewal of the push
 * token (expo-notifications drops it, the token is read again, a second register goes out only when it differs), and
 * otherwise the client stops with the typed error and one fixed-code error that names the way out.
 *
 * feature: queue.typed-http-error
 * feature: security.request-signing
 */

// A module, so that its top-level names do not clash with the other test files that are scripts.
export {}

const OLD = 'ExponentPushToken[old-install]'
const NEW = 'ExponentPushToken[new-install]'

type Answer = { status: number; body?: unknown }

function refusal(status: number, code: string): Answer {
  return { status, body: { error: code, code } }
}
const MISMATCH = refusal(403, 'signature_device_mismatch')

/**
 * A client over a fake server. `answers` are the replies to the successive requests (the last one repeats); the
 * expo-notifications mock hands out `tokens`, one per call of `getExpoPushTokenAsync` (the last one repeats). The
 * client starts with `OLD`, and that call is only made by the renewal.
 */
function boot(options: { answers: Answer[]; tokens?: string[]; unregister?: 'ok' | 'missing' | 'throws'; renew?: boolean }) {
  jest.resetModules()
  const unregister = jest.fn().mockResolvedValue(undefined)
  const notifications: Record<string, unknown> = {
    getExpoPushTokenAsync: jest.fn(),
  }
  const queue = [...(options.tokens ?? [OLD])]
  ;(notifications.getExpoPushTokenAsync as jest.Mock).mockImplementation(async () => ({ data: queue.length > 1 ? queue.shift() : queue[0] }))
  if (options.unregister === 'throws') unregister.mockRejectedValue(new Error('registration not possible'))
  if (options.unregister !== 'missing') notifications.unregisterForNotificationsAsync = unregister
  jest.doMock('react-native', () => ({ Platform: { OS: 'ios', Version: 17 }, AppState: { currentState: 'active', addEventListener: jest.fn(() => ({ remove: jest.fn() })) } }), { virtual: true })
  jest.doMock('expo-notifications', () => notifications, { virtual: true })

  const sdk = require('../src/index')
  const sent: Array<{ path: string; body: any }> = []
  let index = 0
  const fetchMock = jest.fn(async (url: string, init: any) => {
    sent.push({ path: String(url).replace(/^.*?(\/v1\/)/, '$1'), body: init?.body ? JSON.parse(init.body) : undefined })
    const answer = options.answers[Math.min(index++, options.answers.length - 1)]
    const text = answer.body === undefined ? '' : JSON.stringify(answer.body)
    return { ok: answer.status >= 200 && answer.status < 300, status: answer.status, statusText: 'x', text: () => Promise.resolve(text) }
  })
  ;(globalThis as any).fetch = fetchMock

  const provider = new sdk.ExpoPushProvider()
  const client = new sdk.PushClient({
    projectId: 'pk_live_mismatch',
    pushToken: OLD,
    platform: 'ios',
    provider: 'expo',
    autoTrack: false,
    privateTransport: 'js',
    ...(options.renew === false ? {} : { renewPushToken: (refused: string) => provider.renewToken(refused) }),
  })
  const registers = () => sent.filter((c) => c.path === '/v1/devices/register')
  return { sdk, client, provider, unregister, notifications, sent, registers }
}

async function fails(call: Promise<unknown>): Promise<any> {
  try {
    await call
  } catch (error) {
    return error
  }
  throw new Error('the call did not reject')
}

let errorLog: jest.SpyInstance
beforeEach(() => {
  errorLog = jest.spyOn(console, 'error').mockImplementation(() => undefined)
})
afterEach(() => errorLog.mockRestore())

describe('the two signing refusals are typed (NPA-56)', () => {
  it('maps 403 signature_device_mismatch and 401 unknown_signing_key to their classes, which are HTTP errors', async () => {
    const mismatch = boot({ answers: [MISMATCH], renew: false })
    const a = await fails(mismatch.client.devices.identify({ externalId: 'u1' }))
    expect(a).toBeInstanceOf(mismatch.sdk.EspressoNotifySignatureDeviceMismatchError)
    expect(a).toBeInstanceOf(mismatch.sdk.EspressoNotifyHttpError)
    expect(a.name).toBe('EspressoNotifySignatureDeviceMismatchError')
    expect(a.status).toBe(403)
    expect(a.code).toBe('signature_device_mismatch')
    expect(a.path).toBe('/v1/devices/identify')

    const unknown = boot({ answers: [refusal(401, 'unknown_signing_key')], renew: false })
    const b = await fails(unknown.client.devices.register({}))
    expect(b).toBeInstanceOf(unknown.sdk.EspressoNotifyUnknownSigningKeyError)
    expect(b).toBeInstanceOf(unknown.sdk.EspressoNotifyHttpError)
    expect(b.name).toBe('EspressoNotifyUnknownSigningKeyError')
    expect(b.status).toBe(401)
    expect(b.code).toBe('unknown_signing_key')
  })

  it('keeps the generic error for any other 403 or 401 code, and for the same code with another status', async () => {
    const cases: Array<[number, string]> = [
      [403, 'device_mismatch'],
      [403, 'identity_verification_failed'],
      [401, 'signature_expired'],
      [401, 'invalid_signature'],
      [401, 'signature_device_mismatch'],
      [403, 'unknown_signing_key'],
    ]
    for (const [status, code] of cases) {
      const { sdk, client } = boot({ answers: [refusal(status, code)], renew: false })
      const error = await fails(client.devices.updateMetadata({ a: 1 }))
      expect(error).toBeInstanceOf(sdk.EspressoNotifyHttpError)
      expect(error).not.toBeInstanceOf(sdk.EspressoNotifySignatureDeviceMismatchError)
      expect(error).not.toBeInstanceOf(sdk.EspressoNotifyUnknownSigningKeyError)
      expect(error.constructor).toBe(sdk.EspressoNotifyHttpError)
      expect(error.code).toBe(code)
    }
  })

  it('surfaces the typed error of another signed call with no unregister and no retry', async () => {
    const { sdk, client, sent, unregister } = boot({ answers: [MISMATCH] })
    const error = await fails(client.devices.identify({ externalId: 'u1' }))
    expect(error).toBeInstanceOf(sdk.EspressoNotifySignatureDeviceMismatchError)
    expect(sent).toHaveLength(1)
    expect(unregister).not.toHaveBeenCalled()
    expect(errorLog).not.toHaveBeenCalled()
  })
})

describe('a register refused with 403 signature_device_mismatch (Q22, AD-298)', () => {
  it('a different token after unregisterForNotificationsAsync: one unregister, one new register with the new token', async () => {
    const { client, registers, unregister } = boot({ answers: [MISMATCH, { status: 200, body: { success: true } }], tokens: [NEW] })

    const result = await client.devices.register({})

    expect(result).toEqual({ success: true })
    expect(unregister).toHaveBeenCalledTimes(1)
    expect(registers()).toHaveLength(2)
    expect(registers()[0].body.pushToken).toBe(OLD)
    expect(registers()[1].body.pushToken).toBe(NEW)
    expect(registers()[1].body.provider).toBe('expo')
    expect(client.pushToken).toBe(NEW)
    expect(errorLog).not.toHaveBeenCalled()
  })

  it('the same token: no second register, the typed error, one logged error that names the dashboard and the secret-key erase', async () => {
    const { sdk, client, registers, unregister, sent } = boot({ answers: [MISMATCH], tokens: [OLD] })

    const error = await fails(client.devices.register({}))

    expect(error).toBeInstanceOf(sdk.EspressoNotifySignatureDeviceMismatchError)
    expect(unregister).toHaveBeenCalledTimes(1)
    expect(registers()).toHaveLength(1)
    expect(client.pushToken).toBe(OLD)
    expect(errorLog).toHaveBeenCalledTimes(1)
    const text = String(errorLog.mock.calls[0][0])
    expect(text).toContain('SIGNATURE_DEVICE_MISMATCH')
    expect(text).toContain('dashboard')
    expect(text).toContain('DELETE /v1/devices')
    expect(text).toContain('secret key')
    expect(text).not.toContain(OLD)
  })

  it('stops for good: a later register of the refused token sends nothing and logs nothing more', async () => {
    const { client, registers, unregister } = boot({ answers: [MISMATCH], tokens: [OLD] })
    await fails(client.devices.register({}))

    const again = await fails(client.devices.register({}))

    expect(again.code).toBe('signature_device_mismatch')
    expect(registers()).toHaveLength(1)
    expect(unregister).toHaveBeenCalledTimes(1)
    expect(errorLog).toHaveBeenCalledTimes(1)
  })

  it('unregisterForNotificationsAsync missing: the typed error, no second register', async () => {
    const { sdk, client, registers, notifications } = boot({ answers: [MISMATCH], tokens: [NEW], unregister: 'missing' })

    const error = await fails(client.devices.register({}))

    expect(error).toBeInstanceOf(sdk.EspressoNotifySignatureDeviceMismatchError)
    expect(registers()).toHaveLength(1)
    expect(notifications.getExpoPushTokenAsync).not.toHaveBeenCalled()
    expect(errorLog).toHaveBeenCalledTimes(1)
  })

  it('unregisterForNotificationsAsync throwing: the typed error, no second register, the token is not read again', async () => {
    const { sdk, client, registers, unregister, notifications } = boot({ answers: [MISMATCH], tokens: [NEW], unregister: 'throws' })

    const error = await fails(client.devices.register({}))

    expect(error).toBeInstanceOf(sdk.EspressoNotifySignatureDeviceMismatchError)
    expect(unregister).toHaveBeenCalledTimes(1)
    expect(registers()).toHaveLength(1)
    expect(notifications.getExpoPushTokenAsync).not.toHaveBeenCalled()
    expect(errorLog).toHaveBeenCalledTimes(1)
  })

  it('no way to renew the token: the typed error, one register, the logged error', async () => {
    const { sdk, client, registers } = boot({ answers: [MISMATCH], renew: false })

    const error = await fails(client.devices.register({}))

    expect(error).toBeInstanceOf(sdk.EspressoNotifySignatureDeviceMismatchError)
    expect(registers()).toHaveLength(1)
    expect(errorLog).toHaveBeenCalledTimes(1)
  })

  it('the second register refused: it stops, no third register, one logged error', async () => {
    const { sdk, client, registers, unregister } = boot({ answers: [MISMATCH], tokens: [NEW] })

    const error = await fails(client.devices.register({}))

    expect(error).toBeInstanceOf(sdk.EspressoNotifySignatureDeviceMismatchError)
    expect(registers()).toHaveLength(2)
    expect(unregister).toHaveBeenCalledTimes(1)
    expect(errorLog).toHaveBeenCalledTimes(1)

    const later = await fails(client.devices.register({}))
    expect(later.code).toBe('signature_device_mismatch')
    expect(registers()).toHaveLength(2)
    expect(unregister).toHaveBeenCalledTimes(1)
  })

  it('the renewal is made once: a mismatch after it asks nothing again', async () => {
    const { client, registers, unregister } = boot({ answers: [MISMATCH, { status: 200, body: {} }, MISMATCH], tokens: [NEW, 'ExponentPushToken[third]'] })
    await client.devices.register({})

    const error = await fails(client.devices.register({ pushToken: 'ExponentPushToken[other]' }))

    expect(error.code).toBe('signature_device_mismatch')
    expect(unregister).toHaveBeenCalledTimes(1)
    expect(registers()).toHaveLength(3)
  })

  it('a refusal that is not the mismatch (5xx) after the renewal surfaces as it is and keeps the new token', async () => {
    const { client, registers } = boot({ answers: [MISMATCH, { status: 500, body: { error: 'internal' } }], tokens: [NEW] })

    const error = await fails(client.devices.register({}))

    expect(error.status).toBe(500)
    expect(registers()).toHaveLength(2)
    expect(client.pushToken).toBe(NEW)
    expect(errorLog).not.toHaveBeenCalled()
  })

  it('401 unknown_signing_key: no unregister, no token change, no retry', async () => {
    const { sdk, client, registers, unregister, notifications } = boot({ answers: [refusal(401, 'unknown_signing_key')], tokens: [NEW] })

    const error = await fails(client.devices.register({}))

    expect(error).toBeInstanceOf(sdk.EspressoNotifyUnknownSigningKeyError)
    expect(unregister).not.toHaveBeenCalled()
    expect(notifications.getExpoPushTokenAsync).not.toHaveBeenCalled()
    expect(registers()).toHaveLength(1)
    expect(client.pushToken).toBe(OLD)
    expect(errorLog).not.toHaveBeenCalled()
  })

  it('another 403 or 401 code on register keeps the generic error and renews nothing', async () => {
    for (const [status, code] of [[403, 'device_mismatch'], [401, 'invalid_signature']] as Array<[number, string]>) {
      const { sdk, client, registers, unregister } = boot({ answers: [refusal(status, code)], tokens: [NEW] })
      const error = await fails(client.devices.register({}))
      expect(error.constructor).toBe(sdk.EspressoNotifyHttpError)
      expect(unregister).not.toHaveBeenCalled()
      expect(registers()).toHaveLength(1)
    }
  })
})
