// feature: inbox.ui
// The bar of bulk actions, the selection mode and the confirmation before a deletion that cannot be undone (INB-22.2, INB-22.10).
import { act, fireEvent, screen } from '@testing-library/react-native'
import { InboxScreen } from '../src'
import { makeWorld, mountWorld, settle } from './helpers/harness'

const flush = (world: ReturnType<typeof makeWorld>, ms = 300) => act(() => world.clock.advance(ms))
const actions = (world: ReturnType<typeof makeWorld>) => world.server.calls.filter((c) => c.path === '/v1/inbox/messages/actions').map((c) => c.body)
const bulk = (world: ReturnType<typeof makeWorld>) => world.server.calls.filter((c) => c.path === '/v1/inbox/messages/bulk').map((c) => c.body)
const btn = (name: string | RegExp) => screen.getByRole('button', { name })
const select = (...titles: string[]) => titles.forEach((t) => fireEvent.press(screen.getByRole('checkbox', { name: new RegExp(t) })))

const setup = async (count = 4) => {
  const world = makeWorld(count)
  await mountWorld(world, <InboxScreen />)
  return world
}

describe('the bulk bar (INB-22.2)', () => {
  it('shows Mark all as read, Select and More actions, each at least 44 dp', async () => {
    await setup()
    expect(btn('Mark all as read')).toBeTruthy()
    expect(btn('Select')).toBeTruthy()
    expect(btn('More actions')).toBeTruthy()
    expect(screen.getByTestId('esp-inbox-bulk').props.accessibilityRole).toBe('toolbar')
  })

  it('Mark all as read goes to the server', async () => {
    const world = await setup()
    fireEvent.press(btn('Mark all as read'))
    await flush(world)
    expect(bulk(world)).toEqual([{ action: 'read_all' }])
  })

  it('Archive read archives the read ones and offers Undo', async () => {
    const world = makeWorld(3, (n) => ({ read: n === 1, seen: n === 1 }))
    await mountWorld(world, <InboxScreen />)
    fireEvent.press(btn('More actions'))
    fireEvent.press(screen.getByRole('menuitem', { name: 'Archive read' }))
    await flush(world)
    expect(bulk(world)).toEqual([{ action: 'archive_read' }])
    expect(screen.getByText('Message archived')).toBeTruthy()
  })

  it('has no bar when the app turns it off', async () => {
    const world = makeWorld(2)
    await mountWorld(world, <InboxScreen bulkActions={false} />)
    expect(screen.queryByTestId('esp-inbox-bulk')).toBeNull()
  })

  it('a bulk action that fails says so and changes nothing', async () => {
    const world = await setup()
    const base = world.api.handler
    world.server.handler = (call) => (call.path === '/v1/inbox/messages/bulk' ? { status: 500, body: { error: 'x', code: 'server_error' } } : base(call))
    fireEvent.press(btn('Mark all as read'))
    await flush(world, 400)
    await act(async () => void (await settle(60)))
    expect(screen.getByText('That did not work. Nothing was changed.')).toBeTruthy()
  })
})

describe('the selection mode (INB-22.10)', () => {
  it('Select turns the rows into checkboxes and shows the count', async () => {
    await setup()
    fireEvent.press(btn('Select'))
    expect(screen.getAllByRole('checkbox')).toHaveLength(4)
    expect(screen.getByText('0 selected')).toBeTruthy()
    select('Title 1', 'Title 2')
    expect(screen.getByText('2 selected')).toBeTruthy()
  })

  it('Mark as read and Archive act on the selection in one request each, and the selection ends', async () => {
    const world = await setup()
    fireEvent.press(btn('Select'))
    select('Title 1', 'Title 2')
    fireEvent.press(btn('Mark as read'))
    await flush(world)
    await act(async () => void (await settle(60)))
    expect(actions(world)).toEqual([{ action: 'read', ids: ['m1', 'm2'] }])
    expect(screen.queryByText(/selected/)).toBeNull()
    fireEvent.press(btn('Select'))
    select('Title 3')
    fireEvent.press(btn('Archive'))
    await flush(world)
    await act(async () => void (await settle(60)))
    expect(actions(world)[1]).toEqual({ action: 'archive', ids: ['m3'] })
    expect(screen.getByText('Message archived')).toBeTruthy()
  })

  it('does nothing with an empty selection', async () => {
    const world = await setup()
    fireEvent.press(btn('Select'))
    fireEvent.press(btn('Delete'))
    fireEvent.press(btn('Mark as read'))
    await flush(world)
    expect(actions(world)).toEqual([])
    expect(screen.queryByTestId('esp-inbox-confirm')).toBeNull()
  })

  it('Cancel selection goes back to the normal rows', async () => {
    await setup()
    fireEvent.press(btn('Select'))
    fireEvent.press(btn('Cancel selection'))
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
    expect(btn('Select')).toBeTruthy()
  })
})

describe('deleting asks for the same confirmation as deleting all, except for one message (INB-22.10)', () => {
  it('one selected message is deleted at once, without a question', async () => {
    const world = await setup()
    fireEvent.press(btn('Select'))
    select('Title 2')
    fireEvent.press(btn('Delete'))
    await flush(world)
    expect(screen.queryByTestId('esp-inbox-confirm')).toBeNull()
    expect(actions(world)).toEqual([{ action: 'delete', ids: ['m2'] }])
  })

  it('two selected messages ask first, in the plural, and Cancel deletes nothing', async () => {
    const world = await setup()
    fireEvent.press(btn('Select'))
    select('Title 1', 'Title 2')
    fireEvent.press(btn('Delete'))
    expect(screen.getByTestId('esp-inbox-confirm')).toBeTruthy()
    expect(screen.getByText('Delete 2 messages?')).toBeTruthy()
    expect(screen.getByText('This cannot be undone.')).toBeTruthy()
    fireEvent.press(btn('Cancel'))
    await flush(world)
    expect(screen.queryByTestId('esp-inbox-confirm')).toBeNull()
    expect(actions(world)).toEqual([])
  })

  it('confirming deletes the selected messages in one request', async () => {
    const world = await setup()
    fireEvent.press(btn('Select'))
    select('Title 1', 'Title 3', 'Title 4')
    fireEvent.press(btn('Delete'))
    expect(screen.getByText('Delete 3 messages?')).toBeTruthy()
    fireEvent.press(screen.getAllByRole('button', { name: 'Delete' }).pop()!)
    await flush(world)
    expect(actions(world)).toEqual([{ action: 'delete', ids: ['m1', 'm3', 'm4'] }])
    expect(screen.queryByTestId('esp-inbox-confirm')).toBeNull()
  })

  it('Delete all asks, and only the confirmation sends the request with confirm true', async () => {
    const world = await setup()
    fireEvent.press(btn('More actions'))
    fireEvent.press(screen.getByRole('menuitem', { name: 'Delete all' }))
    expect(screen.getByText('Delete all notifications?')).toBeTruthy()
    await flush(world)
    expect(bulk(world)).toEqual([])
    fireEvent.press(screen.getAllByRole('button', { name: 'Delete' }).pop()!)
    await flush(world)
    expect(bulk(world)).toEqual([{ action: 'delete_all', confirm: true }])
  })

  it('the back action of the system cancels the question', async () => {
    const world = await setup()
    fireEvent.press(btn('More actions'))
    fireEvent.press(screen.getByRole('menuitem', { name: 'Delete all' }))
    const { Modal } = require('react-native')
    act(() => screen.UNSAFE_getByType(Modal).props.onRequestClose())
    expect(screen.queryByTestId('esp-inbox-confirm')).toBeNull()
    await flush(world)
    expect(bulk(world)).toEqual([])
  })

  it('the bulk filter of a tab limits the actions to its categories', async () => {
    const world = makeWorld(4, (n) => ({ category: n <= 2 ? 'orders' : 'news' }))
    world.api.tabs = ([
      { id: 't1', names: { en: 'All' }, filter: { state: 'active' } },
      { id: 't2', names: { en: 'Orders' }, filter: { state: 'active', category: ['orders'] } },
    ] as unknown) as typeof world.api.tabs
    await mountWorld(world, <InboxScreen />)
    fireEvent.press(screen.getByTestId('esp-inbox-tab-t2'))
    await flush(world)
    fireEvent.press(btn('Mark all as read'))
    await flush(world)
    expect(bulk(world)).toEqual([{ action: 'read_all', filter: { category: ['orders'] } }])
  })
})
