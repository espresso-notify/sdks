// A real PushClient wired to the stateful fake of the inbox routes (sdk-core/__tests__/helpers/inboxApi.ts): fakes of react-native, expo-notifications,
// AsyncStorage and the transport. Shared by the tests of `client.inbox` and `useInbox`.
import { FakeInboxApi } from '../../../sdk-core/__tests__/helpers/inboxApi'

export const FEED = 'all'
export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
export async function until(cond: () => boolean, ms = 3000): Promise<void> {
  const end = Date.now() + ms
  while (!cond() && Date.now() < end) await sleep(5)
  if (!cond()) throw new Error('condition not reached')
}
export async function failure(call: Promise<unknown>): Promise<any> {
  try {
    await call
  } catch (error) {
    return error
  }
  throw new Error('the call did not reject')
}

export class FakeStore {
  readonly map = new Map<string, string>()
  readonly written: string[] = []
  async getItem(key: string) {
    return this.map.get(key) ?? null
  }
  async setItem(key: string, value: string) {
    this.written.push(value)
    this.map.set(key, value)
  }
  async removeItem(key: string) {
    this.map.delete(key)
  }
}

export interface Booted {
  client: any
  api: FakeInboxApi
  inboxCalls(): Array<{ method: string; path: string; headers: Record<string, string>; url: string }>
  app: { fire(state: string): void }
  push(): void
  asyncStorage: FakeStore | null
  logs: string[]
}

export function boot(options: { provider?: (id: string) => Promise<string>; asyncStorage?: boolean; stores?: { a: FakeStore; k: FakeStore }; rows?: number; handler?: (call: any) => any; down?: string[] } = {}): Booted {
  jest.resetModules()
  const state = { listener: null as null | ((s: string) => void) }
  // `stores` are the AsyncStorage and the key store of an earlier boot: the next one is the same app opened again.
  const asyncStorage = options.stores ? options.stores.a : options.asyncStorage ? new FakeStore() : null
  jest.doMock('react-native', () => ({ Platform: { OS: 'ios', Version: 17 }, AppState: { currentState: 'active', addEventListener: (_: string, fn: (s: string) => void) => ((state.listener = fn), { remove: () => undefined }) }, Linking: {} }), { virtual: true })
  jest.doMock('expo-notifications', () => ({ getPermissionsAsync: async () => ({ status: 'granted' }), addNotificationResponseReceivedListener: () => ({ remove: () => undefined }), addNotificationReceivedListener: () => ({ remove: () => undefined }), getLastNotificationResponseAsync: async () => null }), { virtual: true })
  jest.doMock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'en-US' }], getCalendars: () => [] }), { virtual: true })
  if (asyncStorage) jest.doMock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: asyncStorage }), { virtual: true })
  const sdk = require('../../src/index')
  const { noteEtag } = require('../../src/inapp/etag')
  const api = new FakeInboxApi(options.rows ?? 5)
  api.valid = new Set(['tok-1'])
  const calls: Array<{ method: string; path: string; headers: Record<string, string>; url: string }> = []
  const transport = {
    request: jest.fn(async (path: string, init: any = {}) => {
      const [p, q = ''] = path.split('?')
      if (options.down?.includes(p)) throw new Error('offline')
      if (!p.startsWith('/v1/inbox')) return {}
      const query: Record<string, string> = {}
      for (const pair of q.split('&').filter(Boolean)) {
        const [k, v = ''] = pair.split('=')
        query[decodeURIComponent(k)] = decodeURIComponent(v)
      }
      const call = { method: init.method ?? 'GET', url: path, path: p, query, headers: { ...(init.headers ?? {}) }, body: init.body ? JSON.parse(init.body) : undefined }
      calls.push(call)
      const reply = (options.handler || api.handler)(call as any)
      if (reply.status >= 200 && reply.status < 300) return noteEtag(reply.body ?? null, reply.headers && (reply.headers as any).ETag)
      throw new sdk.EspressoNotifyHttpError('failed', reply.status, (reply.body as any)?.code, p)
    }),
  }
  const handlers = { received: () => undefined as void }
  const adapter = {
    onResponse: () => () => undefined,
    onOpened: () => () => undefined,
    onReceived: (cb: () => void) => ((handlers.received = cb), () => undefined),
    onDismissed: () => () => undefined,
    supportsCategories: () => false,
    setCategories: async () => undefined,
  }
  const store = options.stores ? options.stores.k : new FakeStore()
  const logs: string[] = []
  for (const level of ['log', 'warn', 'error', 'debug', 'info'] as const) jest.spyOn(console, level).mockImplementation((...args: unknown[]) => void logs.push(args.map(String).join(' ')))
  // A request that fails builds error stacks, and the source map of jest recurses without end on a `Math.random` stuck at 0.
  jest.spyOn(Math, 'random').mockReturnValue(options.down ? 0.5 : 0)
  const client = new sdk.PushClient({
    projectId: 'pk_live_inbox',
    pushToken: 'ExponentPushToken[inbox]',
    platform: 'ios',
    transport,
    displayAdapter: adapter,
    autoTrack: false,
    inApp: { autoStart: false },
    _keyStore: store,
    _queueStore: store,
    ...(options.provider ? { identityTokenProvider: options.provider } : {}),
  })
  return { client, api, inboxCalls: () => calls, app: { fire: (next) => state.listener && state.listener(next) }, push: () => handlers.received(), asyncStorage, logs }
}

export async function signedIn(b: Booted, user = 'user-a', token?: string): Promise<void> {
  await b.client.devices.identify({ externalId: user, ...(token ? { identityToken: token } : {}) }, 'ExponentPushToken[inbox]')
}

