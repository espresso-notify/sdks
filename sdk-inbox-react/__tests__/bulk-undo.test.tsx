/** @jest-environment jsdom */
// feature: inbox.ui
//
// "Archive read" and its Undo (INB-21.12, decision D3 of 2026-11-25): Undo restores every message the call archived, as the API lists them, and not only the
// ones the list has loaded. A new archive replaces the pending Undo, and after 5 seconds Undo is gone and nothing is restored.
import { act, fireEvent, screen } from '@testing-library/react'
import { InboxList, UNDO_MS } from '../src'
import { makeWorld, mountWorld } from './helpers/harness'

const bulkCalls = (world: ReturnType<typeof makeWorld>) => world.server.calls.filter((c) => c.path === '/v1/inbox/messages/bulk').map((c) => c.body)
const actionCalls = (world: ReturnType<typeof makeWorld>) => world.server.calls.filter((c) => c.path === '/v1/inbox/messages/actions').map((c) => c.body)
const advance = (world: ReturnType<typeof makeWorld>, ms = 300) => act(() => world.clock.advance(ms))
const archiveRead = async (world: ReturnType<typeof makeWorld>) => {
  fireEvent.click(screen.getByRole('button', { name: 'More actions' }))
  fireEvent.click(screen.getByRole('menuitem', { name: 'Archive read' }))
  await advance(world)
}
const read120 = (n: number) => ({ read: true, seen: true, category: n % 2 ? 'a' : 'b' })
/** The list loads its first page only: a jsdom list has no layout, so it would load every page at once. The API still holds them all. */
const firstPageOnly = (world: ReturnType<typeof makeWorld>): void => {
  const base = world.server.handler
  world.server.handler = (call, index) => (call.path === '/v1/inbox/messages' && call.query.cursor ? { status: 200, body: { items: [], next_cursor: null } } : base(call, index))
}

describe('Undo of "Archive read" restores every message the call archived (INB-21.12)', () => {
  it('120 read messages, 20 of them loaded: Undo restores all 120, in requests of 100 and 20', async () => {
    const world = makeWorld(120, read120)
    firstPageOnly(world)
    const { client } = await mountWorld(world, <InboxList bulkActions />, {}, { pageSize: 20 })
    expect(client.getSnapshot().feeds.all.items).toHaveLength(20)

    await archiveRead(world)

    expect(bulkCalls(world)).toEqual([{ action: 'archive_read' }])
    expect(world.api.rows.filter((r) => r.archived)).toHaveLength(120)
    expect(screen.getByRole('status').textContent).toContain('120 messages archived')

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    await advance(world)
    await advance(world)

    const restore = actionCalls(world).filter((b) => b.action === 'unarchive')
    expect(restore.map((b) => b.ids.length)).toEqual([100, 20])
    expect(restore.flatMap((b) => b.ids)).toEqual(world.api.rows.map((r) => r.id))
    expect(world.api.rows.filter((r) => r.archived)).toHaveLength(0)
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
  })

  it('a new archive replaces the pending Undo: Undo then restores only the new one', async () => {
    const world = makeWorld(5, (n) => ({ read: n <= 3, seen: n <= 3 }))
    await mountWorld(world, <InboxList bulkActions />)
    await archiveRead(world)
    expect(screen.getByRole('status').textContent).toContain('3 messages archived')

    fireEvent.click(screen.getAllByRole('button', { name: 'Message actions' })[0])
    fireEvent.click(screen.getByRole('menuitem', { name: 'Archive' }))
    await advance(world)
    expect(screen.getByRole('status').textContent).toContain('Message archived')
    expect(screen.getAllByText('Undo')).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    await advance(world)
    expect(actionCalls(world).filter((b) => b.action === 'unarchive')).toEqual([{ action: 'unarchive', ids: ['m4'] }])
    expect(world.api.rows.filter((r) => r.archived).map((r) => r.id)).toEqual(['m1', 'm2', 'm3'])
  })

  it('after 5 seconds Undo is gone and nothing is restored', async () => {
    jest.useFakeTimers()
    try {
      const world = makeWorld(30, read120)
      firstPageOnly(world)
      await mountWorld(world, <InboxList bulkActions />, {}, { pageSize: 20 })
      await archiveRead(world)
      act(() => void jest.advanceTimersByTime(UNDO_MS - 1))
      expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeNull()
      act(() => void jest.advanceTimersByTime(2))
      expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
      expect(actionCalls(world).filter((b) => b.action === 'unarchive')).toEqual([])
      expect(world.api.rows.filter((r) => r.archived)).toHaveLength(30)
    } finally {
      jest.useRealTimers()
    }
  })

  it('a bulk archive that finds nothing shows no Undo', async () => {
    const world = makeWorld(3)
    await mountWorld(world, <InboxList bulkActions />)
    await archiveRead(world)
    expect(bulkCalls(world)).toEqual([{ action: 'archive_read' }])
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
  })
})
