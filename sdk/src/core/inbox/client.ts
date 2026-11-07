import { createHttp } from '../http'
import { defaultPorts, Ports } from '../ports'
import { createSession, WEB_SESSION_INACTIVITY_MS } from '../session'
import { bindSessionToUser, createUserBinding } from '../session-user'
import { resilientStorage } from '../storage'
import { createCleanup, scopeStorage, storageScope } from '../storage-scoped'
import { BroadcastSync, createBroadcastSync } from '../sync'
import { createDefaultTransport } from '../transport'
import { Actions, createActions } from './actions'
import { DEFAULT_FEED, Feeds, createFeeds } from './feeds'
import { EntryQueue, Entry, createEntryQueue } from './queue'
import { Refresh, createRefresh } from './refresh'
import { CacheRecord, createInboxStore } from './store'
import { InboxClient, InboxClientOptions, InboxError, InboxFilter } from './types'

const NAMESPACE = 'espresso:inbox:v1'
const NAMES = ['cache', 'queue']

/** Everything that belongs to one person: it is built when the user is set and dropped when the user changes. */
interface Scope {
  feeds: Feeds
  actions: Actions
  queue: EntryQueue
  refresh: Refresh
  sync: BroadcastSync
  /** Stops the timers, the channel and the requests in flight; the stored data stays. */
  stop(): void
  /** Takes the cache and the queue of the person out of the storage, for good. */
  wipe: ReturnType<typeof createCleanup>
}

export function createInboxClient(options: InboxClientOptions): InboxClient {
  const base = defaultPorts()
  const ports: Ports = { ...base, ...(options.clock || {}), fetch: options.fetch || base.fetch }
  const store = createInboxStore({ badge: options.badge })
  const binding = createUserBinding()
  const session = createSession({ ports, rule: { kind: 'web', inactivityMs: WEB_SESSION_INACTIVITY_MS }, lifecycle: options.lifecycle })
  const transport = options.transport || createDefaultTransport(ports)
  const http = createHttp({
    baseUrl: options.baseUrl,
    ports,
    headers: () => ({ ...(options.headers || {}), Authorization: 'Bearer ' + options.projectKey }),
    tokenSource: options.tokenSource,
  })
  const storage = options.storage ? resilientStorage(options.storage) : undefined
  const pageSize = options.pageSize || 20
  let scope: Scope | null = null
  let generation = 0
  let destroyed = false

  const alive = (): (() => boolean) => {
    const mine = generation
    return () => mine === generation
  }
  const need = (): Scope => {
    if (!scope || destroyed) throw new InboxError('inbox_not_identified', 0)
    return scope
  }

  function setup(user: string): void {
    const cleanup = createCleanup()
    const scoped = storage ? scopeStorage(storage, storageScope(NAMESPACE, options.projectKey, user), NAMES) : undefined
    const sync = createBroadcastSync({ factory: options.broadcast, name: storageScope(NAMESPACE, options.projectKey, user), ports, visible: session.isForeground() })
    const holder: { queue?: EntryQueue } = {}
    const stillMine = alive()

    const persist = (): void => {
      if (scoped && stillMine()) void scoped.set('cache', JSON.stringify(store.toCache())).catch(() => undefined)
    }
    const share = (): void => {
      if (stillMine()) sync.post('state', { record: store.toCache(), at: ports.now() })
    }

    const feeds = createFeeds({ http, store, pageSize, alive })
    const refresh = createRefresh({
      ports,
      store,
      feeds,
      isVisible: () => session.isForeground(),
      isLeader: () => sync.isLeader(),
      alive,
      onFresh: () => {
        persist()
        share()
      },
    })
    const actions = createActions({
      http,
      store,
      ports,
      queue: () => holder.queue!,
      onEntry: (entry) => sync.post('apply', entry),
      onSettled: () => {
        persist()
        share()
      },
      reconcile: () => void feeds.summary().catch(() => undefined),
    })
    const queue = createEntryQueue({
      ports,
      storage: scoped,
      send: actions.send,
      onOverflow: () => options.onWarning && options.onWarning('queue_overflow'),
    })
    holder.queue = queue

    sync.onMessage((type, payload) => {
      if (!stillMine()) return
      if (type === 'apply') actions.applyRemote(payload as Entry)
      else if (type === 'state') {
        const m = payload as { record: CacheRecord; at: number }
        store.hydrate(m.record, true)
        refresh.markFresh(m.at)
      }
    })

    store.reset()
    store.ensureFeed(DEFAULT_FEED, { state: 'active' })
    scope = {
      feeds,
      actions,
      queue,
      refresh,
      sync,
      stop() {
        actions.stop()
        queue.stop()
        sync.close()
      },
      wipe: cleanup,
    }

    if (scoped) {
      cleanup.add(() => queue.clear())
      cleanup.add(() => scoped.clear())
    }

    transport.start(refresh)
    if (scoped) {
      // The cache first, then what the queue still owes the server on top of it: an action taken offline stays done on the screen after a restart.
      void Promise.all([scoped.get('cache').catch(() => null), queue.load().catch(() => undefined)]).then(([raw]) => {
        if (!stillMine()) return
        if (raw) store.hydrate(JSON.parse(raw) as CacheRecord)
        queue.pending().forEach((entry) => actions.applyRemote(entry))
      }).catch(() => undefined)
    }
  }

  /** Drops the person: `wipe` is for logout and a change of user, not for a client that is merely closed (the data stays for the next start). */
  function teardown(wipe: boolean): void {
    generation += 1
    const gone = scope
    scope = null
    transport.stop()
    if (gone) {
      gone.stop()
      if (wipe) void gone.wipe.run()
    }
    store.reset()
  }

  session.events.on('foreground', () => {
    if (!scope) return
    scope.sync.setVisible(true)
    void transport.hint('foreground')
  })
  session.events.on('background', () => scope && scope.sync.setVisible(false))
  session.events.on('online', () => scope && void scope.queue.nudge())
  bindSessionToUser(binding, session)
  binding.onChange((next) => {
    teardown(true)
    if (next !== null && !destroyed) setup(next)
  })
  if (options.user) binding.set(options.user)

  const ids = (run: (s: Scope, list: string | string[]) => Promise<void>) => async (list: string | string[]) => run(need(), list)
  const bulk = (action: 'seen_all' | 'read_all' | 'archive_all' | 'archive_read') => async (filter?: { category?: string[]; severity?: InboxFilter['severity'] }) => need().actions.bulk(action, filter)

  return {
    async refresh(feed, filter) {
      const s = need()
      if (!feed) return s.refresh.all()
      store.ensureFeed(feed, filter || store.feed(feed)?.filter || { state: 'active' })
      await Promise.all([s.feeds.refresh(feed), s.feeds.summary()])
    },
    async loadMore(feed) {
      await need().feeds.loadMore(feed || DEFAULT_FEED)
    },
    async summary() {
      return need().feeds.summary()
    },
    async counts(filters) {
      return need().feeds.counts(filters)
    },
    markSeen: ids((s, l) => s.actions.ids('seen', l)),
    markRead: ids((s, l) => s.actions.ids('read', l)),
    markUnread: ids((s, l) => s.actions.ids('unread', l)),
    archive: ids((s, l) => s.actions.ids('archive', l)),
    unarchive: ids((s, l) => s.actions.ids('unarchive', l)),
    remove: ids((s, l) => s.actions.ids('delete', l)),
    click: ids((s, l) => s.actions.ids('click', l)),
    markAllSeen: bulk('seen_all'),
    markAllRead: bulk('read_all'),
    archiveRead: bulk('archive_read'),
    archiveAll: bulk('archive_all'),
    async removeAll(o) {
      return need().actions.bulk('delete_all', o && o.filter, o && o.confirm)
    },
    async getConfig() {
      const config = await need().feeds.config()
      if (!options.badge) store.setBadge(config.badge)
      return config
    },
    async hint(hint) {
      if (scope && !destroyed) await transport.hint(hint)
    },
    setUser(externalId) {
      if (!destroyed) binding.set(externalId)
    },
    subscribe: store.subscribe,
    getSnapshot: store.getSnapshot,
    destroy() {
      if (destroyed) return
      destroyed = true
      teardown(false)
      session.stop()
    },
  }
}
