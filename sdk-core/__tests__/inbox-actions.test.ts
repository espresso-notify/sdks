// Optimistic actions, the 250 ms window and the offline queue (INB-17.4, INB-17.5, INB-19.2, INB-19.3).
import { InboxMessage } from '../src/inbox/types'
import { flushPromises } from './helpers/fakes'
import { makeActions, okActions, wire } from './helpers/inbox'

const msg = (h: ReturnType<typeof makeActions>, id: string): InboxMessage | undefined => h.store.get(id)
const numbers = (h: ReturnType<typeof makeActions>) => {
  const s = h.store.getSnapshot()
  return [s.unseen, s.unread]
}

describe('an action changes the screen at once and the server after (INB-17.4)', () => {
  it.each([
    ['seen', (m: InboxMessage) => m.seen, [4, 5]],
    ['read', (m: InboxMessage) => m.read && m.seen, [4, 4]],
    ['click', (m: InboxMessage) => m.clicked && m.read && m.seen, [4, 4]],
    ['archive', (m: InboxMessage) => m.archived, [4, 4]],
  ] as const)('%s on an unseen unread message updates the message and the numbers before the answer', async (action, check, expected) => {
    const h = makeActions()
    let release: () => void = () => undefined
    const gate = new Promise<void>((r) => (release = r))
    h.server.handler = async (call) => {
      await gate
      return okActions(call)
    }
    const done = h.actions.ids(action, 'm1')
    await flushPromises()
    if (action === 'seen' || action === 'read') await h.clock.advance(250)
    expect(check(msg(h, 'm1')!)).toBe(true)
    expect(numbers(h)).toEqual(expected)
    release()
    await done
    expect(h.server.calls[0].body).toEqual({ action, ids: ['m1'] })
    expect(numbers(h)).toEqual(expected)
  })

  it('archive takes the message out of the active feed and unarchive brings it back, remove deletes it, unread flips it back', async () => {
    const h = makeActions({ extra: () => ({ seen: true, read: true }) })
    h.store.setSummary(0, 0, false)
    h.server.handler = okActions
    await h.actions.ids('archive', 'm1')
    expect(h.store.getSnapshot().feeds.all.items.map((m) => m.id)).toEqual(['m2', 'm3', 'm4', 'm5'])
    await h.actions.ids('unarchive', 'm1')
    expect(h.store.getSnapshot().feeds.all.items.map((m) => m.id)).toEqual(['m1', 'm2', 'm3', 'm4', 'm5'])
    await h.actions.ids('unread', 'm2')
    expect(msg(h, 'm2')!.read).toBe(false)
    expect(numbers(h)).toEqual([0, 1])
    await h.actions.ids('delete', 'm3')
    expect(msg(h, 'm3')).toBeUndefined()
    expect(h.store.getSnapshot().feeds.all.items.map((m) => m.id)).toEqual(['m1', 'm2', 'm4', 'm5'])
    expect(h.server.calls.map((c) => c.body.action)).toEqual(['archive', 'unarchive', 'unread', 'delete'])
  })

  it('a refusal puts the message and the numbers back and rejects with the code', async () => {
    const h = makeActions()
    h.server.handler = () => ({ status: 503, body: { error: 'x', code: 'inbox_unavailable' } })
    const before = h.store.getSnapshot()
    await expect(h.actions.ids('archive', 'm2')).rejects.toMatchObject({ code: 'inbox_unavailable', status: 503, name: 'InboxError' })
    expect(msg(h, 'm2')!.archived).toBe(false)
    expect(numbers(h)).toEqual([5, 5])
    expect(h.store.getSnapshot().feeds.all.items.map((m) => m.id)).toEqual(['m1', 'm2', 'm3', 'm4', 'm5'])
    expect(h.queue.pending()).toEqual([])
    expect(h.store.getSnapshot().feeds.all.items[0]).toBe(before.feeds.all.items[0])
  })

  it('a refusal puts back the numbers of the tabs too', async () => {
    const h = makeActions({ extra: (n) => ({ category: n <= 2 ? 'promo' : 'news' }) })
    h.store.setCounts([{ name: 'all', state: 'active' }, { name: 'promo', state: 'active', category: ['promo'] }], { all: { unseen: 5, unread: 5, total: 5 }, promo: { unseen: 2, unread: 2, total: 2 } }, false)
    let release: () => void = () => undefined
    const gate = new Promise<void>((r) => (release = r))
    h.server.handler = async () => {
      await gate
      return { status: 429, body: { error: 'x', code: 'rate_limited' }, headers: { 'Retry-After': '9' } }
    }
    const pending = h.actions.ids('archive', 'm1')
    pending.catch(() => undefined)
    await flushPromises()
    expect(h.store.getSnapshot().counts.promo).toEqual({ unseen: 1, unread: 1, total: 1 })
    expect(h.store.getSnapshot().counts.all.total).toBe(4)
    release()
    await expect(pending).rejects.toMatchObject({ code: 'rate_limited', retryAfterSeconds: 9 })
    expect(h.store.getSnapshot().counts.promo).toEqual({ unseen: 2, unread: 2, total: 2 })
    expect(h.store.getSnapshot().counts.all).toEqual({ unseen: 5, unread: 5, total: 5 })
  })

  it('a refusal undoes only its own fields: a later click on the same message stays', async () => {
    const h = makeActions()
    let release: () => void = () => undefined
    const gate = new Promise<void>((r) => (release = r))
    h.server.handler = async (call) => {
      if (call.body.action === 'archive') {
        await gate
        return { status: 503, body: { error: 'x', code: 'inbox_unavailable' } }
      }
      return okActions(call)
    }
    const archive = h.actions.ids('archive', 'm1')
    archive.catch(() => undefined)
    await flushPromises()
    expect(msg(h, 'm1')!.archived).toBe(true)
    const click = h.actions.ids('click', 'm1')
    release()
    await click
    await expect(archive).rejects.toMatchObject({ code: 'inbox_unavailable' })
    expect(msg(h, 'm1')!.archived).toBe(false)
    expect(msg(h, 'm1')!.clicked).toBe(true)
    expect(numbers(h)).toEqual([4, 4])
  })

  it('a message the API no longer has leaves the screen and the numbers are asked again', async () => {
    const h = makeActions()
    h.server.handler = () => ({ status: 404, body: { error: 'x', code: 'message_not_found' } })
    await expect(h.actions.ids('archive', 'm3')).rejects.toMatchObject({ code: 'message_not_found', status: 404 })
    expect(msg(h, 'm3')).toBeUndefined()
    expect(h.reconciled()).toBe(1)
  })
})

describe('markSeen and markRead join within 250 ms into one request of at most 100 ids (INB-17.5)', () => {
  it('five calls inside the window are one request with the five ids, and every call resolves', async () => {
    const h = makeActions()
    h.server.handler = okActions
    const settled: number[] = []
    const calls = ['m1', 'm2', 'm3', 'm4', 'm5'].map((id, i) => h.actions.ids('read', id).then(() => settled.push(i)))
    await h.clock.advance(100)
    expect(h.server.calls).toHaveLength(0)
    await h.clock.advance(150)
    await Promise.all(calls)
    expect(h.server.calls).toHaveLength(1)
    expect(h.server.calls[0].body).toEqual({ action: 'read', ids: ['m1', 'm2', 'm3', 'm4', 'm5'] })
    expect(settled.sort()).toEqual([0, 1, 2, 3, 4])
  })

  it('seen and read keep their own windows, and a repeated id goes once', async () => {
    const h = makeActions()
    h.server.handler = okActions
    const p = [h.actions.ids('seen', ['m1', 'm2']), h.actions.ids('seen', ['m2', 'm3']), h.actions.ids('read', 'm4')]
    await h.clock.advance(250)
    await Promise.all(p)
    expect(h.server.calls.map((c) => [c.body.action, c.body.ids])).toEqual([['seen', ['m1', 'm2', 'm3']], ['read', ['m4']]])
  })

  it('150 ids are cut at 100: two requests of 100 and 50, and the call resolves after both', async () => {
    const h = makeActions({ count: 150 })
    h.server.handler = okActions
    const ids = Array.from({ length: 150 }, (_, i) => `m${i + 1}`)
    const done = h.actions.ids('seen', ids)
    await h.clock.advance(250)
    await done
    expect(h.server.calls.map((c) => c.body.ids.length)).toEqual([100, 50])
    expect(numbers(h)).toEqual([0, 150])
  })

  it('a message that already shows as seen is not sent again', async () => {
    const h = makeActions({ extra: (n) => ({ seen: n === 1 }) })
    h.server.handler = okActions
    await h.actions.ids('seen', 'm1')
    expect(h.server.calls).toHaveLength(0)
    const done = h.actions.ids('seen', ['m1', 'm2'])
    await h.clock.advance(250)
    await done
    expect(h.server.calls[0].body.ids).toEqual(['m2'])
  })

  it('a refusal of the joined request puts back every call and rejects every call', async () => {
    const h = makeActions()
    h.server.handler = () => ({ status: 503, body: { error: 'x', code: 'inbox_unavailable' } })
    const a = h.actions.ids('read', 'm1')
    const b = h.actions.ids('read', 'm2')
    const settled = Promise.allSettled([a, b])
    await h.clock.advance(250)
    const results = await settled
    expect(results.map((r) => r.status)).toEqual(['rejected', 'rejected'])
    expect(numbers(h)).toEqual([5, 5])
    expect(msg(h, 'm1')!.read).toBe(false)
  })
})

describe('bulk actions (INB-17.2, INB-17.4)', () => {
  it('markAllRead with a filter changes the matching messages, sends the filter and asks the numbers again', async () => {
    const h = makeActions({ extra: (n) => ({ category: n <= 2 ? 'promo' : 'news' }) })
    h.server.handler = okActions
    const done = h.actions.bulk('read_all', { category: ['promo'] })
    await flushPromises()
    expect(['m1', 'm2'].every((id) => msg(h, id)!.read)).toBe(true)
    expect(msg(h, 'm3')!.read).toBe(false)
    expect(numbers(h)).toEqual([3, 3])
    await done
    expect(h.server.calls[0].body).toEqual({ action: 'read_all', filter: { category: ['promo'] } })
    expect(h.reconciled()).toBe(1)
  })

  it('archive_read archives only the read messages; a failure puts them back', async () => {
    const h = makeActions({ extra: (n) => ({ read: n <= 2, seen: n <= 2 }) })
    let release: () => void = () => undefined
    const gate = new Promise<void>((r) => (release = r))
    h.server.handler = async () => {
      await gate
      return { status: 503, body: { error: 'x', code: 'inbox_unavailable' } }
    }
    const done = h.actions.bulk('archive_read')
    done.catch(() => undefined)
    await flushPromises()
    expect(h.store.getSnapshot().feeds.all.items.map((m) => m.id)).toEqual(['m3', 'm4', 'm5'])
    release()
    await expect(done).rejects.toMatchObject({ code: 'inbox_unavailable' })
    expect(h.store.getSnapshot().feeds.all.items).toHaveLength(5)
    expect(numbers(h)).toEqual([5, 5])
  })

  it('markAllSeen and archiveAll act on the active messages', async () => {
    const h = makeActions()
    h.server.handler = okActions
    await h.actions.bulk('seen_all')
    expect(numbers(h)).toEqual([0, 5])
    await h.actions.bulk('archive_all')
    expect(h.store.getSnapshot().feeds.all.items).toEqual([])
    expect(h.server.calls.map((c) => c.body.action)).toEqual(['seen_all', 'archive_all'])
  })

  it('delete_all asks for an explicit confirmation: without it nothing is sent and nothing changes', async () => {
    const h = makeActions()
    h.server.handler = okActions
    await expect(h.actions.bulk('delete_all')).rejects.toMatchObject({ code: 'confirmation_required', status: 0 })
    await expect(h.actions.bulk('delete_all', undefined, false)).rejects.toMatchObject({ code: 'confirmation_required' })
    expect(h.server.calls).toHaveLength(0)
    expect(h.store.getSnapshot().feeds.all.items).toHaveLength(5)
    await h.actions.bulk('delete_all', undefined, true)
    expect(h.server.calls[0].body).toEqual({ action: 'delete_all', confirm: true })
    expect(h.store.getSnapshot().feeds.all.items).toEqual([])
  })
})

describe('the offline queue (INB-19.2, INB-19.3)', () => {
  it('keeps the action, answers the call at once, survives a restart and replays in order when the network returns', async () => {
    const h = makeActions()
    h.server.handler = () => ({ status: -1 })
    await h.actions.ids('archive', 'm1')
    await h.actions.ids('delete', 'm2')
    await h.actions.ids('unarchive', 'm1')
    expect(msg(h, 'm2')).toBeUndefined()
    expect(h.queue.pending().map((e) => e.action)).toEqual(['archive', 'delete', 'unarchive'])
    const saved = JSON.parse((await h.storage.get('queue'))!)
    expect(saved.map((e: any) => e.action)).toEqual(['archive', 'delete', 'unarchive'])

    // The app restarts: a new queue loads what the storage kept.
    const again = h.restart()
    await again.queue.load()
    expect(again.queue.pending()).toHaveLength(3)
    h.server.calls.length = 0
    h.server.handler = okActions
    await again.queue.nudge()
    expect(h.server.calls.map((c) => c.body.action)).toEqual(['archive', 'delete', 'unarchive'])
    expect(again.queue.pending()).toEqual([])
    expect(await h.storage.get('queue')).toBe('[]')
  })

  it('replays in order after the retry delay when nothing nudges it', async () => {
    const h = makeActions()
    h.server.handler = () => ({ status: -1 })
    await h.actions.ids('archive', 'm1')
    await h.actions.ids('archive', 'm2')
    h.server.calls.length = 0
    h.server.handler = okActions
    await h.clock.advance(2100)
    expect(h.server.calls.map((c) => c.body.ids[0])).toEqual(['m1', 'm2'])
  })

  it('drops the entry the API refuses with 404 message_not_found and sends the ones behind it', async () => {
    const h = makeActions()
    h.server.handler = () => ({ status: -1 })
    await h.actions.ids('archive', 'm1')
    await h.actions.ids('archive', 'm2')
    const again = h.restart()
    await again.queue.load()
    h.server.calls.length = 0
    h.server.handler = (call) => (call.body.ids[0] === 'm1' ? { status: 404, body: { error: 'x', code: 'message_not_found' } } : okActions(call))
    await again.queue.nudge()
    expect(h.server.calls.map((c) => c.body.ids[0])).toEqual(['m1', 'm2'])
    expect(again.queue.pending()).toEqual([])
  })

  it('a queue of 51 entries drops the oldest and says so', async () => {
    const h = makeActions({ count: 60 })
    h.server.handler = () => ({ status: -1 })
    for (let i = 1; i <= 51; i++) await h.actions.ids('archive', `m${i}`)
    expect(h.queue.pending()).toHaveLength(50)
    expect((h.queue.pending()[0] as any).ids).toEqual(['m2'])
    expect(h.overflow).toHaveLength(1)
    expect((h.overflow[0][0] as any).ids).toEqual(['m1'])
  })

  it('keeps only ids and actions in the storage: no token, no title, no body', async () => {
    const h = makeActions()
    h.server.handler = () => ({ status: -1 })
    const read = h.actions.ids('read', 'm1')
    await h.clock.advance(250)
    await read
    await h.actions.ids('archive', 'm2')
    const raw = (await h.storage.get('queue'))!
    expect(raw).not.toContain('tok')
    expect(raw).not.toContain('Title')
    expect(raw).not.toContain('Body')
    expect(Object.keys(JSON.parse(raw)[0]).sort()).toEqual(['action', 'id', 'ids'])
  })

  it('a refusal while online does not stay in the queue', async () => {
    const h = makeActions()
    h.server.handler = () => ({ status: 400, body: { error: 'x', code: 'invalid_request' } })
    await expect(h.actions.ids('archive', 'm1')).rejects.toMatchObject({ code: 'invalid_request' })
    expect(h.queue.pending()).toEqual([])
    expect(await h.storage.get('queue')).toBe('[]')
  })

  it('the entries of the other tab are applied without a request', () => {
    const h = makeActions()
    h.actions.applyRemote({ id: 'x', action: 'read', ids: ['m1'] })
    h.actions.applyRemote({ id: 'y', action: 'archive_all' })
    expect(h.server.calls).toHaveLength(0)
    expect(h.store.getSnapshot().feeds.all.items).toEqual([])
  })
})

describe('the wire', () => {
  it('uses the action names of the API', async () => {
    const h = makeActions()
    h.server.handler = okActions
    await h.actions.ids('click', 'm1')
    expect(h.server.calls[0].path).toBe('/v1/inbox/messages/actions')
    expect(wire(1).id).toBe('m1')
  })
})
