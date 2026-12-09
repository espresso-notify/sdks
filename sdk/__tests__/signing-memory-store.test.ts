/**
 * @jest-environment node
 *
 * native-parity T136 (NPA-55, Q22 amended by AD-295, AD-296 and AD-298): the React Native SDK never signs with a key store
 * that lives in memory only. With neither `expo-secure-store` nor `@react-native-async-storage/async-storage` installed the
 * client signs no request, sends no `signing_public_key`, and logs ONE error per process that names both packages; with
 * either of them signing is unchanged. The device id kept in memory no longer makes a new signing identity at every cold
 * start, because there is no signing identity at all.
 *
 * feature: security.request-signing
 */

export {}

const mockFetch = jest.fn()
globalThis.fetch = mockFetch as unknown as typeof fetch

const signer = {
  generate: jest.fn(async () => 'SPKI_B64=='),
  removeKey: jest.fn(async () => undefined),
  sign: jest.fn(async () => 'SIG=='),
  getPublicKey: jest.fn(async () => 'SPKI_B64=='),
  checkHardwareSupport: jest.fn(async () => true),
}

function mapStorage() {
  const map = new Map<string, string>()
  return {
    map,
    getItem: jest.fn(async (k: string) => map.get(k) ?? null),
    setItem: jest.fn(async (k: string, v: string) => void map.set(k, v)),
  }
}

function absent(name: string) {
  return () => {
    const err: any = new Error(`Cannot find module '${name}'`)
    err.code = 'MODULE_NOT_FOUND'
    throw err
  }
}

const env = process.env.NODE_ENV
let error: jest.SpyInstance
let warn: jest.SpyInstance

beforeEach(() => {
  jest.resetModules()
  mockFetch.mockReset()
  mockFetch.mockResolvedValue({ ok: true, status: 200, statusText: 'OK', text: () => Promise.resolve('{}') })
  signer.generate.mockClear()
  signer.sign.mockClear()
  jest.doMock('react-native-secure-sign', () => signer, { virtual: true })
  process.env.NODE_ENV = 'development'
  error = jest.spyOn(console, 'error').mockImplementation(() => {})
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  process.env.NODE_ENV = env
  error.mockRestore()
  warn.mockRestore()
})

function newClient() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { PushClient } = require('../src/index')
  return new PushClient({ projectId: 'pk_live_test', enableSigning: true, autoTrack: false })
}

const bodyOf = (call: any[]) => JSON.parse(call[1].body)
const headersOf = (call: any[]) => call[1].headers as Record<string, string>
const signedHeaders = (call: any[]) => Object.keys(headersOf(call)).filter((h) => h.startsWith('X-KM-'))
const storageErrors = () => error.mock.calls.map((c) => String(c[0])).filter((m) => m.includes('expo-secure-store'))

describe('enableSigning with only memory to keep the device id (NPA-55)', () => {
  beforeEach(() => {
    jest.doMock('expo-secure-store', absent('expo-secure-store'), { virtual: true })
    jest.doMock('@react-native-async-storage/async-storage', absent('@react-native-async-storage/async-storage'), { virtual: true })
  })

  it('registers with no X-KM-* header and no signing_public_key, and never makes a key', async () => {
    const client = newClient()
    await client.devices.register({ pushToken: 'tok', platform: 'ios' })

    expect(mockFetch).toHaveBeenCalledTimes(1)
    expect(signedHeaders(mockFetch.mock.calls[0])).toEqual([])
    const body = bodyOf(mockFetch.mock.calls[0])
    expect(body).not.toHaveProperty('signing_public_key')
    expect(body).not.toHaveProperty('signing_key_type')
    expect(signer.generate).not.toHaveBeenCalled()
    expect(signer.sign).not.toHaveBeenCalled()
  })

  it('sends the other calls unsigned too, and reports signing off', async () => {
    const client = newClient()
    await client.devices.register({ pushToken: 'tok', platform: 'ios' })
    await client.devices.identify({ externalId: 'user-1' }, 'tok')

    for (const call of mockFetch.mock.calls) expect(signedHeaders(call)).toEqual([])
    expect(client._capabilityReport().signingEnabled).toBe(false)
  })

  it('logs one error per process that names both storage packages, and no warning about memory', async () => {
    const first = newClient()
    const second = newClient()
    await first.devices.register({ pushToken: 'tok', platform: 'ios' })
    await second.devices.register({ pushToken: 'tok', platform: 'ios' })

    const messages = storageErrors()
    expect(messages).toHaveLength(1)
    expect(messages[0]).toMatch(/^\[espresso-notify\]/)
    expect(messages[0]).toContain('expo-secure-store')
    expect(messages[0]).toContain('@react-native-async-storage/async-storage')
    expect(warn.mock.calls.map((c) => String(c[0])).filter((m) => m.includes('memory only'))).toEqual([])
  })

  it('does not log when signing was not asked for', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { PushClient } = require('../src/index')
    new PushClient({ projectId: 'pk_live_test', autoTrack: false })
    expect(storageErrors()).toEqual([])
  })
})

describe('enableSigning with a storage package is unchanged (NPA-55)', () => {
  it('signs with expo-secure-store: key in the register body, X-KM-* headers on the next call, no error', async () => {
    const secure = new Map<string, string>()
    jest.doMock('expo-secure-store', () => ({
      getItemAsync: async (k: string) => secure.get(k) ?? null,
      setItemAsync: async (k: string, v: string) => void secure.set(k, v),
    }), { virtual: true })
    jest.doMock('@react-native-async-storage/async-storage', absent('@react-native-async-storage/async-storage'), { virtual: true })

    const client = newClient()
    await client.devices.register({ pushToken: 'tok', platform: 'ios' })
    await client.devices.identify({ externalId: 'user-1' }, 'tok')

    expect(bodyOf(mockFetch.mock.calls[0]).signing_public_key).toBe('SPKI_B64==')
    expect(bodyOf(mockFetch.mock.calls[0]).device_id).toBe(secure.get('espresso.deviceId'))
    expect(headersOf(mockFetch.mock.calls[1])['X-KM-Signature']).toBe('SIG==')
    expect(headersOf(mockFetch.mock.calls[1])['X-KM-Device-Id']).toBe(secure.get('espresso.deviceId'))
    expect(storageErrors()).toEqual([])
  })

  it('signs with AsyncStorage: same device id and key across a cold start, no error', async () => {
    const storage = mapStorage()
    jest.doMock('expo-secure-store', absent('expo-secure-store'), { virtual: true })
    jest.doMock('@react-native-async-storage/async-storage', () => ({ default: storage }), { virtual: true })

    const first = newClient()
    await first.devices.register({ pushToken: 'tok', platform: 'ios' })
    const firstBody = bodyOf(mockFetch.mock.calls[0])

    jest.resetModules()
    jest.doMock('react-native-secure-sign', () => signer, { virtual: true })
    jest.doMock('expo-secure-store', absent('expo-secure-store'), { virtual: true })
    jest.doMock('@react-native-async-storage/async-storage', () => ({ default: storage }), { virtual: true })
    mockFetch.mockClear()
    const second = newClient()
    await second.devices.register({ pushToken: 'tok', platform: 'ios' })
    const secondBody = bodyOf(mockFetch.mock.calls[0])

    expect(firstBody.signing_public_key).toBe('SPKI_B64==')
    expect(secondBody.signing_public_key).toBe('SPKI_B64==')
    expect(secondBody.device_id).toBe(firstBody.device_id)
    expect(storageErrors()).toEqual([])
  })
})
