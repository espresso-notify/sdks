/**
 * @jest-environment jsdom
 *
 * native-parity T137 (NPA-56): the hook over the REAL client, the real ExpoPushProvider and a mocked expo-notifications.
 * A register refused with 403 `signature_device_mismatch` asks expo-notifications to drop the token, reads it again and
 * registers once more only when it changed; otherwise the hook ends with the typed error and no second register.
 *
 * feature: queue.typed-http-error
 * feature: security.request-signing
 */
import { renderHook, waitFor } from '@testing-library/react'
import { usePushNotifications } from '../src/hooks'
import { EspressoNotifySignatureDeviceMismatchError } from '../src/errors'

const OLD = 'ExponentPushToken[old-install]'
const NEW = 'ExponentPushToken[new-install]'

const mockUnregister = jest.fn()
const mockGetExpoToken = jest.fn()
jest.mock('expo-notifications', () => ({
  requestPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted', granted: true }),
  getPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted', granted: true }),
  getExpoPushTokenAsync: (...args: unknown[]) => mockGetExpoToken(...args),
  unregisterForNotificationsAsync: (...args: unknown[]) => mockUnregister(...args),
  addPushTokenListener: jest.fn(() => ({ remove: jest.fn() })),
}), { virtual: true })
jest.mock(
  'react-native',
  () => ({ Platform: { OS: 'ios' }, AppState: { currentState: 'active', addEventListener: () => ({ remove: () => {} }) } }),
  { virtual: true },
)

const mockFetch = jest.fn()
globalThis.fetch = mockFetch

const answer = (status: number, body: unknown = {}) =>
  Promise.resolve({ ok: status < 300, status, statusText: 'x', text: () => Promise.resolve(JSON.stringify(body)) })
const mismatch = () => answer(403, { error: 'signature_device_mismatch', code: 'signature_device_mismatch' })

function registers() {
  return mockFetch.mock.calls
    .filter(([url]) => String(url).endsWith('/v1/devices/register'))
    .map(([, init]) => JSON.parse(init.body) as { pushToken: string })
}

let errorLog: jest.SpyInstance
beforeEach(() => {
  mockFetch.mockReset()
  mockUnregister.mockReset().mockResolvedValue(undefined)
  mockGetExpoToken.mockReset().mockResolvedValue({ data: OLD })
  errorLog = jest.spyOn(console, 'error').mockImplementation(() => undefined)
})
afterEach(() => errorLog.mockRestore())

it('a new token after unregisterForNotificationsAsync: the hook registers it once and is ready with it', async () => {
  mockGetExpoToken.mockResolvedValueOnce({ data: OLD }).mockResolvedValue({ data: NEW })
  mockFetch.mockImplementationOnce(mismatch).mockImplementation(() => answer(200))

  const { result } = renderHook(() => usePushNotifications({ projectId: 'pk_test', privateTransport: 'js' }))

  await waitFor(() => expect(result.current.isReady).toBe(true))
  expect(mockUnregister).toHaveBeenCalledTimes(1)
  expect(registers().map((r) => r.pushToken)).toEqual([OLD, NEW])
  expect(result.current.pushToken).toBe(NEW)
  expect(result.current.error).toBeNull()
  expect(errorLog).not.toHaveBeenCalled()
})

it('the same token: the hook ends with the typed error and sends no second register', async () => {
  mockFetch.mockImplementation(mismatch)

  const { result } = renderHook(() => usePushNotifications({ projectId: 'pk_test', privateTransport: 'js' }))

  await waitFor(() => expect(result.current.error).not.toBeNull())
  expect(result.current.error).toBeInstanceOf(EspressoNotifySignatureDeviceMismatchError)
  expect(result.current.isReady).toBe(false)
  expect(mockUnregister).toHaveBeenCalledTimes(1)
  expect(registers()).toHaveLength(1)
  expect(errorLog).toHaveBeenCalledTimes(1)
  expect(String(errorLog.mock.calls[0][0])).toContain('dashboard')
})
