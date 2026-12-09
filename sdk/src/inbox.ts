// `client.inbox`. An app carries only this file until the inbox is used; src/inbox-impl.ts and the core load at the first call.
import type { InboxClient, InboxSnapshot } from './core/inbox'

/** What you read and call on `client.inbox`: the inbox client of the core, without the two calls the SDK makes for you (`setUser`, `destroy`). */
export type InboxApi = Omit<InboxClient, 'setUser' | 'destroy'>

export type {
  InboxBulkFilter,
  InboxConfig,
  InboxCount,
  InboxCounts,
  InboxFeedState,
  InboxFeedStatus,
  InboxFilter,
  InboxMessage,
  InboxNamedFilter,
  InboxSeverity,
  InboxSnapshot,
  InboxState,
  InboxSummary,
} from './core/inbox'

/** The private members of the client the inbox reads. */
export interface ClientView {
  projectId: string
  baseURL: string
  _transport: { request(path: string, options?: { method?: string; headers?: Record<string, string>; body?: string }): Promise<unknown> }
  _displayAdapter: { onReceived(handler: (info: unknown) => void): () => void }
  _trackingUnsubscribes: Array<() => void>
  devices: {
    _currentExternalId(): string | undefined
    _identityTokenOf(): string | undefined
    _renewIdentityTokenForInApp(): Promise<string>
    _identityTokenProvider: unknown
    _inApp: { identityChanged(externalId: string | null, incoming?: string): void } | null
  }
}

interface AsyncStorageLike {
  getItem(key: string): Promise<string | null>
  setItem(key: string, value: string): Promise<void>
  removeItem(key: string): Promise<void>
}

export interface InboxEnv {
  /** `react-native`'s `AppState`, or null outside a React Native runtime. */
  appState(): { currentState?: string; addEventListener(name: string, listener: (state: string) => void): { remove?: () => void } | undefined } | null
  /** The `AsyncStorage` of the app, when it has one; without it the cache lives in memory. */
  asyncStorage(): AsyncStorageLike | null | undefined
}

export interface NativeInboxOptions extends InboxEnv {
  client: ClientView
}

const EMPTY: InboxSnapshot = { feeds: {}, unseen: 0, unread: 0, badge: 0, capped: false, counts: {}, status: 'idle', error: null }
const CALLS = 'refresh loadMore summary counts markSeen markRead markUnread archive unarchive remove click markAllSeen markAllRead archiveRead archiveAll removeAll getConfig hint'.split(' ')

/** Erases what the inbox stored for every person but `keep`, also in an app that never read `client.inbox`. The code loads here, with the call. @internal */
export function eraseStoredInbox(storage: AsyncStorageLike | null | undefined, projectKey: string, keep?: string | null): Promise<void> {
  return import('./inbox-impl').then((m) => m.eraseStored(storage, projectKey, keep)).catch(() => undefined) // the call of the client keeps its own result
}

/** Adds `inbox` to the client class. */
export function attachInbox(client: { prototype: object }, env: InboxEnv): void {
  const made = new WeakMap<object, InboxApi>()
  Object.defineProperty(client.prototype, 'inbox', {
    configurable: true,
    get(this: object): InboxApi {
      let api = made.get(this)
      if (!api) made.set(this, (api = facade({ client: this as ClientView, ...env })))
      return api
    },
  })
}

function facade(options: NativeInboxOptions): InboxApi {
  let impl: InboxApi | null = null
  let loading: Promise<InboxApi> | null = null
  const load = (): Promise<InboxApi> => loading || (loading = import('./inbox-impl').then((m) => (impl = m.createInboxImpl(options))))
  const api: Record<string, unknown> = {
    subscribe(listener: () => void) {
      let off: (() => void) | null | undefined
      load().then((i) => {
        if (off === undefined) {
          off = i.subscribe(listener)
          listener()
        }
      }, () => undefined)
      return () => {
        if (off) off()
        off = null
      }
    },
    getSnapshot: () => (impl ? impl.getSnapshot() : EMPTY),
  }
  for (const name of CALLS) api[name] = (...args: unknown[]) => load().then((i) => (i as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>)[name](...args))
  return api as unknown as InboxApi
}
