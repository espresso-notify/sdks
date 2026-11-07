import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import type { InboxApi, InboxFeedState, InboxFilter, InboxMessage, InboxSnapshot } from './inbox'

/** The feed the hook reads when it is given none: the active messages, newest first. */
const DEFAULT_FEED = 'all'

export interface UseInboxOptions {
  /** The saved query to read: a name of your own (a tab). Each name keeps its own list and cursor. Default: the active messages. */
  feed?: string
  /** The query behind `feed`: state, categories and severities. Saved under the name the first time it is used. */
  filter?: InboxFilter
  /** `false` reads what the client already holds and fetches nothing until you call `refresh()`. Default: `true`. */
  autoRefresh?: boolean
}

export interface UseInbox {
  /** The messages of the feed, newest first. Empty until the first page arrives. */
  messages: readonly InboxMessage[]
  /** What the bell counts, by the `badge` setting of the project. */
  badge: number
  unseen: number
  unread: number
  /** True when the counts stop at their ceiling. */
  capped: boolean
  /** True until the first page of the feed arrives or fails. */
  loading: boolean
  /** The `code` of the last failure (`inbox_disabled`, `inbox_not_identified`, `origin_not_allowed`, `network_error`...), or null. Never retried by the hook. */
  error: string | null
  hasMore: boolean
  /** True while `messages` come from the cache and no refresh has worked since. */
  stale: boolean
  refresh(): Promise<void>
  loadMore(): Promise<void>
  markSeen: InboxApi['markSeen']
  markRead: InboxApi['markRead']
  markUnread: InboxApi['markUnread']
  archive: InboxApi['archive']
  unarchive: InboxApi['unarchive']
  remove: InboxApi['remove']
  click: InboxApi['click']
  markAllSeen: InboxApi['markAllSeen']
  markAllRead: InboxApi['markAllRead']
  archiveRead: InboxApi['archiveRead']
  archiveAll: InboxApi['archiveAll']
  removeAll: InboxApi['removeAll']
  counts: InboxApi['counts']
  getConfig: InboxApi['getConfig']
}

const NO_ITEMS: readonly InboxMessage[] = []
const EMPTY: InboxSnapshot = { feeds: {}, unseen: 0, unread: 0, badge: 0, capped: false, counts: {}, status: 'idle', error: null }
const noopSubscribe = (): (() => void) => () => undefined
const emptySnapshot = (): InboxSnapshot => EMPTY
/** The calls of the inbox the hook hands on as they are. */
const PASS = 'markSeen markRead markUnread archive unarchive remove click markAllSeen markAllRead archiveRead archiveAll removeAll counts getConfig'.split(' ') as Array<keyof InboxApi>

function codeOf(error: unknown): string {
  const code = error && (error as { code?: unknown }).code
  return typeof code === 'string' && code ? code : 'unknown_error'
}

/**
 * The inbox of the signed-in person, for a screen. Pass the client (the `client` of `usePushNotifications`, or `new PushClient(...)`); until it exists the
 * hook is empty and not loading. It reads `client.inbox` with `useSyncExternalStore`, so the screen renders once per change of the inbox, and it fetches
 * the first page of the feed when it mounts. A failure that no retry fixes (`inbox_disabled`, `origin_not_allowed`, `inbox_not_identified`) ends in
 * `error` and is not tried again by the hook.
 *
 * @example
 * const { client } = usePushNotifications({ projectId, externalId, identityTokenProvider })
 * const { messages, unread, markRead, loadMore, hasMore } = useInbox(client)
 */
export function useInbox(client: { inbox: InboxApi } | null | undefined, options: UseInboxOptions = {}): UseInbox {
  const inbox = client ? client.inbox : null
  const feed = options.feed || DEFAULT_FEED
  const filterKey = options.filter ? JSON.stringify(options.filter) : ''
  const autoRefresh = options.autoRefresh !== false
  const snapshot = useSyncExternalStore(inbox ? inbox.subscribe : noopSubscribe, inbox ? inbox.getSnapshot : emptySnapshot, emptySnapshot)
  const [failure, setFailure] = useState<string | null>(null)
  const [fetched, setFetched] = useState(false)
  const filter = options.filter

  const refresh = useMemo(
    () => async (): Promise<void> => {
      if (!inbox) throw Object.assign(new Error('inbox_not_identified'), { code: 'inbox_not_identified', status: 0 })
      try {
        await inbox.refresh(feed, filter)
        setFailure(null)
      } catch (error) {
        setFailure(codeOf(error))
        throw error
      }
    },
    // `filter` is compared by its content (filterKey).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [inbox, feed, filterKey],
  )

  useEffect(() => {
    setFailure(null)
    setFetched(false)
    if (!inbox || !autoRefresh) return undefined
    let current = true
    refresh().then(
      () => current && setFetched(true),
      () => current && setFetched(true),
    )
    return () => {
      current = false
    }
  }, [inbox, refresh, autoRefresh])

  const calls = useMemo(() => {
    const out: Record<string, unknown> = {}
    for (const name of PASS) out[name] = inbox ? inbox[name] : () => Promise.reject(Object.assign(new Error('inbox_not_identified'), { code: 'inbox_not_identified', status: 0 }))
    out.loadMore = () => (inbox ? inbox.loadMore(feed) : Promise.reject(Object.assign(new Error('inbox_not_identified'), { code: 'inbox_not_identified', status: 0 })))
    return out as Pick<UseInbox, 'loadMore' | (typeof PASS)[number] & keyof UseInbox>
  }, [inbox, feed])

  const state: InboxFeedState | undefined = snapshot.feeds[feed]
  const error = failure ?? snapshot.error ?? (state && state.status === 'error' ? 'unknown_error' : null)
  const loading = !!inbox && autoRefresh && !fetched && error === null && (!state || state.status === 'idle' || state.status === 'loading')

  return {
    ...calls,
    refresh,
    messages: state ? state.items : NO_ITEMS,
    badge: snapshot.badge,
    unseen: snapshot.unseen,
    unread: snapshot.unread,
    capped: snapshot.capped,
    loading,
    error,
    hasMore: state ? state.hasMore : false,
    stale: state ? state.stale : false,
  } as UseInbox
}
