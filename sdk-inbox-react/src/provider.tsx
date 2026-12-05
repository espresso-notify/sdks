import { createInboxClient } from '@espresso-notify/core/inbox'
import type { InboxClient, InboxConfig, InboxSnapshot, StorageAdapter, TokenSource } from '@espresso-notify/core/inbox'
import type { ChannelFactory, LifecycleHooks } from '@espresso-notify/core/inbox'
import { createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { ReactElement, ReactNode } from 'react'
import type { InboxClientLike, InboxContextValue } from './types'
import { InboxUiProvider, useUiValue } from './ui'
import type { InboxUiProps } from './ui'
import { webDefaults } from './webDefaults'
import type { WebDefaults } from './webDefaults'

const EMPTY: InboxSnapshot = { feeds: {}, unseen: 0, unread: 0, badge: 0, capped: false, counts: {}, status: 'idle', error: null }
const noopSubscribe = (): (() => void) => () => undefined

export interface InboxProviderProps extends InboxUiProps {
  /** A client the app already has (`push.inbox` of the web SDK). With it the provider creates nothing and the options below are ignored. */
  client?: InboxClientLike
  /** With `client`: whether a user is identified. Default true. */
  identified?: boolean
  /** The API address, for example `https://api.espressonotify.com`. */
  baseUrl?: string
  /** The public key (`pk_...`) of the project. */
  projectKey?: string
  /** The identity token of the signed-in user: `get` for every request, `renew` once after a 401. */
  tokenSource?: TokenSource
  /** The external id of the signed-in user. Null or absent: nobody is identified and the client asks for nothing. */
  userId?: string | null
  /** Where the cache lives; the browser pieces (`webDefaults()`) when absent. Pass `false` to `defaults` to keep everything in memory. */
  storage?: StorageAdapter
  broadcast?: ChannelFactory
  lifecycle?: LifecycleHooks
  /** The browser pieces. Default `webDefaults()`, read in the browser after mount; `false` for none. */
  defaults?: WebDefaults | false
  pageSize?: number
  /** What the bell counts. Set it on the client the provider makes; with a `client` of your own, pass here the `badge` you gave it. Absent: the setting of the project. */
  badge?: 'unseen' | 'unread'
  /** Headers sent on every request. */
  headers?: Record<string, string>
  children?: ReactNode
}

const InboxContext = createContext<InboxContextValue | null>(null)

/** Gives the screens the inbox client and its snapshot. Create it once, high in the tree; everything below reads it with `useInbox`. */
export function InboxProvider(props: InboxProviderProps): ReactElement {
  const { client: external, userId = null, baseUrl, projectKey } = props
  const ui = useUiValue(props)
  const live = useRef(props)
  live.current = props
  const [owned, setOwned] = useState<InboxClient | null>(null)
  // The clients that were given a person. For one that never was, no `userId` may be a session still loading, so it is not a sign out.
  const withPerson = useRef(new WeakSet<InboxClient>())

  useEffect(() => {
    if (external || !baseUrl || !projectKey) return undefined
    const p = live.current
    const d = p.defaults === false ? {} : p.defaults || webDefaults()
    const made = createInboxClient({
      baseUrl,
      projectKey,
      // Read through the ref: a new token function on a re-render does not rebuild the client.
      tokenSource: {
        get: async () => (live.current.tokenSource ? live.current.tokenSource.get() : null),
        renew: async () => {
          const source = live.current.tokenSource
          if (!source || !source.renew) throw new Error('identity_token_unavailable')
          return source.renew()
        },
      },
      user: live.current.userId ?? null,
      storage: p.storage || d.storage,
      broadcast: p.broadcast || d.broadcast,
      lifecycle: p.lifecycle || d.lifecycle,
      pageSize: p.pageSize,
      badge: p.badge,
      headers: p.headers,
    })
    if (live.current.userId) withPerson.current.add(made)
    setOwned(made)
    return () => {
      made.destroy()
      setOwned(null)
    }
  }, [external, baseUrl, projectKey])

  useEffect(() => {
    if (!owned || (!userId && !withPerson.current.has(owned))) return
    if (userId) withPerson.current.add(owned)
    owned.setUser(userId)
  }, [owned, userId])

  const client: InboxClientLike | null = external || owned
  const identified = external ? props.identified !== false : Boolean(userId)

  const [config, setConfig] = useState<InboxConfig | null>(null)
  useEffect(() => {
    setConfig(null)
    if (!client || !identified) return undefined
    let current = true
    client.getConfig().then(
      (c) => current && setConfig(c),
      () => current && setConfig(null),
    )
    return () => {
      current = false
    }
  }, [client, identified])

  // The first look: the cache shows at once and a refresh brings the numbers. A hint never rejects.
  useEffect(() => {
    if (client && identified) void client.hint('reopen')
  }, [client, identified])

  const subscribe = useMemo(() => (client ? client.subscribe : noopSubscribe), [client])
  const read = useMemo(() => (client ? client.getSnapshot : () => EMPTY), [client])
  const snapshot = useSyncExternalStore(subscribe, read, () => EMPTY)

  const value = useMemo<InboxContextValue>(
    () => ({ ...snapshot, client, identified, config, badgeMode: props.badge || (config && config.badge) || 'unseen', unavailable: snapshot.error === 'inbox_disabled' }),
    [snapshot, client, identified, config, props.badge],
  )
  return (
    <InboxUiProvider value={ui}>
      <InboxContext.Provider value={value}>{props.children}</InboxContext.Provider>
    </InboxUiProvider>
  )
}

/** The inbox client and its snapshot. It re-renders once per change of the snapshot. */
export function useInbox(): InboxContextValue {
  const value = useContext(InboxContext)
  if (!value) throw new Error('useInbox needs an <InboxProvider> above it')
  return value
}
