/**
 * @jest-environment jsdom
 *
 * setup-wizard-v2 T50 (SW2-03, SW2-05): in a React Native app without Expo the wizard writes `usePushNotifications` into the root
 * component and nothing else. This proves that the hook is enough there: with `expo-notifications` absent and
 * `@react-native-firebase/messaging` present, the provider is the `BareProvider`, the permission is asked, and the device is
 * registered with the FCM token, `provider: 'fcm'` and the key of the project. The client is the real one, over a fake `fetch`.
 */
import { renderHook, waitFor } from '@testing-library/react'
import * as React from 'react'

const ABSENT = () => {
  throw new Error('Cannot find module (absent in this test)')
}

interface Messaging {
  requestPermission: jest.Mock
  getToken: jest.Mock
  registerDeviceForRemoteMessages: jest.Mock
  onTokenRefresh: jest.Mock
}

function makeMessaging(overrides: Partial<Messaging> = {}): Messaging {
  return {
    requestPermission: jest.fn().mockResolvedValue(1),
    getToken: jest.fn().mockResolvedValue('fcm-token-bare'),
    registerDeviceForRemoteMessages: jest.fn().mockResolvedValue(undefined),
    onTokenRefresh: jest.fn().mockReturnValue(() => undefined),
    ...overrides,
  }
}

interface Request { url: string; method: string; headers: Record<string, string>; body: any }

/** A fresh SDK in a bare app: Firebase messaging is installed, every Expo module is not. */
function bareApp(messaging: Messaging, os: 'ios' | 'android' = 'android') {
  jest.resetModules()
  jest.doMock('react', () => React)
  const permissionsAndroid = {
    PERMISSIONS: { POST_NOTIFICATIONS: 'android.permission.POST_NOTIFICATIONS' },
    RESULTS: { GRANTED: 'granted', DENIED: 'denied' },
    request: jest.fn().mockResolvedValue('granted'),
  }
  jest.doMock('react-native', () => ({
    Platform: { OS: os, Version: 33 },
    PermissionsAndroid: permissionsAndroid,
    AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
  }), { virtual: true })
  for (const name of ['expo-notifications', 'expo-constants', 'expo-device', 'expo-application', 'expo-localization', 'expo-secure-store']) {
    jest.doMock(name, ABSENT, { virtual: true })
  }
  const AuthorizationStatus = { AUTHORIZED: 1, PROVISIONAL: 2, DENIED: 0, NOT_DETERMINED: -1 }
  const messagingFn: any = Object.assign(jest.fn().mockReturnValue(messaging), { AuthorizationStatus })
  jest.doMock('@react-native-firebase/messaging', () => ({ default: messagingFn }), { virtual: true })

  const requests: Request[] = []
  ;(global as any).fetch = jest.fn(async (url: string, init: any = {}) => {
    requests.push({ url: String(url), method: init.method ?? 'GET', headers: { ...(init.headers ?? {}) }, body: init.body ? JSON.parse(init.body) : undefined })
    return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ success: true }), text: async () => '{"success":true}' }
  })
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { usePushNotifications } = require('../src/hooks') as typeof import('../src/hooks')
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { BareProvider } = require('../src/index') as typeof import('../src/index')
  return { usePushNotifications, BareProvider, requests, permissionsAndroid }
}

const registers = (requests: Request[]) => requests.filter((r) => r.url.endsWith('/v1/devices/register'))

describe('the hook in a bare React Native app (SW2-03, SW2-05)', () => {
  it('asks the permission, reads the FCM token and registers the device with provider fcm and the key of the project', async () => {
    const messaging = makeMessaging()
    const { usePushNotifications, requests, permissionsAndroid } = bareApp(messaging)
    const { result } = renderHook(() => usePushNotifications({ projectId: 'pk_live_bare1234' }))

    await waitFor(() => expect(result.current.isReady).toBe(true))
    expect(result.current.error).toBeNull()
    expect(permissionsAndroid.request).toHaveBeenCalledTimes(1)
    expect(permissionsAndroid.request).toHaveBeenCalledWith('android.permission.POST_NOTIFICATIONS')
    expect(messaging.getToken).toHaveBeenCalled()
    expect(result.current.pushToken).toBe('fcm-token-bare')

    const sent = registers(requests)
    expect(sent).toHaveLength(1)
    expect(sent[0].method).toBe('POST')
    expect(sent[0].body).toMatchObject({ pushToken: 'fcm-token-bare', provider: 'fcm', platform: 'android' })
    expect(JSON.stringify(sent[0].headers)).toContain('pk_live_bare1234')
  })

  it('the provider is the BareProvider and it reads the token of messaging()', async () => {
    const messaging = makeMessaging({ getToken: jest.fn().mockResolvedValue('fcm-from-provider') })
    const { BareProvider } = bareApp(messaging)
    expect(await new BareProvider().getToken()).toEqual({ token: 'fcm-from-provider', provider: 'fcm' })
  })

  it('on iOS it registers the device for remote messages, asks the permission of messaging() and sends platform ios', async () => {
    const messaging = makeMessaging()
    const { usePushNotifications, requests } = bareApp(messaging, 'ios')
    const { result } = renderHook(() => usePushNotifications({ projectId: 'pk_live_bare1234' }))

    await waitFor(() => expect(result.current.isReady).toBe(true))
    expect(messaging.registerDeviceForRemoteMessages).toHaveBeenCalledTimes(1)
    expect(messaging.requestPermission).toHaveBeenCalledTimes(1)
    expect(registers(requests)[0].body).toMatchObject({ provider: 'fcm', platform: 'ios' })
  })

  it('a denied permission registers nothing and says so', async () => {
    const messaging = makeMessaging({ requestPermission: jest.fn().mockResolvedValue(0) })
    const { usePushNotifications, requests } = bareApp(messaging, 'ios')
    const { result } = renderHook(() => usePushNotifications({ projectId: 'pk_live_bare1234' }))

    await waitFor(() => expect(result.current.error).not.toBeNull())
    expect(String(result.current.error?.message)).toMatch(/permission/i)
    expect(registers(requests)).toHaveLength(0)
  })
})
