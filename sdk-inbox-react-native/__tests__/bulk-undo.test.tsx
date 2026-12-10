// feature: inbox.ui
//
// "Archive read" and its Undo on the React Native screens (INB-22.12, decision D3 of 2026-11-25): Undo restores every message the call archived, as the API
// lists them, and not only the ones the list has loaded. A new archive replaces the pending Undo, and after 5 seconds Undo is gone and nothing is restored.
import { act, fireEvent, screen } from '@testing-library/react-native'
import { InboxScreen, UNDO_MS } from '../src'
import { makeWorld, mountWorld } from './helpers/harness'

const flush = (world: ReturnType<typeof makeWorld>, ms = 300) => act(() => world.clock.advance(ms))
const actions = (world: ReturnType<typeof makeWorld>) => world.server.calls.filter((c) => c.path === '/v1/inbox/messages/actions').map((c) => c.body)
const bulk = (world: ReturnType<typeof makeWorld>) => world.server.calls.filter((c) => c.path === '/v1/inbox/messages/bulk').map((c) => c.body)
const btn = (name: string | RegExp) => screen.getByRole('button', { name })
/** The list loads its first page only, whatever the layout: the API still holds every message. */
const firstPageOnly = (world: ReturnType<typeof makeWorld>): void => {
  const base = world.server.handler
  world.server.handler = (call, index) => (call.path === '/v1/inbox/messages' && call.query.cursor ? { status: 200, body: { items: [], next_cursor: null } } : base(call, index))
}
const archiveRead = async (world: ReturnType<typeof makeWorld>) => {
  fireEvent.press(btn('More actions'))
  fireEvent.press(screen.getByRole('menuitem', { name: 'Archive read' }))
  await flush(world)
}

describe('Undo of "Archive read" restores every message the call archived (INB-22.12)', () => {
  it('120 read messages, 20 of them loaded: Undo restores all 120, in requests of 100 and 20', async () => {
    const world = makeWorld(120, () => ({ read: true, seen: true }))
    firstPageOnly(world)
    const { client } = await mountWorld(world, <InboxScreen />, {}, { pageSize: 20 })
    expect(client.getSnapshot().feeds.all.items).toHaveLength(20)

    await archiveRead(world)

    expect(bulk(world)).toEqual([{ action: 'archive_read' }])
    expect(world.api.rows.filter((r) => r.archived)).toHaveLength(120)
    expect(screen.getByText('120 messages archived')).toBeTruthy()

    fireEvent.press(btn('Undo'))
    await flush(world)
    await flush(world)

    const restore = actions(world).filter((b) => b.action === 'unarchive')
    expect(restore.map((b) => b.ids.length)).toEqual([100, 20])
    expect(restore.flatMap((b) => b.ids)).toEqual(world.api.rows.map((r) => r.id))
    expect(world.api.rows.filter((r) => r.archived)).toHaveLength(0)
    expect(screen.queryByText('120 messages archived')).toBeNull()
  }, 30000)

  it('after 5 seconds Undo is gone and nothing is restored', async () => {
    jest.useFakeTimers()
    try {
      const world = makeWorld(30, () => ({ read: true, seen: true }))
      firstPageOnly(world)
      await mountWorld(world, <InboxScreen />, {}, { pageSize: 20 })
      await archiveRead(world)
      expect(screen.getByText('30 messages archived')).toBeTruthy()
      act(() => void jest.advanceTimersByTime(UNDO_MS - 1))
      expect(screen.queryByText('30 messages archived')).not.toBeNull()
      act(() => void jest.advanceTimersByTime(2))
      expect(screen.queryByText('30 messages archived')).toBeNull()
      expect(actions(world).filter((b) => b.action === 'unarchive')).toEqual([])
      expect(world.api.rows.filter((r) => r.archived)).toHaveLength(30)
    } finally {
      jest.useRealTimers()
    }
  })

  it('a new archive replaces the pending Undo: Undo then restores only the new one', async () => {
    const world = makeWorld(4, (n) => ({ read: n <= 2, seen: n <= 2 }))
    await mountWorld(world, <InboxScreen />)
    await archiveRead(world)
    expect(screen.getByText('2 messages archived')).toBeTruthy()

    fireEvent(screen.getByRole('button', { name: /Title 3/ }), 'accessibilityAction', { nativeEvent: { actionName: 'archive' } })
    await flush(world)
    expect(screen.getByText('Message archived')).toBeTruthy()
    expect(screen.queryByText('2 messages archived')).toBeNull()

    fireEvent.press(btn('Undo'))
    await flush(world)
    expect(actions(world).filter((b) => b.action === 'unarchive')).toEqual([{ action: 'unarchive', ids: ['m3'] }])
    expect(world.api.rows.filter((r) => r.archived).map((r) => r.id)).toEqual(['m1', 'm2'])
  })
})
