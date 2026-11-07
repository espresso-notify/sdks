import type { InboxCount, InboxFeedState, InboxFeedStatus, InboxFilter, InboxMessage, InboxSnapshot } from './types'

/** Whether a message belongs in a feed: archived or not, the categories and the severities. unseen/unread/read re-apply at the next refresh. */
export function inFeed(f: InboxFilter, m: InboxMessage): boolean {
  if ((f.state === 'archived') !== m.archived) return false
  return matchesTags(f, m)
}

function matchesTags(f: InboxFilter, m: InboxMessage): boolean {
  if (f.category && f.category.length && f.category.indexOf(m.category) < 0) return false
  return !(f.severity && f.severity.length && f.severity.indexOf(m.severity) < 0)
}

/** Whether the server counts the message for the filter: the strict state, as the counts route reads it. */
export function counted(f: InboxFilter, m: InboxMessage): boolean {
  const s = f.state || 'active'
  const ok = s === 'archived' ? m.archived : !m.archived && (s === 'active' || (s === 'unseen' ? !m.seen : s === 'unread' ? !m.read : m.read))
  return ok && matchesTags(f, m)
}

export interface Delta {
  unseen: number
  unread: number
  tabs: Record<string, InboxCount>
}

export interface CacheRecord {
  v: 1
  feeds: Record<string, { filter: InboxFilter; items: InboxMessage[]; cursor: string | null }>
  unseen: number
  unread: number
  capped: boolean
}

export const CACHE_MESSAGES = 50

interface Feed {
  filter: InboxFilter
  ids: string[]
  cursor: string | null
  hasMore: boolean
  status: InboxFeedStatus
  stale: boolean
  /** Raised by every reset of the list, so an answer that comes back late is dropped. */
  gen: number
}

export interface InboxStore {
  subscribe(listener: () => void): () => void
  getSnapshot(): InboxSnapshot
  get(id: string): InboxMessage | undefined
  all(): InboxMessage[]
  feed(id: string): Readonly<Feed> | undefined
  feedIds(): string[]
  /** The feed under that name; a different filter starts the list over. */
  ensureFeed(id: string, filter: InboxFilter): Readonly<Feed>
  setStatus(id: string, status: InboxFeedStatus): void
  /** Puts a page into a feed: `append` adds after the loaded ones without repeating an id. */
  setPage(id: string, items: InboxMessage[], cursor: string | null, append: boolean): void
  setSummary(unseen: number, unread: number, capped: boolean): void
  setCounts(filters: Array<InboxFilter & { name: string }>, counts: Record<string, InboxCount>, capped: boolean): void
  countFilters(): Array<InboxFilter & { name: string }>
  setError(code: string | null): void
  setStatusAll(status: InboxSnapshot['status']): void
  setBadge(mode: 'unseen' | 'unread'): void
  /** Replaces a message (or removes it with null) and returns the one that was there. */
  replace(id: string, next: InboxMessage | null): InboxMessage | undefined
  /** What a change of one message does to the counts of the bell and of the tabs. */
  deltaOf(before: InboxMessage | undefined, after: InboxMessage | undefined): Delta
  adjust(delta: Delta, sign: 1 | -1): void
  batch(fn: () => void): void
  toCache(): CacheRecord
  /** Puts a cache record in: `fresh` for what another tab just fetched, otherwise it comes back as stale and only into feeds with nothing yet. */
  hydrate(record: CacheRecord, fresh?: boolean): void
  reset(): void
}

const same = (a: InboxMessage, b: InboxMessage): boolean => {
  const x = a as unknown as Record<string, unknown>
  const y = b as unknown as Record<string, unknown>
  for (const k of Object.keys(x)) {
    if (x[k] !== y[k] && (typeof x[k] !== 'object' || JSON.stringify(x[k]) !== JSON.stringify(y[k]))) return false
  }
  return Object.keys(x).length === Object.keys(y).length
}

const EMPTY: InboxSnapshot = { feeds: {}, unseen: 0, unread: 0, badge: 0, capped: false, counts: {}, status: 'idle', error: null }

function sameArray<T>(a: readonly T[], b: readonly T[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i])
}

export function createInboxStore(options: { badge?: 'unseen' | 'unread' } = {}): InboxStore {
  const messages = new Map<string, InboxMessage>()
  const feeds = new Map<string, Feed>()
  const listeners: Array<() => void> = []
  let snap: InboxSnapshot = EMPTY
  let unseen = 0
  let unread = 0
  let capped = false
  let counts: Record<string, InboxCount> = {}
  let filters: Array<InboxFilter & { name: string }> = []
  let status: InboxSnapshot['status'] = 'idle'
  let error: string | null = null
  let badge: 'unseen' | 'unread' = options.badge || 'unseen'
  let depth = 0
  let gens = 0

  function build(): InboxSnapshot {
    const out: Record<string, InboxFeedState> = {}
    feeds.forEach((f, id) => {
      const items = f.ids.map((i) => messages.get(i)).filter((m): m is InboxMessage => !!m && inFeed(f.filter, m))
      const prev = snap.feeds[id]
      out[id] = prev && prev.hasMore === f.hasMore && prev.status === f.status && prev.stale === f.stale && sameArray(prev.items, items) ? prev : { items, hasMore: f.hasMore, status: f.status, stale: f.stale }
    })
    const ids = Object.keys(out)
    const feedsSame = ids.length === Object.keys(snap.feeds).length && ids.every((id) => snap.feeds[id] === out[id])
    const keep = (k: string, c: InboxCount): InboxCount => {
      const p = snap.counts[k]
      return p && p.unseen === c.unseen && p.unread === c.unread && p.total === c.total ? p : c
    }
    const nextCounts: Record<string, InboxCount> = {}
    Object.keys(counts).forEach((k) => (nextCounts[k] = keep(k, counts[k])))
    const countKeys = Object.keys(nextCounts)
    const countsSame = countKeys.length === Object.keys(snap.counts).length && countKeys.every((k) => snap.counts[k] === nextCounts[k])
    const shown = badge === 'unread' ? unread : unseen
    if (feedsSame && countsSame && snap.unseen === unseen && snap.unread === unread && snap.badge === shown && snap.capped === capped && snap.status === status && snap.error === error) return snap
    return { feeds: feedsSame ? snap.feeds : out, unseen, unread, badge: shown, capped, counts: countsSame ? snap.counts : nextCounts, status, error }
  }

  function commit(): void {
    if (depth > 0) return
    const next = build()
    if (next === snap) return
    snap = next
    listeners.slice().forEach((l) => l())
  }

  function run<T>(fn: () => T): T {
    depth += 1
    try {
      return fn()
    } finally {
      depth -= 1
      commit()
    }
  }

  function gc(): void {
    const used = new Set<string>()
    feeds.forEach((f) => f.ids.forEach((i) => used.add(i)))
    messages.forEach((_m, id) => {
      if (!used.has(id)) messages.delete(id)
    })
  }

  function put(m: InboxMessage): void {
    const old = messages.get(m.id)
    if (!old || !same(old, m)) messages.set(m.id, m)
  }

  const zero = (): InboxCount => ({ unseen: 0, unread: 0, total: 0 })

  return {
    subscribe(listener) {
      listeners.push(listener)
      return () => void listeners.splice(listeners.indexOf(listener) >>> 0, 1)
    },
    getSnapshot: () => snap,
    get: (id) => messages.get(id),
    all: () => Array.from(messages.values()),
    feed: (id) => feeds.get(id),
    feedIds: () => Array.from(feeds.keys()),
    ensureFeed(id, filter) {
      return run(() => {
        const old = feeds.get(id)
        if (old && JSON.stringify(old.filter) === JSON.stringify(filter)) return old
        const feed: Feed = { filter, ids: [], cursor: null, hasMore: false, status: 'idle', stale: false, gen: ++gens }
        feeds.set(id, feed)
        gc()
        return feed
      })
    },
    setStatus(id, next) {
      run(() => {
        const f = feeds.get(id)
        if (f) f.status = next
      })
    },
    setPage(id, items, cursor, append) {
      run(() => {
        const f = feeds.get(id)
        if (!f) return
        items.forEach(put)
        const ids = items.map((m) => m.id)
        f.ids = append ? f.ids.concat(ids.filter((i) => f.ids.indexOf(i) < 0)) : ids
        f.cursor = cursor
        f.hasMore = cursor !== null
        f.stale = false
        f.status = 'ready'
        if (!append) {
          f.gen = ++gens
          gc()
        }
      })
    },
    setSummary(u, r, c) {
      run(() => {
        unseen = u
        unread = r
        capped = c
      })
    },
    setCounts(next, result, c) {
      run(() => {
        filters = next
        counts = result
        capped = c
      })
    },
    countFilters: () => filters,
    setError(code) {
      run(() => {
        error = code
        if (code) status = 'error'
        else if (status === 'error') status = 'ready'
      })
    },
    setStatusAll(next) {
      run(() => {
        status = next
        if (next === 'ready') error = null
      })
    },
    setBadge(mode) {
      run(() => {
        badge = mode
      })
    },
    replace(id, next) {
      return run(() => {
        const old = messages.get(id)
        if (next) put(next)
        else messages.delete(id)
        return old
      })
    },
    deltaOf(before, after) {
      const d: Delta = { unseen: 0, unread: 0, tabs: {} }
      const active: InboxFilter = { state: 'active' }
      const n = (m: InboxMessage | undefined, f: InboxFilter, k: 'seen' | 'read'): number => (m && counted(f, m) && (k === 'seen' ? !m.seen : !m.read) ? 1 : 0)
      d.unseen = n(after, active, 'seen') - n(before, active, 'seen')
      d.unread = n(after, active, 'read') - n(before, active, 'read')
      filters.forEach((f) => {
        const total = (after && counted(f, after) ? 1 : 0) - (before && counted(f, before) ? 1 : 0)
        d.tabs[f.name] = { unseen: n(after, f, 'seen') - n(before, f, 'seen'), unread: n(after, f, 'read') - n(before, f, 'read'), total }
      })
      return d
    },
    adjust(delta, sign) {
      run(() => {
        unseen = Math.max(0, unseen + sign * delta.unseen)
        unread = Math.max(0, unread + sign * delta.unread)
        const next: Record<string, InboxCount> = {}
        Object.keys(counts).forEach((k) => {
          const c = counts[k]
          const d = delta.tabs[k] || zero()
          next[k] = { unseen: Math.max(0, c.unseen + sign * d.unseen), unread: Math.max(0, c.unread + sign * d.unread), total: Math.max(0, c.total + sign * d.total) }
        })
        counts = next
      })
    },
    batch: run,
    toCache() {
      const out: CacheRecord = { v: 1, feeds: {}, unseen, unread, capped }
      feeds.forEach((f, id) => {
        const items = f.ids.map((i) => messages.get(i)).filter((m): m is InboxMessage => !!m)
        if (!items.length) return
        const cut = items.length > CACHE_MESSAGES
        out.feeds[id] = { filter: f.filter, items: items.slice(0, CACHE_MESSAGES), cursor: cut ? null : f.cursor }
      })
      return out
    },
    hydrate(record, fresh) {
      run(() => {
        if (!record || record.v !== 1 || !record.feeds) return
        let loaded = false
        Object.keys(record.feeds).forEach((id) => {
          const f = feeds.get(id)
          const saved = record.feeds[id]
          if (!f || (!fresh && (f.ids.length || f.status === 'ready')) || JSON.stringify(f.filter) !== JSON.stringify(saved.filter)) return
          saved.items.forEach(put)
          f.ids = saved.items.map((m) => m.id)
          f.cursor = saved.cursor
          f.hasMore = saved.cursor !== null
          f.stale = !fresh
          if (fresh) f.status = 'ready'
          loaded = true
        })
        if (loaded) {
          unseen = record.unseen
          unread = record.unread
          capped = record.capped
        }
      })
    },
    reset() {
      run(() => {
        messages.clear()
        feeds.clear()
        unseen = unread = 0
        capped = false
        counts = {}
        filters = []
        status = 'idle'
        error = null
      })
    },
  }
}
