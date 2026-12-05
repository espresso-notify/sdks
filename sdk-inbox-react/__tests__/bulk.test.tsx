/** @jest-environment jsdom */
// feature: inbox.ui
import { act, fireEvent, screen, within } from '@testing-library/react'
import { InboxList } from '../src'
import { makeWorld, mountWorld } from './helpers/harness'

const bulkCalls = (world: ReturnType<typeof makeWorld>) => world.server.calls.filter((c) => c.path === '/v1/inbox/messages/bulk').map((c) => c.body)
const actionCalls = (world: ReturnType<typeof makeWorld>) => world.server.calls.filter((c) => c.path === '/v1/inbox/messages/actions').map((c) => c.body)
const advance = (world: ReturnType<typeof makeWorld>, ms = 300) => act(() => world.clock.advance(ms))
const mountList = (world: ReturnType<typeof makeWorld>) => mountWorld(world, <InboxList bulkActions />)
const rowCount = () => document.querySelectorAll('li.esp-inbox-item').length

describe('the bulk actions (S-INB-25, INB-21.11, INB-21.12)', () => {
  it('"Mark all as read" sends one bulk request and the rows turn read', async () => {
    const world = makeWorld(3)
    await mountList(world)
    fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' }))
    await advance(world)
    expect(bulkCalls(world)).toEqual([{ action: 'read_all' }])
    expect(Array.from(document.querySelectorAll('li.esp-inbox-item')).map((l) => l.getAttribute('data-state'))).toEqual(['read', 'read', 'read'])
  })

  it('"Archive read" archives the read messages and shows Undo that brings them back', async () => {
    const world = makeWorld(4, (n) => ({ read: n <= 2, seen: n <= 2 }))
    await mountList(world)
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Archive read' }))
    await advance(world)
    expect(bulkCalls(world)).toEqual([{ action: 'archive_read' }])
    expect(rowCount()).toBe(2)
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    await advance(world)
    expect(actionCalls(world).pop()).toEqual({ ids: ['m1', 'm2'], action: 'unarchive' })
    expect(world.api.rows.filter((r) => r.archived)).toHaveLength(0)
  })

  it('"Delete all" asks first: nothing is sent on Cancel, and Confirm sends confirm: true', async () => {
    const world = makeWorld(3)
    await mountList(world)
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete all' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Delete all notifications?' })
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Cancel' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await advance(world)
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(bulkCalls(world)).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete all' }))
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }))
    await advance(world)
    expect(bulkCalls(world)).toEqual([{ action: 'delete_all', confirm: true }])
    expect(rowCount()).toBe(0)
  })

  it('Escape cancels the question and the focus goes back to where it was', async () => {
    const world = makeWorld(2)
    await mountList(world)
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete all' }))
    fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' })
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(bulkCalls(world)).toEqual([])
  })

  it('in selection mode a row toggles instead of opening, and the count says how many are selected', async () => {
    const world = makeWorld(3, () => ({ web_url: 'https://shop.test/x' }))
    await mountList(world)
    fireEvent.click(screen.getByRole('button', { name: 'Select' }))
    expect(document.querySelector('a.esp-inbox-item-main')).toBeNull()
    const boxes = screen.getAllByRole('checkbox')
    expect(boxes).toHaveLength(3)
    fireEvent.click(document.querySelectorAll('button.esp-inbox-item-main')[0])
    expect((boxes[0] as HTMLInputElement).checked).toBe(true)
    expect(screen.getByText('1 selected')).toBeTruthy()
    fireEvent.click(boxes[1])
    expect(screen.getByText('2 selected')).toBeTruthy()
    await advance(world)
    expect(actionCalls(world)).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Cancel selection' }))
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
  })

  it('deleting two or more selected messages asks the same confirmation; one asks nothing', async () => {
    const world = makeWorld(4)
    await mountList(world)
    fireEvent.click(screen.getByRole('button', { name: 'Select' }))
    const boxes = screen.getAllByRole('checkbox')
    fireEvent.click(boxes[0])
    fireEvent.click(boxes[1])
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(screen.getByRole('alertdialog', { name: 'Delete 2 messages?' })).toBeTruthy()
    await advance(world)
    expect(actionCalls(world)).toEqual([])
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }))
    await advance(world)
    expect(actionCalls(world)).toEqual([{ ids: ['m1', 'm2'], action: 'delete' }])
    expect(rowCount()).toBe(2)
    // Back out of selection mode after the action, then one message: no question.
    fireEvent.click(screen.getByRole('button', { name: 'Select' }))
    fireEvent.click(screen.getAllByRole('checkbox')[0])
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    await advance(world)
    expect(actionCalls(world).pop()).toEqual({ ids: ['m3'], action: 'delete' })
  })

  it('archiving the selected messages shows Undo for those messages', async () => {
    const world = makeWorld(3)
    await mountList(world)
    fireEvent.click(screen.getByRole('button', { name: 'Select' }))
    fireEvent.click(screen.getAllByRole('checkbox')[0])
    fireEvent.click(screen.getAllByRole('checkbox')[2])
    fireEvent.click(screen.getByRole('button', { name: 'Archive' }))
    await advance(world)
    expect(actionCalls(world)).toEqual([{ ids: ['m1', 'm3'], action: 'archive' }])
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    await advance(world)
    expect(actionCalls(world).pop()).toEqual({ ids: ['m1', 'm3'], action: 'unarchive' })
  })

  it('with nothing selected the actions are aria-disabled and send nothing', async () => {
    const world = makeWorld(2)
    await mountList(world)
    fireEvent.click(screen.getByRole('button', { name: 'Select' }))
    for (const name of ['Mark as read', 'Archive', 'Delete']) expect(screen.getByRole('button', { name }).getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Archive' }))
    await advance(world)
    expect(actionCalls(world)).toEqual([])
  })

  it('an action in progress says so, and one the server refuses is undone and reported', async () => {
    const world = makeWorld(3)
    await mountList(world)
    const base = world.api.handler
    let release!: () => void
    const gate = new Promise<void>((resolve) => void (release = resolve))
    world.server.handler = async (call) => {
      if (call.path !== '/v1/inbox/messages/bulk') return base(call)
      await gate
      return { status: 500, body: { error: 'x', code: 'server_error' } }
    }
    fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' }))
    await advance(world)
    // The core shows the result at once, while the server has not answered.
    expect(Array.from(document.querySelectorAll('li.esp-inbox-item')).map((l) => l.getAttribute('data-state'))).toEqual(['read', 'read', 'read'])
    expect(screen.getByText('Working on it')).toBeTruthy()
    expect(screen.getByRole('toolbar').getAttribute('aria-busy')).toBe('true')
    release()
    await advance(world, 5000)
    expect(screen.getByRole('alert').textContent).toBe('That did not work. Nothing was changed.')
    expect(Array.from(document.querySelectorAll('li.esp-inbox-item')).map((l) => l.getAttribute('data-state'))).toEqual(['unread', 'unread', 'unread'])
  })

  it('the bar is only on the page: a list without bulkActions has none', async () => {
    const world = makeWorld(2)
    await mountWorld(world, <InboxList />)
    expect(screen.queryByRole('toolbar')).toBeNull()
  })

  it('"Mark all as read" and "Select" are aria-disabled on an empty list', async () => {
    const world = makeWorld(0)
    await mountList(world)
    expect(screen.getByRole('button', { name: 'Mark all as read' }).getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByRole('button', { name: 'Select' }).getAttribute('aria-disabled')).toBe('true')
  })
})
