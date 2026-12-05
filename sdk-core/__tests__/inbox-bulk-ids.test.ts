// feature: inbox.api
//
// The ids of a bulk archive and the Undo that restores all of them (INB-08.10, INB-17, decision D3 of 2026-11-25): archive_read and archive_all resolve
// with the ids the API listed (loaded or not), and unarchive of any number of ids goes in requests of at most 100 ids, in order, stopping at the first refusal.
import { InboxMessage } from '../src/inbox/types'
import { flushPromises } from './helpers/fakes'
import { FakeInboxApi } from './helpers/inboxApi'
import { makeActions, makeClient, okActions } from './helpers/inbox'

const idList = (n: number): string[] => Array.from({ length: n }, (_, i) => `x${i + 1}`)
const actionCalls = (h: ReturnType<typeof makeActions>) => h.server.calls.filter((c) => c.path === '/v1/inbox/messages/actions')

describe('a bulk archive resolves with the ids the API listed', () => {
  it.each(['archive_read', 'archive_all'] as const)('%s resolves with the ids of the answer, including messages the screen never loaded', async (action) => {
    const h = makeActions({ extra: () => ({ seen: true, read: true }) })
    const listed = ['m1', 'm2', 'far-1', 'far-2', 'far-3']
    h.server.handler = (call) => (call.path === '/v1/inbox/messages/bulk' ? { status: 200, body: { updated: 5, ids: listed } } : okActions(call))
    const ids = await h.actions.bulk(action)
    expect(ids).toEqual(listed)
    expect(h.store.get('m1')!.archived).toBe(true)
  })

  it('the other bulk actions resolve with no ids', async () => {
    const h = makeActions()
    h.server.handler = (call) => (call.path === '/v1/inbox/messages/bulk' ? { status: 200, body: { updated: 5, ids: ['m1'] } } : okActions(call))
    expect(await h.actions.bulk('seen_all')).toEqual([])
    expect(await h.actions.bulk('read_all')).toEqual([])
    expect(await h.actions.bulk('delete_all', undefined, true)).toEqual([])
  })

  it('an answer without ids (an older server) resolves with the ids the screen archived', async () => {
    const h = makeActions({ extra: () => ({ seen: true, read: true }) })
    h.server.handler = (call) => (call.path === '/v1/inbox/messages/bulk' ? { status: 200, body: { updated: 5 } } : okActions(call))
    expect(await h.actions.bulk('archive_read')).toEqual(['m1', 'm2', 'm3', 'm4', 'm5'])
  })

  it('keeps at most 500 ids and only the strings of the answer', async () => {
    const h = makeActions({ extra: () => ({ seen: true, read: true }) })
    const many = [...idList(520), 7, null] as unknown[]
    h.server.handler = (call) => (call.path === '/v1/inbox/messages/bulk' ? { status: 200, body: { updated: 520, ids: many } } : okActions(call))
    const ids = await h.actions.bulk('archive_all')
    expect(ids).toHaveLength(500)
    expect(ids.every((id) => typeof id === 'string')).toBe(true)
  })

  it('a refused bulk archive rejects and puts the messages back', async () => {
    const h = makeActions({ extra: () => ({ seen: true, read: true }) })
    h.server.handler = (call) => (call.path === '/v1/inbox/messages/bulk' ? { status: 503, body: { error: 'x', code: 'inbox_unavailable' } } : okActions(call))
    await expect(h.actions.bulk('archive_read')).rejects.toMatchObject({ code: 'inbox_unavailable' })
    expect(h.store.get('m1')!.archived).toBe(false)
  })
})

describe('unarchive goes in requests of at most 100 ids, in order (INB-17.5)', () => {
  it.each([
    [99, [99]],
    [100, [100]],
    [101, [100, 1]],
    [500, [100, 100, 100, 100, 100]],
  ])('%i ids make the requests %j, and together they carry every id once, in the order given', async (n, sizes) => {
    const h = makeActions()
    h.server.handler = okActions
    const list = idList(n)
    await h.actions.ids('unarchive', list)
    const calls = actionCalls(h)
    expect(calls.map((c) => c.body.ids.length)).toEqual(sizes)
    expect(calls.every((c) => c.body.action === 'unarchive')).toBe(true)
    expect(calls.flatMap((c) => c.body.ids)).toEqual(list)
  })

  it('stops at the first refusal: the next requests are not sent, the error says how many ids were left and what they would have changed goes back', async () => {
    const h = makeActions({ extra: () => ({ seen: true, read: true, archived: true }) })
    // the five loaded messages sit at the end of the list, so they are in the last request
    const list = [...idList(245), 'm1', 'm2', 'm3', 'm4', 'm5']
    let n = 0
    h.server.handler = (call) => (call.path === '/v1/inbox/messages/actions' && ++n === 2 ? { status: 503, body: { error: 'x', code: 'inbox_unavailable' } } : okActions(call))
    const error: any = await h.actions.ids('unarchive', list).then(
      () => null,
      (e) => e,
    )
    expect(error).toMatchObject({ name: 'InboxError', code: 'inbox_unavailable', status: 503, remaining: 150 })
    expect(actionCalls(h).map((c) => c.body.ids.length)).toEqual([100, 100])
    expect((h.store.get('m1') as InboxMessage | undefined)?.archived).toBe(true)
    expect(h.store.getSnapshot().feeds.all.items.map((m) => m.id)).toEqual([])
  })

  it('a single refused request rejects with its code and is the only request sent', async () => {
    const h = makeActions()
    h.server.handler = () => ({ status: 503, body: { error: 'x', code: 'inbox_unavailable' } })
    await expect(h.actions.ids('unarchive', idList(40))).rejects.toMatchObject({ code: 'inbox_unavailable' })
    expect(actionCalls(h)).toHaveLength(1)
  })
})

describe('through the client: archive in bulk, then Undo restores all of them', () => {
  it('Undo of an archive of 250 messages the screen loaded 20 of restores the 250 on the server and brings the rest back to the list', async () => {
    const api = new FakeInboxApi(250, () => ({ seen: true, read: true }))
    const { client, server, clock } = makeClient({ api, extra: { pageSize: 20 } })
    await client.refresh()
    expect(client.getSnapshot().feeds.all.items).toHaveLength(20)

    const ids = await client.archiveRead()
    expect(ids).toHaveLength(250)
    expect(api.rows.every((r) => r.archived)).toBe(true)
    expect(client.getSnapshot().feeds.all.items).toEqual([])

    await client.unarchive(ids)
    await clock.advance(0)
    await flushPromises()
    expect(api.rows.every((r) => !r.archived)).toBe(true)
    expect(server.calls.filter((c) => c.path === '/v1/inbox/messages/actions').map((c) => c.body.ids.length)).toEqual([100, 100, 50])
    expect(client.getSnapshot().feeds.all.items.length).toBeGreaterThan(0)
  })
})
