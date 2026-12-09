/**
 * @jest-environment node
 *
 * native-parity T135 (NPA-54, AD-298): `wipeLocalData` clears the user data at once and makes ONE `DELETE /v1/devices`
 * for the device: the old `device_id` only (never the push token), signed with the current key where signing applies,
 * with the identity token the client held for the old user. A 204 or a 404 `not_found` drops the key, the id and the
 * push token the client holds; any other answer, a timeout or no network keeps them, logs one warning and sends no second
 * erase. `forgetDevice` keeps its single erase and, after a 204 or a 404, drops the same three.
 *
 * feature: privacy.wipe-local-data
 */

// A module, so that its top-level names do not clash with the other test files that are scripts.
export {}

class FakeStore {
  readonly map = new Map<string, string>()
  async getItem(key: string) { return this.map.get(key) ?? null }
  async setItem(key: string, value: string) { this.map.set(key, value) }
  async removeItem(key: string) { this.map.delete(key) }
}

type Answer =
  | { kind: 'ok' }
  | { kind: 'http'; status: number; code: string }
  | { kind: 'network' }
  | { kind: 'hang' }

const OLD_TOKEN = 'ExponentPushToken[wipe-erase-old]'
const NEW_TOKEN = 'ExponentPushToken[wipe-erase-new]'

interface Options {
  /** `memory`: no `_keyStore`, so the client falls back to `MemoryKeyStore` for the signing key. */
  keys?: 'store' | 'memory'
  requireConsent?: boolean
  /** Without the offline queue nothing makes the install id before the first register. */
  queue?: boolean
}

function boot(initial: Answer, options: Options = {}) {
  jest.resetModules()
  jest.doMock('react-native', () => ({ Platform: { OS: 'ios', Version: 17 }, AppState: { currentState: 'active', addEventListener: jest.fn(() => ({ remove: jest.fn() })) } }), { virtual: true })
  const sdk = require('../src/index')
  const signingStore = new FakeStore()
  const queueStore = new FakeStore()
  const stores = [signingStore, queueStore]
  let generated = 0
  const signer = {
    generate: jest.fn(async () => `PUBLIC-KEY-${++generated}`),
    sign: jest.fn().mockResolvedValue('c2ln'),
    getPublicKey: jest.fn().mockResolvedValue(null),
    isSupported: jest.fn().mockResolvedValue(true),
    deleteKey: jest.fn().mockResolvedValue(undefined),
  }
  let answer: Answer = initial
  const seenAtErase: Array<{ consentHeld: boolean; idHeld: boolean; keyHeld: boolean; keyDeleted: boolean; user: string | undefined; token: string | undefined }> = []
  const transport = {
    request: jest.fn(async (path: string, init: any = {}) => {
      if (init.method === 'DELETE' && path === '/v1/devices') {
        // What the phone looked like when the erase left: the local steps are done, the id and the key are not.
        seenAtErase.push({
          consentHeld: stores.some((s) => (s.map.get('espresso.consent') ?? '') !== ''),
          idHeld: stores.some((s) => (s.map.get('espresso.deviceId') ?? '') !== ''),
          keyHeld: stores.some((s) => (s.map.get('espresso.signingPublicKey') ?? '') !== ''),
          keyDeleted: signer.deleteKey.mock.calls.length > 0,
          user: client.devices._currentExternalId(),
          token: client.pushToken,
        })
        if (answer.kind === 'http') throw new sdk.EspressoNotifyHttpError(`HTTP ${answer.status}`, answer.status, answer.code, path)
        if (answer.kind === 'network') throw new TypeError('Network request failed')
        if (answer.kind === 'hang') return new Promise(() => undefined)
        return {}
      }
      return {}
    }),
  }
  const client = new sdk.PushClient({
    projectId: 'pk_live_wipe_erase',
    pushToken: OLD_TOKEN,
    platform: 'ios',
    transport,
    autoTrack: false,
    enableSigning: true,
    requireConsent: options.requireConsent === true,
    ...(options.queue === false ? { offlineQueue: { enabled: false } } : {}),
    ...(options.keys === 'memory' ? {} : { _keyStore: signingStore }),
    _signer: signer,
    _queueStore: queueStore,
  })
  const erases = (): any[][] => transport.request.mock.calls.filter(([p, i]: any[]) => p === '/v1/devices' && i?.method === 'DELETE')
  const registers = (): any[][] => transport.request.mock.calls.filter(([p]: any[]) => p === '/v1/devices/register')
  return { sdk, client, signer, transport, stores, signingStore, queueStore, erases, registers, answer: (a: Answer) => { answer = a }, seenAtErase }
}

const held = (stores: FakeStore[], entry: string) =>
  stores.some((s) => [...s.map.entries()].some(([k, v]) => (entry.endsWith('.') ? k.startsWith(entry) : k === entry) && v !== ''))

/** The first register of the install: it makes the id and the key, and the user the wipe will have to forget. */
async function enrol(ctx: ReturnType<typeof boot>) {
  await ctx.client.devices.register({ user: { externalId: 'user-1', name: 'Ana' }, pushToken: OLD_TOKEN, platform: 'ios' })
  const body = JSON.parse(ctx.registers()[0][1].body)
  await ctx.client.devices.identify({ externalId: 'user-1', identityToken: 'jwt-user-1' })
  ctx.transport.request.mockClear()
  return { oldId: body.device_id as string, oldKey: body.signing_public_key as string }
}

let warn: jest.SpyInstance
beforeEach(() => { warn = jest.spyOn(console, 'warn').mockImplementation(() => {}) })
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks() })

const notConfirmedWarnings = () => warn.mock.calls.filter(([m]) => String(m).includes('device_erase_not_confirmed'))

describe('the erase request of wipeLocalData (NPA-54)', () => {
  it('sends one DELETE with the old device id only, signed with the current key and carrying the identity token', async () => {
    const ctx = boot({ kind: 'ok' })
    const { oldId } = await enrol(ctx)

    await expect(ctx.client.wipeLocalData()).resolves.toBeUndefined()

    expect(ctx.erases()).toHaveLength(1)
    const [path, init] = ctx.erases()[0]
    expect(path).toBe('/v1/devices')
    expect(init.method).toBe('DELETE')
    const body = JSON.parse(init.body)
    expect(body).toEqual({ device_id: oldId, identity_token: 'jwt-user-1' }) // the token read before the local wipe cleared it
    expect(body).not.toHaveProperty('push_token')
    expect(init.headers['X-KM-Device-Id']).toBe(oldId)
    expect(init.headers['X-KM-Signature']).toBeTruthy()
    expect(ctx.signer.sign).toHaveBeenCalled()
  })

  it('runs the local steps before the request, and the id, the key and the token are still there when it leaves', async () => {
    const ctx = boot({ kind: 'ok' })
    await enrol(ctx)

    await ctx.client.wipeLocalData()

    expect(ctx.seenAtErase).toEqual([
      { consentHeld: false, idHeld: true, keyHeld: true, keyDeleted: false, user: undefined, token: OLD_TOKEN },
    ])
  })

  it('writes nothing about the attempt nor the identity token to the key store', async () => {
    const ctx = boot({ kind: 'network' })
    await enrol(ctx)
    const before = ctx.stores.map((s) => new Set(s.map.keys()))

    await ctx.client.wipeLocalData()

    ctx.stores.forEach((store, i) => {
      for (const key of store.map.keys()) {
        expect(before[i].has(key) || key === 'espresso.deviceId').toBe(true) // no key appeared
        expect(key).not.toMatch(/erase|wipe|pending/i)
      }
      for (const value of store.map.values()) expect(value).not.toContain('jwt-user-1')
    })
    expect(warn.mock.calls.map(([m]) => String(m)).join('\n')).not.toContain('jwt-user-1')
  })

  it.each([
    ['a 204', { kind: 'ok' } as Answer],
    ['a 404 not_found', { kind: 'http', status: 404, code: 'not_found' } as Answer],
  ])('%s drops the key, the id and the held push token, and the next register starts a new device', async (_name, answer) => {
    const ctx = boot(answer)
    const { oldId, oldKey } = await enrol(ctx)

    await ctx.client.wipeLocalData()

    expect(ctx.erases()).toHaveLength(1)
    expect(held(ctx.stores, 'espresso.deviceId')).toBe(false)
    expect(held(ctx.stores, 'espresso.signingPublicKey')).toBe(false)
    expect(ctx.signer.deleteKey).toHaveBeenCalledWith('espresso-signing-key')
    expect(ctx.client.pushToken).toBeUndefined()
    expect(notConfirmedWarnings()).toHaveLength(0)

    // The provider is asked again and gives a token; the register carries a new id and a new key.
    await ctx.client.devices.register({ pushToken: NEW_TOKEN, platform: 'ios' })
    const next = JSON.parse(ctx.registers()[0][1].body)
    expect(next.device_id).toMatch(/^[0-9a-f]{32}$/)
    expect(next.device_id).not.toBe(oldId)
    expect(next.signing_public_key).not.toBe(oldKey)
    expect(next.pushToken).toBe(NEW_TOKEN)
    expect(ctx.erases()).toHaveLength(1) // and no second erase
  })

  it.each([
    ['403 identity_verification_failed', { kind: 'http', status: 403, code: 'identity_verification_failed' } as Answer],
    ['401 attestation_required', { kind: 'http', status: 401, code: 'attestation_required' } as Answer],
    ['401 unknown_signing_key', { kind: 'http', status: 401, code: 'unknown_signing_key' } as Answer],
    ['a 404 with another code', { kind: 'http', status: 404, code: 'token_not_found' } as Answer],
    ['a 500', { kind: 'http', status: 500, code: 'erasure_failed' } as Answer],
    ['a network error', { kind: 'network' } as Answer],
  ])('%s keeps the id, the key and the push token, warns once and never rejects', async (_name, answer) => {
    const ctx = boot(answer)
    const { oldId, oldKey } = await enrol(ctx)
    await ctx.client.devices.trackOpen(1) // something waits in the queue and must go whatever the answer

    await expect(ctx.client.wipeLocalData()).resolves.toBeUndefined()

    // The local data is wiped whatever the answer.
    expect(ctx.client.devices._currentExternalId()).toBeUndefined()
    expect(await ctx.client.queueStats()).toEqual({ pending: 0, dropped: 0 })
    // The three things the erase would have dropped stay.
    expect(ctx.stores.map((s) => s.map.get('espresso.deviceId')).find(Boolean)).toBe(oldId)
    expect(ctx.stores.map((s) => s.map.get('espresso.signingPublicKey')).find(Boolean)).toBe(oldKey)
    expect(ctx.signer.deleteKey).not.toHaveBeenCalled()
    expect(ctx.client.pushToken).toBe(OLD_TOKEN)
    expect(notConfirmedWarnings()).toHaveLength(1)
    expect(String(notConfirmedWarnings()[0][0])).not.toContain(oldId)
    expect(String(notConfirmedWarnings()[0][0])).not.toContain(OLD_TOKEN)
    expect(ctx.erases()).toHaveLength(1)
  })

  it('counts a request that never answers as a timeout: not confirmed, kept, warned once', async () => {
    jest.useFakeTimers()
    const ctx = boot({ kind: 'hang' })
    const { oldId } = await enrol(ctx)

    const done = ctx.client.wipeLocalData()
    await jest.advanceTimersByTimeAsync(31_000)
    await expect(done).resolves.toBeUndefined()

    expect(ctx.stores.map((s) => s.map.get('espresso.deviceId')).find(Boolean)).toBe(oldId)
    expect(ctx.client.pushToken).toBe(OLD_TOKEN)
    expect(notConfirmedWarnings()).toHaveLength(1)
    expect(ctx.erases()).toHaveLength(1)
  })

  it('sends no second erase: not at the next start, not before the next register, not in a token rotation, and the register keeps the old id', async () => {
    const ctx = boot({ kind: 'http', status: 500, code: 'erasure_failed' })
    const { oldId, oldKey } = await enrol(ctx)
    await ctx.client.wipeLocalData()
    expect(ctx.erases()).toHaveLength(1)

    // The next start: a new client over the same stores.
    const again = new ctx.sdk.PushClient({
      projectId: 'pk_live_wipe_erase', pushToken: OLD_TOKEN, platform: 'ios', transport: ctx.transport, autoTrack: false,
      enableSigning: true, _keyStore: ctx.signingStore, _signer: ctx.signer, _queueStore: ctx.queueStore,
    })
    await again.flush()
    await again.devices.register({ pushToken: OLD_TOKEN, platform: 'ios' })
    // A token rotation: what the hook does with a new token.
    again.pushToken = NEW_TOKEN
    await again.devices.register({ pushToken: NEW_TOKEN, platform: 'ios' })
    // The first client registers too.
    await ctx.client.devices.register({ pushToken: OLD_TOKEN, platform: 'ios' })

    expect(ctx.erases()).toHaveLength(1)
    for (const [, init] of ctx.registers()) {
      const body = JSON.parse(init.body)
      expect(body.device_id).toBe(oldId) // the register goes out under the old id and key
      expect(body.signing_public_key).toBe(oldKey)
    }
    expect(ctx.registers().length).toBe(3)
  })

  it('goes unsigned when the signing key lives in memory only', async () => {
    const ctx = boot({ kind: 'ok' }, { keys: 'memory' })
    await ctx.client.devices.register({ pushToken: OLD_TOKEN, platform: 'ios' })
    const oldId = JSON.parse(ctx.registers()[0][1].body).device_id
    ctx.transport.request.mockClear()

    await ctx.client.wipeLocalData()

    expect(ctx.erases()).toHaveLength(1)
    const [, init] = ctx.erases()[0]
    expect(JSON.parse(init.body)).toEqual({ device_id: oldId })
    expect(Object.keys(init.headers ?? {}).filter((h) => h.startsWith('X-KM-'))).toEqual([])
  })

  it('never sends when the install has no id', async () => {
    const ctx = boot({ kind: 'ok' }, { queue: false })

    await ctx.client.wipeLocalData()

    expect(ctx.erases()).toHaveLength(0)
    expect(notConfirmedWarnings()).toHaveLength(0)
  })

  it('is decided by the consent gate as it was when the app called: given, the erase goes; not given, nothing leaves', async () => {
    const given = boot({ kind: 'ok' }, { requireConsent: true })
    await given.client.setConsent(true)
    await given.client.devices.register({ pushToken: OLD_TOKEN, platform: 'ios' })
    given.transport.request.mockClear()
    await given.client.wipeLocalData()
    expect(given.erases()).toHaveLength(1)
    expect(held(given.stores, 'espresso.deviceId')).toBe(false)

    const notGiven = boot({ kind: 'ok' }, { requireConsent: true })
    await notGiven.client.setConsent(true)
    await notGiven.client.devices.register({ pushToken: OLD_TOKEN, platform: 'ios' })
    await notGiven.client.setConsent(false)
    notGiven.transport.request.mockClear()
    await notGiven.client.wipeLocalData()
    expect(notGiven.erases()).toHaveLength(0)
    expect(held(notGiven.stores, 'espresso.deviceId')).toBe(true)
    expect(notConfirmedWarnings()).toHaveLength(1)
  })

  it('sends nothing while the SDK is turned off', async () => {
    const ctx = boot({ kind: 'ok' })
    await ctx.client.devices.register({ pushToken: OLD_TOKEN, platform: 'ios' })
    await ctx.client.disableSDK()
    ctx.transport.request.mockClear()

    await ctx.client.wipeLocalData()

    expect(ctx.erases()).toHaveLength(0)
    expect(held(ctx.stores, 'espresso.deviceId')).toBe(true)
    expect(notConfirmedWarnings()).toHaveLength(1)
  })
})

describe('forgetDevice and the confirmed branch (NPA-54)', () => {
  it.each([
    ['a 204', { kind: 'ok' } as Answer, false],
    ['a 404', { kind: 'http', status: 404, code: 'not_found' } as Answer, true],
  ])('sends exactly one erase and after %s drops the key, the id and the held push token', async (_name, answer, rejects) => {
    const ctx = boot(answer)
    const { oldId } = await enrol(ctx)

    const result = ctx.client.devices.forgetDevice({ identityToken: 'jwt-user-1', externalId: 'user-1' })
    if (rejects) await expect(result).rejects.toThrow(/forgetDevice failed/)
    else await expect(result).resolves.toBeUndefined()

    expect(ctx.erases()).toHaveLength(1) // never the wipe's own erase on top of it
    expect(JSON.parse(ctx.erases()[0][1].body)).toEqual({ push_token: OLD_TOKEN, identity_token: 'jwt-user-1' }) // unchanged
    expect(held(ctx.stores, 'espresso.deviceId')).toBe(false)
    expect(held(ctx.stores, 'espresso.signingPublicKey')).toBe(false)
    expect(ctx.signer.deleteKey).toHaveBeenCalledWith('espresso-signing-key')
    expect(ctx.client.pushToken).toBeUndefined()
    expect(notConfirmedWarnings()).toHaveLength(0)

    await ctx.client.devices.register({ pushToken: NEW_TOKEN, platform: 'ios' })
    const next = JSON.parse(ctx.registers()[0][1].body)
    expect(next.device_id).not.toBe(oldId)
    expect(ctx.erases()).toHaveLength(1)
  })

  it('keeps the id, the key and the push token after a failure and rejects, as before', async () => {
    const ctx = boot({ kind: 'http', status: 500, code: 'erasure_failed' })
    const { oldId } = await enrol(ctx)

    await expect(ctx.client.devices.forgetDevice({ identityToken: 'jwt-user-1', externalId: 'user-1' })).rejects.toThrow(/forgetDevice failed/)

    expect(ctx.erases()).toHaveLength(1)
    expect(ctx.stores.map((s) => s.map.get('espresso.deviceId')).find(Boolean)).toBe(oldId)
    expect(ctx.signer.deleteKey).not.toHaveBeenCalled()
    expect(ctx.client.pushToken).toBe(OLD_TOKEN)
  })
})
