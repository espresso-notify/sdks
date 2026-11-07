// The facade: the whole inbox against a fake server with the contract of the design (INB-17 to INB-19).
import { InboxClient } from '../src/inbox/types'
import { createMemoryStorage } from '../src/storage'
import { ChannelHub } from './helpers/channels'
import { FakeClock, flushPromises } from './helpers/fakes'
import { FakeInboxApi } from './helpers/inboxApi'
import { makeClient } from './helpers/inbox'

const ids = (c: InboxClient, feed = 'all') => c.getSnapshot().feeds[feed].items.map((m) => m.id)

describe('the complete scenario against a fake server (INB-17)', () => {
  it('lists, pages, counts by tab, marks, archives, deletes, acts in bulk and renews the token once', async () => {
    const api = new FakeInboxApi(7, (n) => ({ category: n % 2 ? 'news' : 'promo' }))
    const h = makeClient({ api, extra: { pageSize: 3 } })
    const { client, server, clock } = h

    await client.refresh()
    expect(ids(client)).toEqual(['m1', 'm2', 'm3'])
    expect(client.getSnapshot().feeds.all.hasMore).toBe(true)
    expect([client.getSnapshot().unseen, client.getSnapshot().unread]).toEqual([7, 7])

    await client.loadMore()
    await client.loadMore()
    expect(ids(client)).toEqual(['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7'])
    expect(client.getSnapshot().feeds.all.hasMore).toBe(false)

    const counted = await client.counts([{ name: 'all', state: 'active' }, { name: 'promo', state: 'active', category: ['promo'] }])
    expect(counted.counts.promo).toEqual({ unseen: 3, unread: 3, total: 3 })
    expect(client.getSnapshot().counts.all.total).toBe(7)

    const read = client.markRead(['m1', 'm2'])
    expect(client.getSnapshot().unread).toBe(5)
    await clock.advance(250)
    await read
    expect(api.rows.slice(0, 2).every((r) => r.read)).toBe(true)
    expect(client.getSnapshot().counts.promo.unread).toBe(2)

    await client.archive('m3')
    expect(ids(client)).not.toContain('m3')
    expect(api.rows[2].archived).toBe(true)
    await client.unarchive('m3')
    expect(ids(client)).toContain('m3')
    await client.markUnread('m1')
    await client.click('m4')
    expect(client.getSnapshot().feeds.all.items.find((m) => m.id === 'm4')!.clicked).toBe(true)
    await client.remove('m7')
    expect(api.rows[6].deleted).toBe(true)

    await client.markAllSeen({ category: ['news'] })
    expect(api.rows.filter((r) => r.category === 'news' && !r.deleted).every((r) => r.seen)).toBe(true)
    await client.archiveRead()
    expect(api.rows.filter((r) => r.read && !r.deleted).every((r) => r.archived)).toBe(true)
    await client.archiveAll({ category: ['promo'] })
    await client.markAllRead()
    await expect(client.removeAll({ confirm: false })).rejects.toMatchObject({ code: 'confirmation_required' })
    await client.removeAll({ confirm: true })
    expect(api.rows.every((r) => r.deleted || r.archived)).toBe(true)
    expect(client.getSnapshot().feeds.all.items).toEqual([])
    // after the bulk actions the numbers are the server's
    await flushPromises()
    expect([client.getSnapshot().unseen, client.getSnapshot().unread]).toEqual([0, 0])
    expect(server.calls.every((c) => c.headers['Authorization'] === 'Bearer pk_test')).toBe(true)
  })

  it('renews the token once under three concurrent calls and the app does not notice', async () => {
    const h = makeClient()
    h.api.valid.delete('tok-1')
    h.api.valid.add('never')
    await Promise.all([h.client.refresh(), h.client.summary(), h.client.counts([{ name: 'all' }])])
    expect(h.token.renews).toBe(1)
    expect(h.client.getSnapshot().feeds.all.items).toHaveLength(5)
  })

  it('reads the config and takes the badge from the project', async () => {
    const h = makeClient()
    const config = await h.client.getConfig()
    expect(config).toMatchObject({ badge: 'unseen', pageSize: 20, retentionDays: 30, maxTabs: 5, features: { realtime: false, actions: false, pin: false } })
    expect(config.tabs[0]).toMatchObject({ id: 't1', filter: { state: 'active' } })
  })

  it('rejects every method with inbox_not_identified, without a request, while no user is set', async () => {
    const h = makeClient({ user: null })
    const c = h.client
    const calls: Array<() => Promise<unknown>> = [
      () => c.refresh(), () => c.loadMore(), () => c.summary(), () => c.counts([{ name: 'a' }]), () => c.markSeen('a'), () => c.markRead('a'), () => c.markUnread('a'),
      () => c.archive('a'), () => c.unarchive('a'), () => c.remove('a'), () => c.click('a'), () => c.markAllSeen(), () => c.markAllRead(), () => c.archiveRead(), () => c.archiveAll(),
      () => c.removeAll({ confirm: true }), () => c.getConfig(),
    ]
    for (const call of calls) await expect(call()).rejects.toMatchObject({ code: 'inbox_not_identified', status: 0, name: 'InboxError' })
    expect(h.server.calls).toHaveLength(0)
  })

  it('exposes the API of INB-17.2 and nothing else', () => {
    const h = makeClient()
    expect(Object.keys(h.client).sort()).toEqual(
      ['refresh', 'loadMore', 'summary', 'counts', 'markSeen', 'markRead', 'markUnread', 'archive', 'unarchive', 'remove', 'click', 'markAllSeen', 'markAllRead', 'archiveRead', 'archiveAll', 'removeAll', 'getConfig', 'hint', 'setUser', 'subscribe', 'getSnapshot', 'destroy'].sort(),
    )
  })

  it('a saved query registered by refresh(feed, filter) pages on its own', async () => {
    const h = makeClient({ api: new FakeInboxApi(6, (n) => ({ category: n <= 2 ? 'promo' : 'news' })) })
    await h.client.refresh('promo', { state: 'active', category: ['promo'] })
    expect(ids(h.client, 'promo')).toEqual(['m1', 'm2'])
    await h.client.refresh('archive', { state: 'archived' })
    expect(ids(h.client, 'archive')).toEqual([])
  })
})

describe('refusals reach the app by code (INB-17.4, INB-20.5)', () => {
  it('inbox_disabled and origin_not_allowed reject with the code and the hints do not retry', async () => {
    for (const code of ['inbox_disabled', 'origin_not_allowed']) {
      const h = makeClient()
      h.api.disabled = code
      await expect(h.client.refresh()).rejects.toMatchObject({ code, status: 403 })
      expect(h.client.getSnapshot().error).toBe(code)
      const before = h.server.calls.length
      await h.client.hint('foreground')
      await h.clock.advance(60_000)
      await h.client.hint('reopen')
      expect(h.server.calls.length).toBe(before)
    }
  })

  it('an action refused by the server puts the screen back and rejects with the code', async () => {
    const h = makeClient()
    await h.client.refresh()
    h.api.disabled = 'inbox_unavailable'
    const failing = h.client.archive('m1')
    failing.catch(() => undefined)
    expect(ids(h.client)).not.toContain('m1')
    await expect(failing).rejects.toMatchObject({ code: 'inbox_unavailable' })
    expect(ids(h.client)).toContain('m1')
  })
})

describe('refresh on hints, in the foreground only (INB-18)', () => {
  it('a push, the app coming back and a reopen refresh through the transport; the background asks nothing', async () => {
    const h = makeClient()
    await h.client.refresh()
    const base = h.server.calls.length
    h.lifecycle()!.background()
    await h.client.hint('foreground')
    await h.client.hint('manual')
    void h.client.hint('push_received')
    await h.clock.advance(10_000)
    expect(h.server.calls.length).toBe(base)
    h.lifecycle()!.foreground()
    await flushPromises()
    expect(h.server.calls.length).toBeGreaterThan(base)
  })

  it('a push shows the new message after the random wait', async () => {
    const h = makeClient()
    await h.client.refresh()
    await h.clock.advance(6000)
    h.api.rows.unshift({ ...h.api.rows[0], id: 'new', title: 'Fresh' })
    void h.client.hint('push_received')
    await h.clock.advance(3000)
    expect(ids(h.client)[0]).toBe('new')
  })

  it('reopening after more than 60 seconds fetches before the list shows', async () => {
    const h = makeClient()
    await h.client.refresh()
    h.api.rows.unshift({ ...h.api.rows[0], id: 'later' })
    await h.clock.advance(61_000)
    await h.client.hint('reopen')
    expect(ids(h.client)[0]).toBe('later')
  })

  it('the network coming back sends what was waiting in the queue', async () => {
    const h = makeClient()
    await h.client.refresh()
    const real = h.api.handler
    h.server.handler = () => ({ status: -1 })
    await h.client.archive('m1')
    h.server.handler = real
    h.lifecycle()!.online()
    await flushPromises()
    expect(h.api.rows[0].archived).toBe(true)
  })
})

describe('two tabs of one user (INB-18.5)', () => {
  it('a change in one tab reaches the other in under a second with no request of its own, and only one tab fetches for a hint', async () => {
    const hub = new ChannelHub()
    const clock = new FakeClock()
    const api = new FakeInboxApi()
    const a = makeClient({ api, hub, clock })
    const b = makeClient({ api, hub, clock })
    await a.client.refresh()
    await b.client.refresh()
    await flushPromises()

    b.server.calls.length = 0
    a.server.calls.length = 0
    await a.client.hint('manual')
    await flushPromises()
    expect(a.server.calls.length + b.server.calls.length).toBeGreaterThan(0)
    expect(a.server.calls.length === 0 || b.server.calls.length === 0).toBe(true)

    a.server.calls.length = 0
    b.server.calls.length = 0
    const archived = a.client.archive('m2')
    await flushPromises()
    expect(ids(b.client)).not.toContain('m2')
    expect(b.client.getSnapshot().unseen).toBe(a.client.getSnapshot().unseen)
    expect(b.server.calls).toHaveLength(0)
    await archived
  })

  it('a refusal in the tab that asked is told to the other tab too', async () => {
    const hub = new ChannelHub()
    const clock = new FakeClock()
    const api = new FakeInboxApi()
    const a = makeClient({ api, hub, clock })
    const b = makeClient({ api, hub, clock })
    await a.client.refresh()
    await b.client.refresh()
    await flushPromises()
    api.disabled = 'inbox_unavailable'
    const bad = a.client.archive('m1')
    bad.catch(() => undefined)
    await flushPromises()
    await expect(bad).rejects.toMatchObject({ code: 'inbox_unavailable' })
    await flushPromises()
    expect(ids(b.client)).toContain('m1')
  })
})

describe('the cache, the queue and the logout (INB-19)', () => {
  const stored = async (storage: ReturnType<typeof createMemoryStorage>, keys: string[]) => {
    const found: string[] = []
    for (const k of keys) if ((await storage.get(k)) !== null) found.push(k)
    return found
  }
  const keyOf = (user: string, name: string) => `espresso:inbox:v1:pk_test:${user}:${name}`

  it('shows the cached first page first, marked stale, until a refresh succeeds', async () => {
    const storage = createMemoryStorage()
    const first = makeClient({ storage })
    await first.client.refresh()
    await flushPromises()
    expect(await storage.get(keyOf('ana', 'cache'))).not.toBeNull()
    first.client.destroy()

    // A new start with the network down: the list comes from the cache.
    const offline = makeClient({ storage })
    offline.server.handler = () => ({ status: -1 })
    await flushPromises()
    const snap = offline.client.getSnapshot()
    expect(snap.feeds.all.items.map((m) => m.id)).toEqual(['m1', 'm2', 'm3', 'm4', 'm5'])
    expect(snap.feeds.all.stale).toBe(true)
    await expect(offline.client.refresh()).rejects.toMatchObject({ code: 'network_error', status: 0 })
    expect(offline.client.getSnapshot().feeds.all.stale).toBe(true)

    offline.server.handler = offline.api.handler
    await offline.client.refresh()
    expect(offline.client.getSnapshot().feeds.all.stale).toBe(false)
  })

  it('offline: the action is seen at once, kept through a restart and reflected by the server when the network is back', async () => {
    const storage = createMemoryStorage()
    const h = makeClient({ storage })
    await h.client.refresh()
    h.server.handler = () => ({ status: -1 })
    await h.client.archive('m1')
    expect(ids(h.client)).not.toContain('m1')
    expect(await storage.get(keyOf('ana', 'queue'))).toContain('archive')
    expect(h.api.rows[0].archived).toBe(false)
    h.client.destroy() // the client is closed, not logged out: the queue stays in the storage
    expect(await storage.get(keyOf('ana', 'queue'))).toContain('archive')

    const second = makeClient({ storage, api: h.api })
    await flushPromises()
    expect(second.client.getSnapshot().feeds.all.stale).toBe(true)
    expect(ids(second.client)).not.toContain('m1')
    await second.clock.advance(1000)
    expect(second.server.calls.map((c) => c.body && c.body.action)).toEqual(['archive'])
    expect(h.api.rows[0].archived).toBe(true)
    expect(await storage.get(keyOf('ana', 'queue'))).toBe('[]')
  })

  it('never writes the identity token to the storage', async () => {
    const storage = createMemoryStorage()
    const seen: string[] = []
    const spy = { ...storage, set: async (k: string, v: string) => { seen.push(k + '=' + v); await storage.set(k, v) } }
    const h = makeClient({ storage: spy })
    await h.client.refresh()
    const real = h.api.handler
    h.server.handler = () => ({ status: -1 })
    await h.client.archive('m1')
    h.server.handler = real
    await flushPromises()
    expect(seen.length).toBeGreaterThan(0)
    expect(seen.join('\n')).not.toMatch(/tok-/)
  })

  it('another user, setUser(null) and destroy leave no key of the person who went away, and the memory is empty', async () => {
    const storage = createMemoryStorage()
    const h = makeClient({ storage })
    await h.client.refresh()
    const real = h.api.handler
    h.server.handler = () => ({ status: -1 })
    await h.client.archive('m1')
    h.server.handler = real
    expect(await stored(storage, [keyOf('ana', 'cache'), keyOf('ana', 'queue')])).toHaveLength(2)

    h.client.setUser('bia')
    await flushPromises()
    expect(await stored(storage, [keyOf('ana', 'cache'), keyOf('ana', 'queue')])).toEqual([])
    expect(h.client.getSnapshot().feeds.all.items).toEqual([])
    expect([h.client.getSnapshot().unseen, h.client.getSnapshot().unread]).toEqual([0, 0])

    await h.client.refresh()
    await flushPromises()
    expect(await storage.get(keyOf('bia', 'cache'))).not.toBeNull()
    h.client.setUser(null)
    await flushPromises()
    expect(await stored(storage, [keyOf('bia', 'cache'), keyOf('bia', 'queue')])).toEqual([])
    await expect(h.client.refresh()).rejects.toMatchObject({ code: 'inbox_not_identified' })
  })

  it('a request that was in flight when the user changed does not put the old messages in the new inbox', async () => {
    const h = makeClient()
    let release: () => void = () => undefined
    const gate = new Promise<void>((r) => (release = r))
    const real = h.api.handler
    h.server.handler = async (call) => {
      await gate
      return real(call)
    }
    const pending = h.client.refresh()
    pending.catch(() => undefined)
    await flushPromises()
    h.client.setUser('bia')
    release()
    await pending.catch(() => undefined)
    await flushPromises()
    expect(h.client.getSnapshot().feeds.all.items).toEqual([])
  })

  it('a storage that throws keeps the inbox working from memory and nothing reaches the app', async () => {
    const broken = {
      get: async () => {
        throw new Error('blocked')
      },
      set: async () => {
        throw new Error('quota')
      },
      remove: async () => {
        throw new Error('blocked')
      },
    }
    const h = makeClient({ storage: broken })
    await expect(h.client.refresh()).resolves.toBeUndefined()
    await expect(h.client.archive('m1')).resolves.toBeUndefined()
    expect(ids(h.client)).not.toContain('m1')
    expect(() => h.client.setUser('bia')).not.toThrow()
  })

  it('works with no storage at all', async () => {
    const h = makeClient()
    await h.client.refresh()
    expect(ids(h.client)).toHaveLength(5)
  })

  it('warns when the 51st queued action pushed the oldest out', async () => {
    const h = makeClient({ api: new FakeInboxApi(60), storage: createMemoryStorage() })
    await h.client.refresh('all')
    h.server.handler = () => ({ status: -1 })
    for (let i = 1; i <= 51; i++) await h.client.archive(`m${i}`)
    expect(h.warnings).toEqual(['queue_overflow'])
  })
})
