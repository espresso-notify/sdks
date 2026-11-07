// The normalized store and the saved-query feeds (INB-17.3, INB-17.8, INB-19.1).
import { toMessage } from '../src/inbox/feeds'
import { createInboxStore } from '../src/inbox/store'
import { InboxMessage } from '../src/inbox/types'
import { listHandler, makeFeeds, wire } from './helpers/inbox'

const rows = (n: number, extra: (i: number) => Record<string, unknown> = () => ({})) => Array.from({ length: n }, (_, i) => wire(i + 1, extra(i + 1)))

describe('feeds as saved queries over messages by id (INB-17.3)', () => {
  it('a message that is in two feeds is one object, and changing it changes both feeds in one notification', async () => {
    const { feeds, store, server } = makeFeeds()
    server.handler = listHandler(rows(3, (i) => ({ category: i === 2 ? 'promo' : 'news' })))
    await feeds.refresh('all', { state: 'active' })
    await feeds.refresh('promo', { state: 'active', category: ['promo'] })
    const snap = store.getSnapshot()
    expect(snap.feeds.all.items.map((m) => m.id)).toEqual(['m1', 'm2', 'm3'])
    expect(snap.feeds.promo.items.map((m) => m.id)).toEqual(['m2'])
    expect(snap.feeds.all.items[1]).toBe(snap.feeds.promo.items[0])

    let notified = 0
    store.subscribe(() => (notified += 1))
    store.replace('m2', { ...store.get('m2')!, read: true })
    expect(notified).toBe(1)
    const next = store.getSnapshot()
    expect(next.feeds.all.items[1].read).toBe(true)
    expect(next.feeds.promo.items[0]).toBe(next.feeds.all.items[1])
    expect(next.feeds.all.items[0]).toBe(snap.feeds.all.items[0])
  })

  it('pages follow the cursor without repeating or losing a message, and hasMore turns false at the end', async () => {
    const { feeds, store, server } = makeFeeds({ pageSize: 2 })
    const list = rows(5)
    // the server repeats m2 at the start of the second page, as a shifted list would
    const handler = listHandler(list)
    server.handler = (call) => {
      const res = handler(call)
      if (call.query.cursor === '2') res.body.items = [list[1], ...res.body.items]
      return res
    }
    await feeds.refresh('all')
    expect(store.getSnapshot().feeds.all.hasMore).toBe(true)
    await feeds.loadMore('all')
    await feeds.loadMore('all')
    const all = store.getSnapshot().feeds.all
    expect(all.items.map((m) => m.id)).toEqual(['m1', 'm2', 'm3', 'm4', 'm5'])
    expect(all.hasMore).toBe(false)
    await feeds.loadMore('all')
    expect(server.calls).toHaveLength(3)
  })

  it('asks the server for the saved query: the limit, the state, the categories and the severities', async () => {
    const { feeds, server } = makeFeeds({ pageSize: 15 })
    server.handler = listHandler([])
    await feeds.refresh('urgent', { state: 'archived', category: ['a', 'b'], severity: ['high', 'medium'] })
    expect(server.calls[0].query).toEqual({ limit: '15', state: 'archived', category: 'a,b', severity: 'high,medium' })
    await feeds.refresh('plain')
    expect(server.calls[1].query).toEqual({ limit: '15', state: 'active' })
  })

  it('an answer that comes back after the list was started over, or after the user changed, is dropped', async () => {
    let alive = true
    const { feeds, store, server } = makeFeeds({ alive: () => alive })
    let release: () => void = () => undefined
    const gate = new Promise<void>((r) => (release = r))
    server.handler = async (call) => {
      await gate
      return listHandler(rows(2))(call)
    }
    const pending = feeds.refresh('all')
    alive = false
    release()
    await pending
    expect(store.getSnapshot().feeds.all.items).toEqual([])
  })

  it('a feed that keeps its items shows them again after a failed refresh, and one without any shows the error', async () => {
    const { feeds, store, server } = makeFeeds()
    server.handler = listHandler(rows(2))
    await feeds.refresh('all')
    server.handler = () => ({ status: 503, body: { error: 'x', code: 'inbox_unavailable' } })
    await expect(feeds.refresh('all')).rejects.toMatchObject({ code: 'inbox_unavailable', status: 503, name: 'InboxError' })
    expect(store.getSnapshot().feeds.all.status).toBe('ready')
    await expect(feeds.refresh('other')).rejects.toMatchObject({ code: 'inbox_unavailable' })
    expect(store.getSnapshot().feeds.other.status).toBe('error')
  })

  it('maps the wire message to camelCase with its defaults', () => {
    const m = toMessage(wire(7, { image_url: 'https://i/x.png', web_url: '/a', category: 'promo', severity: 'high', pinned: true, resolved_action: 'ok' }))
    expect(m).toMatchObject({ id: 'm7', notificationId: 1007, imageUrl: 'https://i/x.png', webUrl: '/a', category: 'promo', severity: 'high', pinned: true, resolvedAction: 'ok', seen: false, archived: false })
    expect(toMessage({ id: 'x' })).toMatchObject({ notificationId: null, title: '', severity: 'none', actions: [], data: {} })
  })
})

describe('the snapshot is stable by content (INB-17.8)', () => {
  it('the same object while nothing changes, and a refresh with the same content does not notify', async () => {
    const { feeds, store, server } = makeFeeds()
    server.handler = listHandler(rows(3))
    await feeds.refresh('all')
    const first = store.getSnapshot()
    expect(store.getSnapshot()).toBe(first)
    let notified = 0
    store.subscribe(() => (notified += 1))
    await feeds.refresh('all')
    expect(store.getSnapshot()).toBe(first)
    expect(notified).toBe(0)
  })

  it('a change of one message gives a new snapshot that keeps the identity of the messages that did not change', async () => {
    const { feeds, store, server } = makeFeeds()
    server.handler = listHandler(rows(3))
    await feeds.refresh('all')
    const first = store.getSnapshot()
    server.handler = listHandler(rows(3, (i) => (i === 3 ? { title: 'Edited' } : {})))
    await feeds.refresh('all')
    const next = store.getSnapshot()
    expect(next).not.toBe(first)
    expect(next.feeds.all.items[2].title).toBe('Edited')
    expect(next.feeds.all.items[0]).toBe(first.feeds.all.items[0])
  })

  it('a consumer in the way of useSyncExternalStore renders once per change of content', async () => {
    const { feeds, store, server } = makeFeeds()
    let rendered = store.getSnapshot()
    let renders = 1
    const check = () => {
      const now = store.getSnapshot()
      if (!Object.is(now, rendered)) {
        rendered = now
        renders += 1
      }
    }
    const off = store.subscribe(check)
    server.handler = listHandler(rows(2))
    await feeds.refresh('all')
    const afterLoad = renders
    await feeds.refresh('all')
    store.replace('m1', { ...store.get('m1')!, seen: true })
    store.replace('m1', { ...store.get('m1')! })
    off()
    expect(afterLoad).toBeGreaterThan(1)
    expect(renders - afterLoad).toBe(1)
  })

  it('an unrelated user action does not hand out a new snapshot: a batch notifies once', () => {
    const store = createInboxStore()
    store.ensureFeed('all', { state: 'active' })
    let notified = 0
    store.subscribe(() => (notified += 1))
    store.batch(() => {
      store.setPage('all', [toMessage(wire(1)), toMessage(wire(2))], null, false)
      store.setSummary(2, 2, false)
    })
    expect(notified).toBe(1)
  })
})

describe('the cache of the first page (INB-19.1)', () => {
  const fifty = (n: number): InboxMessage[] => rows(n).map(toMessage)

  it('keeps at most 50 messages per feed and no cursor when it cut the list', () => {
    const store = createInboxStore()
    store.ensureFeed('all', { state: 'active' })
    store.setPage('all', fifty(60), 'next', false)
    const cache = store.toCache()
    expect(cache.feeds.all.items).toHaveLength(50)
    expect(cache.feeds.all.cursor).toBeNull()
    store.setPage('all', fifty(10), 'c', false)
    expect(store.toCache().feeds.all.cursor).toBe('c')
  })

  it('appears first in a new start as stale with its counts, and a successful refresh clears the flag', async () => {
    const first = createInboxStore()
    first.ensureFeed('all', { state: 'active' })
    first.setPage('all', fifty(3), 'c', false)
    first.setSummary(3, 2, false)
    const record = JSON.parse(JSON.stringify(first.toCache()))

    const { feeds, store, server } = makeFeeds()
    store.ensureFeed('all', { state: 'active' })
    store.hydrate(record)
    let snap = store.getSnapshot()
    expect(snap.feeds.all.items.map((m) => m.id)).toEqual(['m1', 'm2', 'm3'])
    expect(snap.feeds.all.stale).toBe(true)
    expect(snap.feeds.all.hasMore).toBe(true)
    expect([snap.unseen, snap.unread]).toEqual([3, 2])
    server.handler = listHandler(rows(2))
    await feeds.refresh('all')
    snap = store.getSnapshot()
    expect(snap.feeds.all.stale).toBe(false)
    expect(snap.feeds.all.items.map((m) => m.id)).toEqual(['m1', 'm2'])
  })

  it('does not put old data over a list that is already fresh, or into a feed with another filter', async () => {
    const old = createInboxStore()
    old.ensureFeed('all', { state: 'active' })
    old.setPage('all', fifty(3), null, false)
    old.ensureFeed('archived', { state: 'archived' })
    old.setPage('archived', fifty(1), null, false)
    const record = JSON.parse(JSON.stringify(old.toCache()))

    const { feeds, store, server } = makeFeeds()
    server.handler = listHandler(rows(1))
    await feeds.refresh('all')
    store.ensureFeed('archived', { state: 'active', category: ['x'] })
    store.hydrate(record)
    expect(store.getSnapshot().feeds.all.items.map((m) => m.id)).toEqual(['m1'])
    expect(store.getSnapshot().feeds.all.stale).toBe(false)
    expect(store.getSnapshot().feeds.archived.items).toEqual([])
  })
})

describe('the summary and the counts by tab', () => {
  it('reads the summary with a validator and keeps the numbers on a 304', async () => {
    const { feeds, store, server } = makeFeeds()
    server.handler = (call) => (call.headers['If-None-Match'] ? { status: 304 } : { status: 200, body: { unseen: 3, unread: 5, capped: true }, headers: { ETag: '"v1"' } })
    expect(await feeds.summary()).toEqual({ unseen: 3, unread: 5, capped: true })
    expect(await feeds.summary()).toEqual({ unseen: 3, unread: 5, capped: true })
    expect(server.calls[1].headers['If-None-Match']).toBe('"v1"')
    const snap = store.getSnapshot()
    expect([snap.unseen, snap.unread, snap.capped, snap.badge]).toEqual([3, 5, true, 3])
  })

  it('asks the counts of all the tabs in one call and propagates capped', async () => {
    const { feeds, store, server } = makeFeeds()
    server.handler = () => ({ status: 200, body: { counts: { all: { unseen: 3, unread: 5, total: 40 }, promo: { unseen: 1, unread: 1, total: 9 } }, capped: true } })
    const result = await feeds.counts([{ name: 'all', state: 'active' }, { name: 'promo', state: 'active', category: ['promo'] }])
    expect(server.calls).toHaveLength(1)
    expect(server.calls[0].body).toEqual({ filters: [{ name: 'all', state: 'active' }, { name: 'promo', state: 'active', category: ['promo'] }] })
    expect(result.counts.promo).toEqual({ unseen: 1, unread: 1, total: 9 })
    const snap = store.getSnapshot()
    expect(snap.counts.all.total).toBe(40)
    expect(snap.capped).toBe(true)
  })

  it('a failed counts call leaves the list alone and rejects with the code', async () => {
    const { feeds, store, server } = makeFeeds()
    server.handler = listHandler(rows(1), () => ({ status: 429, body: { error: 'x', code: 'rate_limited' }, headers: { 'Retry-After': '3' } }))
    await feeds.refresh('all')
    await expect(feeds.counts([{ name: 'all' }])).rejects.toMatchObject({ code: 'rate_limited', status: 429, retryAfterSeconds: 3 })
    expect(store.getSnapshot().feeds.all.items).toHaveLength(1)
  })

  it('the bell follows the badge setting', async () => {
    const store = createInboxStore({ badge: 'unread' })
    store.setSummary(2, 7, false)
    expect(store.getSnapshot().badge).toBe(7)
    store.setBadge('unseen')
    expect(store.getSnapshot().badge).toBe(2)
  })
})
