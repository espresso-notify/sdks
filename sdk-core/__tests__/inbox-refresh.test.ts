// The refresh policy and the transport interface (INB-18.1 to INB-18.4, INB-18.6, INB-18.7).
import { Hint, Transport, TransportHandlers, createDefaultTransport } from '../src/transport'
import { createRefresh } from '../src/inbox/refresh'
import { FakeClock } from './helpers/fakes'
import { listHandler, makeFeeds, wire } from './helpers/inbox'

/** A transport over fake handlers that count the refreshes. */
function transportSetup(opts: { visible?: boolean; random?: number; lastRefresh?: () => number } = {}) {
  const clock = new FakeClock()
  const ports = { ...clock.ports(), random: () => opts.random ?? 0 }
  const state = { visible: opts.visible !== false, refreshes: 0, last: 0 }
  const handlers: TransportHandlers = {
    refresh: async () => {
      state.refreshes += 1
      state.last = clock.nowMs
    },
    lastRefreshAt: opts.lastRefresh || (() => state.last),
    isVisible: () => state.visible,
  }
  const transport = createDefaultTransport(ports)
  transport.start(handlers)
  return { clock, transport, state }
}

describe('hints become at most one refresh in 5 seconds (INB-18.1, INB-18.2)', () => {
  it('five hints in 4 seconds cause one refresh', async () => {
    const { clock, transport, state } = transportSetup()
    const hints: Hint[] = ['foreground', 'manual', 'foreground', 'reopen', 'manual']
    for (const h of hints) {
      void transport.hint(h)
      await clock.advance(800)
    }
    expect(state.refreshes).toBe(1)
  })

  it('a hint 5 seconds after the last refresh causes the next one', async () => {
    const { clock, transport, state } = transportSetup()
    await transport.hint('manual')
    await clock.advance(4999)
    await transport.hint('manual')
    expect(state.refreshes).toBe(1)
    await clock.advance(1)
    await transport.hint('manual')
    expect(state.refreshes).toBe(2)
  })

  it('a push inside the window earns one more refresh at its end, not before, and once for many pushes', async () => {
    const { clock, transport, state } = transportSetup()
    await transport.hint('foreground')
    await clock.advance(1000)
    void transport.hint('push_received')
    void transport.hint('push_received')
    void transport.hint('server_event')
    await clock.advance(3900)
    expect(state.refreshes).toBe(1)
    await clock.advance(100)
    expect(state.refreshes).toBe(2)
    await clock.advance(20_000)
    expect(state.refreshes).toBe(2)
  })

  it('a push waits a random 0 to 3 seconds before it counts', async () => {
    for (const [random, wait] of [[0.5, 1500], [0.999, 2997]] as const) {
      const { clock, transport, state } = transportSetup({ random })
      let done = false
      void transport.hint('push_received').then(() => (done = true))
      await clock.advance(wait - 1)
      expect(state.refreshes).toBe(0)
      expect(done).toBe(false)
      await clock.advance(1)
      expect(state.refreshes).toBe(1)
      expect(done).toBe(true)
    }
  })

  it('the other hints do not wait', async () => {
    const { transport, state } = transportSetup({ random: 0.9 })
    await transport.hint('foreground')
    expect(state.refreshes).toBe(1)
  })
})

describe('reopening the inbox (INB-18.3)', () => {
  it('after more than 60 seconds the list is fetched again and the hint resolves when it is done', async () => {
    const { clock, transport, state } = transportSetup()
    await transport.hint('manual')
    await clock.advance(60_001)
    await transport.hint('reopen')
    expect(state.refreshes).toBe(2)
  })

  it('within 60 seconds of a successful refresh it asks nothing', async () => {
    const { clock, transport, state } = transportSetup()
    await transport.hint('manual')
    await clock.advance(60_000)
    await transport.hint('reopen')
    expect(state.refreshes).toBe(1)
  })

  it('without any refresh yet it fetches', async () => {
    const { transport, state } = transportSetup()
    await transport.hint('reopen')
    expect(state.refreshes).toBe(1)
  })
})

describe('a hidden page or a background app sends nothing (INB-18.4)', () => {
  it('no hint reaches the handler while hidden, the push included, and the first visible hint does', async () => {
    const { clock, transport, state } = transportSetup()
    state.visible = false
    void transport.hint('push_received')
    await transport.hint('foreground')
    await transport.hint('reopen')
    await clock.advance(10_000)
    expect(state.refreshes).toBe(0)
    state.visible = true
    await transport.hint('foreground')
    expect(state.refreshes).toBe(1)
  })
})

describe('the transport can be replaced and stopped (INB-18.6, INB-18.7)', () => {
  it('stop drops a push that was waiting and a refresh that was scheduled, and resolves their callers', async () => {
    const { clock, transport, state } = transportSetup({ random: 0.9 })
    const waiting = transport.hint('push_received')
    await transport.hint('foreground')
    const before = state.refreshes
    void transport.hint('server_event')
    transport.stop()
    await waiting
    await clock.advance(30_000)
    expect(state.refreshes).toBe(before)
  })

  it('a transport by server events fits the interface and drives the same handler without a change of the client', async () => {
    const clock = new FakeClock()
    let push: () => Promise<void> = async () => undefined
    const events: Transport = {
      start(h) {
        push = () => h.refresh()
      },
      stop() {
        push = async () => undefined
      },
      hint: async () => undefined,
    }
    const { feeds, store, server } = makeFeeds()
    server.handler = listHandler([wire(1)], () => ({ status: 200, body: { unseen: 1, unread: 1, capped: false } }))
    const refresh = createRefresh({ ports: clock.ports(), store, feeds, isVisible: () => true, isLeader: () => true, alive: () => () => true })
    store.ensureFeed('all', { state: 'active' })
    events.start(refresh)
    await push()
    expect(store.getSnapshot().feeds.all.items.map((m) => m.id)).toEqual(['m1'])
  })
})

describe('what a refresh does (INB-18.2, INB-18.4, INB-18.5)', () => {
  function refreshSetup(flags: { visible?: boolean; leader?: boolean } = {}) {
    const parts = makeFeeds()
    const f = { visible: flags.visible !== false, leader: flags.leader !== false }
    const refresh = createRefresh({ ports: parts.clock.ports(), store: parts.store, feeds: parts.feeds, isVisible: () => f.visible, isLeader: () => f.leader, alive: () => () => true })
    parts.store.ensureFeed('all', { state: 'active' })
    return { ...parts, refresh, f }
  }
  const summary = { status: 200, body: { unseen: 2, unread: 3, capped: false } }

  it('fetches the first page of every feed and the summary, and the counts of the tabs once they were asked', async () => {
    const h = refreshSetup()
    h.server.handler = listHandler([wire(1), wire(2)], (call) => (call.path === '/v1/inbox/counts' ? { status: 200, body: { counts: { all: { unseen: 2, unread: 3, total: 2 } }, capped: false } } : summary))
    h.store.ensureFeed('promo', { state: 'active', category: ['promo'] })
    await h.refresh.refresh()
    expect(h.server.calls.map((c) => c.path).sort()).toEqual(['/v1/inbox/messages', '/v1/inbox/messages', '/v1/inbox/summary'])
    h.store.setCounts([{ name: 'all', state: 'active' }], {}, false)
    await h.refresh.refresh()
    expect(h.server.calls.filter((c) => c.path === '/v1/inbox/counts')).toHaveLength(1)
    const snap = h.store.getSnapshot()
    expect([snap.unseen, snap.unread, snap.status, snap.error]).toEqual([2, 3, 'ready', null])
    expect(h.refresh.lastRefreshAt()).toBe(h.clock.nowMs)
  })

  it('a failed counts call does not fail the refresh', async () => {
    const h = refreshSetup()
    h.store.setCounts([{ name: 'all', state: 'active' }], {}, false)
    h.server.handler = listHandler([wire(1)], (call) => (call.path === '/v1/inbox/counts' ? { status: 429, body: { error: 'x', code: 'rate_limited' } } : summary))
    await expect(h.refresh.all()).resolves.toBeUndefined()
    expect(h.store.getSnapshot().feeds.all.items).toHaveLength(1)
  })

  it('sends nothing while hidden or when another tab leads', async () => {
    const h = refreshSetup({ visible: false })
    await h.refresh.refresh()
    h.f.visible = true
    h.f.leader = false
    await h.refresh.refresh()
    expect(h.server.calls).toHaveLength(0)
  })

  it('a failure shows the code, keeps the list and rejects an explicit refresh', async () => {
    const h = refreshSetup()
    h.server.handler = listHandler([wire(1)], () => summary)
    await h.refresh.all()
    h.server.handler = () => ({ status: 503, body: { error: 'x', code: 'inbox_unavailable' } })
    await expect(h.refresh.all()).rejects.toMatchObject({ code: 'inbox_unavailable', status: 503 })
    const snap = h.store.getSnapshot()
    expect([snap.status, snap.error, snap.feeds.all.items.length]).toEqual(['error', 'inbox_unavailable', 1])
  })

  it('inbox_disabled and origin_not_allowed stop the hints without a retry, and an explicit refresh may try again', async () => {
    for (const code of ['inbox_disabled', 'origin_not_allowed']) {
      const h = refreshSetup()
      h.server.handler = () => ({ status: 403, body: { error: 'x', code } })
      await expect(h.refresh.all()).rejects.toMatchObject({ code, status: 403 })
      expect(h.refresh.blocked()).toBe(code)
      const before = h.server.calls.length
      await h.refresh.refresh()
      await h.refresh.refresh()
      expect(h.server.calls.length).toBe(before)
      h.server.handler = listHandler([wire(1)], () => summary)
      await h.refresh.all()
      expect(h.refresh.blocked()).toBeNull()
    }
  })

  it('a refresh of a user who went away leaves the store alone', async () => {
    let alive = true
    const parts = makeFeeds()
    const refresh = createRefresh({ ports: parts.clock.ports(), store: parts.store, feeds: parts.feeds, isVisible: () => true, isLeader: () => true, alive: () => () => alive })
    parts.store.ensureFeed('all', { state: 'active' })
    parts.server.handler = async (call) => {
      alive = false
      return listHandler([wire(1)], () => summary)(call)
    }
    await refresh.all()
    expect(parts.store.getSnapshot().status).not.toBe('ready')
    expect(refresh.lastRefreshAt()).toBe(0)
  })
})
