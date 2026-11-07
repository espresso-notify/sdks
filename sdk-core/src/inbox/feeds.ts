import { CoreError, Http } from '../http'
import type { InboxStore } from './store'
import { InboxConfig, InboxCount, InboxCounts, InboxError, InboxFilter, InboxMessage, InboxNamedFilter, InboxSeverity, InboxSummary } from './types'

export function toInboxError(e: unknown): InboxError {
  if (e instanceof InboxError) return e
  return e instanceof CoreError ? new InboxError(e.code, e.status, e.retryAfterSeconds) : new InboxError('unknown_error', 0)
}

/** The message as the API sends it (snake_case), as the screens read it (camelCase). */
export function toMessage(r: any): InboxMessage {
  return {
    id: String(r.id),
    notificationId: typeof r.notification_id === 'number' ? r.notification_id : null,
    title: r.title || '',
    body: r.body || '',
    imageUrl: r.image_url || '',
    webUrl: r.web_url || '',
    data: r.data && typeof r.data === 'object' ? r.data : {},
    category: r.category || '',
    severity: (r.severity || 'none') as InboxSeverity,
    actions: Array.isArray(r.actions) ? r.actions : [],
    seen: !!r.seen,
    seenAt: r.seen_at || null,
    read: !!r.read,
    readAt: r.read_at || null,
    clicked: !!r.clicked,
    clickedAt: r.clicked_at || null,
    archived: !!r.archived,
    pinned: !!r.pinned,
    resolvedAction: r.resolved_action || null,
    createdAt: r.created_at || '',
    expiresAt: r.expires_at || '',
  }
}

function wireFilter(f: InboxFilter): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  if (f.state) out.state = f.state
  if (f.category && f.category.length) out.category = f.category
  if (f.severity && f.severity.length) out.severity = f.severity
  return out
}

export interface Feeds {
  refresh(feed: string, filter?: InboxFilter): Promise<void>
  loadMore(feed: string): Promise<void>
  summary(): Promise<InboxSummary>
  counts(filters: InboxNamedFilter[]): Promise<InboxCounts>
  config(): Promise<InboxConfig>
}

export const DEFAULT_FEED = 'all'

/**
 * Saved queries over the store: each feed is a filter, a cursor and a list of ids, so a message in two feeds is one object (INB-17.3). Answers
 * that come back after the user changed or the list was started over are dropped by the `alive` check.
 */
export function createFeeds(deps: { http: Http; store: InboxStore; pageSize: number; alive(): () => boolean }): Feeds {
  const { http, store } = deps
  let etag: string | null = null
  let last: InboxSummary | null = null
  let config: Promise<InboxConfig> | null = null

  async function call<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn()
    } catch (e) {
      throw toInboxError(e)
    }
  }

  function page(feed: string, cursor: string | null): Promise<{ items: InboxMessage[]; next: string | null }> {
    const f = store.feed(feed)!
    const query: Record<string, string> = { limit: String(deps.pageSize), state: f.filter.state || 'active' }
    if (f.filter.category && f.filter.category.length) query.category = f.filter.category.join(',')
    if (f.filter.severity && f.filter.severity.length) query.severity = f.filter.severity.join(',')
    if (cursor) query.cursor = cursor
    return call(async () => {
      const res = await http.request({ method: 'GET', path: '/v1/inbox/messages', query })
      const body = res.body || {}
      return { items: (Array.isArray(body.items) ? body.items : []).map(toMessage), next: typeof body.next_cursor === 'string' ? body.next_cursor : null }
    })
  }

  return {
    async refresh(feed, filter) {
      const f = store.ensureFeed(feed, filter || store.feed(feed)?.filter || { state: 'active' })
      const alive = deps.alive()
      const gen = f.gen
      if (f.status !== 'ready') store.setStatus(feed, 'loading')
      try {
        const { items, next } = await page(feed, null)
        if (alive() && store.feed(feed)?.gen === gen) store.setPage(feed, items, next, false)
      } catch (e) {
        if (alive()) store.setStatus(feed, store.feed(feed)?.ids.length ? 'ready' : 'error')
        throw e
      }
    },
    async loadMore(feed) {
      const f = store.feed(feed)
      if (!f || !f.hasMore || !f.cursor || f.status === 'loading' || f.status === 'loadingMore') return
      const alive = deps.alive()
      const gen = f.gen
      store.setStatus(feed, 'loadingMore')
      try {
        const { items, next } = await page(feed, f.cursor)
        if (alive() && store.feed(feed)?.gen === gen) store.setPage(feed, items, next, true)
      } catch (e) {
        if (alive()) store.setStatus(feed, 'ready')
        throw e
      }
    },
    async summary() {
      const alive = deps.alive()
      const res = await call(() => http.request({ method: 'GET', path: '/v1/inbox/summary', headers: etag ? { 'If-None-Match': etag } : undefined }))
      if (res.status === 304 && last) {
        if (alive()) store.setSummary(last.unseen, last.unread, last.capped)
        return last
      }
      const b = res.body || {}
      const out = { unseen: Number(b.unseen) || 0, unread: Number(b.unread) || 0, capped: !!b.capped }
      etag = res.headers.get('ETag')
      last = out
      if (alive()) store.setSummary(out.unseen, out.unread, out.capped)
      return out
    },
    async counts(filters) {
      const alive = deps.alive()
      const res = await call(() => http.request({ method: 'POST', path: '/v1/inbox/counts', body: { filters: filters.map((f) => ({ name: f.name, ...wireFilter(f) })) } }))
      const b = res.body || {}
      const counts: Record<string, InboxCount> = {}
      Object.keys(b.counts || {}).forEach((k) => {
        const c = b.counts[k]
        counts[k] = { unseen: Number(c.unseen) || 0, unread: Number(c.unread) || 0, total: Number(c.total) || 0 }
      })
      if (alive()) store.setCounts(filters, counts, !!b.capped)
      return { counts, capped: !!b.capped }
    },
    config() {
      if (!config) {
        config = call(async () => {
          const b = (await http.request({ method: 'GET', path: '/v1/inbox/config' })).body || {}
          return {
            badge: b.badge === 'unread' ? 'unread' : 'unseen',
            pageSize: Number(b.page_size) || deps.pageSize,
            retentionDays: Number(b.retention_days) || 0,
            maxTabs: Number(b.max_tabs) || 0,
            features: { realtime: !!(b.features && b.features.realtime), actions: !!(b.features && b.features.actions), pin: !!(b.features && b.features.pin) },
            tabs: (Array.isArray(b.tabs) ? b.tabs : []).map((t: any) => ({ id: String(t.id), names: t.names || {}, filter: { state: t.filter?.state, category: t.filter?.category, severity: t.filter?.severity } })),
            appearance: b.appearance ?? null,
          } as InboxConfig
        })
        config.catch(() => (config = null))
      }
      return config
    },
  }
}
