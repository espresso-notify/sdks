/**
 * @jest-environment jsdom
 *
 * native-parity T140 (NPA-57): the account switch of the hook over the REAL client. The hook identifies through
 * `devices.identify` inside its retries: the failed switch runs the fallback once, and each retry is an identify from
 * anonymous that runs the pending attempt first.
 *
 * feature: identity.identify
 * feature: identity.logout
 */
import { renderHook, waitFor } from '@testing-library/react'
import { usePushNotifications } from '../src/hooks'

jest.mock(
  'react-native',
  () => ({ Platform: { OS: 'ios' }, AppState: { currentState: 'active', addEventListener: () => ({ remove: () => {} }) } }),
  { virtual: true },
)

const mockFetch = jest.fn()
globalThis.fetch = mockFetch

const answer = (status: number, body: unknown = {}) =>
  Promise.resolve({ ok: status < 300, status, statusText: 'x', headers: { get: () => null }, text: () => Promise.resolve(JSON.stringify(body)) })

/** The identity requests in the order they left. */
function identity(): string[] {
  return mockFetch.mock.calls.flatMap(([url, init]) => {
    const path = String(url)
    if (path.endsWith('/v1/devices/identify')) return [`identify:${JSON.parse(init.body).user.external_id}`]
    if (path.endsWith('/v1/devices/unregister')) return ['unregister']
    return []
  })
}

beforeEach(() => {
  mockFetch.mockReset()
  jest.spyOn(console, 'warn').mockImplementation(() => undefined)
  jest.spyOn(Math, 'random').mockReturnValue(0) // the retries of the hook wait nothing
})
afterEach(() => jest.restoreAllMocks())

async function switchAccounts(unregisterStatus: number, identifyFailures: number) {
  let failures = 0
  mockFetch.mockImplementation((url: string, init: any) => {
    if (url.endsWith('/v1/devices/identify') && JSON.parse(init.body).user.external_id === 'user-b' && failures < identifyFailures) {
      failures += 1
      return answer(500)
    }
    if (url.endsWith('/v1/devices/unregister')) return answer(unregisterStatus)
    return answer(200)
  })
  const hook = renderHook(
    (props: { externalId: string }) =>
      usePushNotifications({ projectId: 'pk_test', pushToken: 'ExponentPushToken[hook]', externalId: props.externalId, privateTransport: 'js' }),
    { initialProps: { externalId: 'user-a' } },
  )
  await waitFor(() => expect(identity()).toContain('identify:user-a'))
  mockFetch.mockClear()
  hook.rerender({ externalId: 'user-b' })
  return hook
}

it('runs the fallback once for the failed switch; the retries identify from anonymous', async () => {
  const hook = await switchAccounts(200, 3)

  await waitFor(() => expect(identity().filter((l) => l === 'identify:user-b')).toHaveLength(4))

  expect(identity()).toEqual(['identify:user-b', 'unregister', 'identify:user-b', 'identify:user-b', 'identify:user-b'])
  hook.unmount()
})

it('a retry runs the attempt of the mark first while the unregister was not confirmed', async () => {
  const hook = await switchAccounts(500, 2)

  await waitFor(() => expect(identity().filter((l) => l === 'identify:user-b')).toHaveLength(3))

  expect(identity()).toEqual(['identify:user-b', 'unregister', 'unregister', 'identify:user-b', 'unregister', 'identify:user-b'])
  hook.unmount()
})
