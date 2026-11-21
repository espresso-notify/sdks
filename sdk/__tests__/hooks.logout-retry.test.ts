/**
 * @jest-environment jsdom
 *
 * security-audit-fixes-2026-11 T20 (NV-37, SAF-19): a logout that the server did not confirm is kept pending. The device
 * is still linked to the previous user, so the SDK retries the unregister on the next identity change, on the next
 * foreground and when the hook starts, and the identify of the next user waits until the unregister has worked.
 * The client is a fake; the registration tracker is the real one, over a fake store and a fake clock.
 *
 * feature: identity.logout
 */
import { renderHook, act, waitFor } from '@testing-library/react'
import { usePushNotifications, usePushIdentity } from '../src/hooks'
import { EspressoNotifyHttpError } from '../src/errors'

const mockStore = {
  map: new Map<string, string>(),
  async getItem(key: string) { return this.map.get(key) ?? null },
  async setItem(key: string, value: string) { this.map.set(key, value) },
}
const mockClock = { now: 1_700_000_000_000 }

const events: string[] = []
const mockRegister   = jest.fn()
const mockIdentify   = jest.fn()
const mockUnregister = jest.fn()
const mockDestroy    = jest.fn()
let mockToken: string | undefined

jest.mock('../src/index', () => ({
  PushClient: jest.fn().mockImplementation((config: any) => {
    const { RegistrationTracker } = jest.requireActual('../src/registration')
    mockToken = config.pushToken
    return {
      get pushToken() { return mockToken },
      set pushToken(v: string | undefined) { mockToken = v },
      provider: undefined,
      registration: new RegistrationTracker(mockStore, 'espresso.registration.pk_test', { now: () => mockClock.now, getAppVersion: () => '1.0.0' }),
      devices: { register: mockRegister, identify: mockIdentify, unregister: mockUnregister, attest: jest.fn().mockResolvedValue(undefined), recordLifecycle: jest.fn().mockResolvedValue(undefined) },
      destroy: mockDestroy,
    }
  }),
  resolvePushProvider: jest.fn(() => null),
}))

let appStateCb: ((s: string) => void) | null = null
let appStateCurrent = 'active'
jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
  AppState: {
    get currentState() { return appStateCurrent },
    addEventListener: (_e: string, cb: (s: string) => void) => { appStateCb = cb; return { remove: jest.fn() } },
  },
}), { virtual: true })

const refused = () => new EspressoNotifyHttpError('HTTP 403', 403, undefined, '/v1/devices/unregister')

function makeProvider(token = 'ExponentPushToken[logout-1]') {
  return {
    requestPermissions: async () => 'granted',
    getToken: async () => ({ token, provider: 'expo' as const }),
    onTokenRefresh: () => jest.fn(),
    getPermissionStatus: async () => 'granted',
  }
}

async function leaveAndReturn(seconds: number) {
  await act(async () => { appStateCurrent = 'background'; appStateCb?.('background') })
  mockClock.now += seconds * 1000
  await act(async () => { appStateCurrent = 'active'; appStateCb?.('active') })
  await act(async () => { await new Promise((r) => setTimeout(r, 20)) })
}

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 30)) })

beforeEach(() => {
  jest.clearAllMocks()
  events.length = 0
  mockStore.map.clear()
  mockClock.now = 1_700_000_000_000
  appStateCb = null
  appStateCurrent = 'active'
  mockRegister.mockReset().mockResolvedValue({ success: true })
  mockIdentify.mockReset().mockImplementation(async (input: { externalId: string }) => { events.push(`identify:${input.externalId}`); return { success: true } })
  mockUnregister.mockReset().mockImplementation(async () => { events.push('unregister'); return { success: true } })
})

async function mount(props: Record<string, unknown>) {
  const hook = renderHook((p: Record<string, unknown>) => usePushNotifications({ projectId: 'pk_test', provider: makeProvider() as any, ...p }), { initialProps: props })
  await waitFor(() => expect(hook.result.current.isReady).toBe(true))
  return hook
}

describe('usePushNotifications: a logout the server did not confirm', () => {
  it('retries the unregister before it identifies the next user', async () => {
    const hook = await mount({ externalId: 'u1' })
    await waitFor(() => expect(events).toContain('identify:u1'))
    mockUnregister.mockImplementationOnce(async () => { events.push('unregister:failed'); throw refused() })

    hook.rerender({ externalId: null })
    await waitFor(() => expect(events).toContain('unregister:failed'))
    hook.rerender({ externalId: 'u2' })
    await waitFor(() => expect(events).toContain('identify:u2'))

    expect(events).toEqual(['identify:u1', 'unregister:failed', 'unregister', 'identify:u2'])
    expect(mockUnregister).toHaveBeenCalledTimes(2)
  })

  it('does not identify the next user while the unregister keeps failing', async () => {
    const hook = await mount({ externalId: 'u1' })
    await waitFor(() => expect(events).toContain('identify:u1'))
    mockUnregister.mockImplementation(async () => { events.push('unregister:failed'); throw refused() })

    hook.rerender({ externalId: null })
    await settle()
    hook.rerender({ externalId: 'u2' })
    await settle()

    expect(mockIdentify).toHaveBeenCalledTimes(1) // u1 only: the device is still linked to u1 on the server
    expect(mockIdentify).not.toHaveBeenCalledWith(expect.objectContaining({ externalId: 'u2' }), expect.anything())
    expect(mockUnregister.mock.calls.length).toBeGreaterThanOrEqual(2)
  })

  it('retries the unregister at the next foreground, then identifies the user who logged in meanwhile', async () => {
    const hook = await mount({ externalId: 'u1' })
    await waitFor(() => expect(events).toContain('identify:u1'))
    mockUnregister.mockImplementation(async () => { events.push('unregister:failed'); throw refused() })

    hook.rerender({ externalId: null })
    await settle()
    hook.rerender({ externalId: 'u2' })
    await settle()
    expect(mockIdentify).toHaveBeenCalledTimes(1)

    mockUnregister.mockImplementation(async () => { events.push('unregister'); return { success: true } })
    await leaveAndReturn(5)

    await waitFor(() => expect(events).toContain('identify:u2'))
    expect(events.indexOf('unregister')).toBeGreaterThan(-1)
    expect(events.indexOf('unregister')).toBeLessThan(events.indexOf('identify:u2'))
  })

  it('retries a logout that has nobody after it at the next foreground, and only once it worked stops', async () => {
    const hook = await mount({ externalId: 'u1' })
    await waitFor(() => expect(events).toContain('identify:u1'))
    mockUnregister.mockImplementationOnce(async () => { events.push('unregister:failed'); throw refused() })

    hook.rerender({ externalId: null })
    await waitFor(() => expect(events).toContain('unregister:failed'))

    await leaveAndReturn(5)
    await waitFor(() => expect(events).toContain('unregister'))
    expect(mockUnregister).toHaveBeenCalledTimes(2)

    await leaveAndReturn(5)
    expect(mockUnregister).toHaveBeenCalledTimes(2) // confirmed: it is not sent again
  })

  it('a logout that worked the first time is sent once', async () => {
    const hook = await mount({ externalId: 'u1' })
    await waitFor(() => expect(events).toContain('identify:u1'))

    hook.rerender({ externalId: null })
    await waitFor(() => expect(events).toContain('unregister'))
    hook.rerender({ externalId: 'u2' })
    await waitFor(() => expect(events).toContain('identify:u2'))
    await leaveAndReturn(5)

    expect(events.filter((e) => e === 'unregister')).toHaveLength(1)
  })
})

describe('usePushIdentity: a logout the server did not confirm', () => {
  function client() {
    return { devices: { identify: mockIdentify, unregister: mockUnregister } } as any
  }

  it('retries the unregister before it identifies the next user', async () => {
    const c = client()
    const hook = renderHook((p: { userId: string | null }) => usePushIdentity(c, p.userId), { initialProps: { userId: 'u1' } as { userId: string | null } })
    await waitFor(() => expect(events).toContain('identify:u1'))
    mockUnregister.mockImplementationOnce(async () => { events.push('unregister:failed'); throw refused() })

    hook.rerender({ userId: null })
    await waitFor(() => expect(events).toContain('unregister:failed'))
    hook.rerender({ userId: 'u2' })
    await waitFor(() => expect(events).toContain('identify:u2'))

    expect(events).toEqual(['identify:u1', 'unregister:failed', 'unregister', 'identify:u2'])
  })

  it('does not identify the next user while the unregister keeps failing', async () => {
    const c = client()
    const hook = renderHook((p: { userId: string | null }) => usePushIdentity(c, p.userId), { initialProps: { userId: 'u1' } as { userId: string | null } })
    await waitFor(() => expect(events).toContain('identify:u1'))
    mockUnregister.mockImplementation(async () => { events.push('unregister:failed'); throw refused() })

    hook.rerender({ userId: null })
    await settle()
    hook.rerender({ userId: 'u2' })
    await settle()

    expect(mockIdentify).toHaveBeenCalledTimes(1)
  })
})

describe('a logout left pending by a run of the app that stopped', () => {
  it('is tried again when the hook starts anonymous with an identify still remembered', async () => {
    const first = await mount({ externalId: 'u1' })
    await waitFor(() => expect(events).toContain('identify:u1'))
    mockUnregister.mockImplementation(async () => { events.push('unregister:failed'); throw refused() })
    first.rerender({ externalId: null })
    await waitFor(() => expect(events).toContain('unregister:failed'))
    first.unmount() // the app stops before the server confirmed the logout; the store keeps the remembered identify
    mockUnregister.mockImplementation(async () => { events.push('unregister'); return { success: true } })
    events.length = 0

    await mount({ externalId: null })

    await waitFor(() => expect(events).toEqual(['unregister']))
  })

  it('is not tried when the hook starts anonymous and nothing was identified', async () => {
    await mount({ externalId: null })
    await settle()

    expect(mockUnregister).not.toHaveBeenCalled()
  })
})
