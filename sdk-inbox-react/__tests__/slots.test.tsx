/** @jest-environment jsdom */
// feature: inbox.ui
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react'
import { InboxBell, InboxList, InboxPage, InboxPopover, SLOT_NAMES } from '../src'
import type { BellSlotContext, ErrorSlotContext, FooterSlotContext, HeaderSlotContext, ItemSlotContext, TabsSlotContext } from '../src'
import { TWO_TABS, makeWorld, mountWorld, setSheet, stubLayout } from './helpers/harness'

const advance = (world: ReturnType<typeof makeWorld>, ms = 300) => act(() => world.clock.advance(ms))

describe('the slots (INB-23.3)', () => {
  it('are the eight of the spec', () => {
    expect([...SLOT_NAMES]).toEqual(['renderBell', 'renderHeader', 'renderItem', 'renderEmpty', 'renderLoading', 'renderError', 'renderFooter', 'renderTabs'])
  })

  it('renderItem replaces the row, gets the message and its actions, and the others stay default', async () => {
    const world = makeWorld(2, () => ({ web_url: 'https://shop.test/x' }))
    let seen: ItemSlotContext | null = null
    const navigate = jest.fn()
    await mountWorld(
      world,
      <InboxPage
        renderItem={(ctx) => {
          if (ctx.message.id === 'm1') seen = ctx
          return (
            <div>
              <span data-testid={`custom-${ctx.message.id}`}>{ctx.message.title}</span>
              <button onClick={ctx.actions.markRead}>read {ctx.message.id}</button>
              <button onClick={ctx.open}>open {ctx.message.id}</button>
              {ctx.message.id === 'm2' ? ctx.renderDefault() : null}
            </div>
          )
        }}
      />,
      { navigate },
    )
    expect(screen.getByTestId('custom-m1').textContent).toBe('Title 1')
    expect(screen.getByTestId('custom-m2')).toBeTruthy()
    // The first row has no built-in part; the second wraps the default one.
    expect(document.querySelectorAll('.esp-inbox-item')).toHaveLength(1)
    expect(document.querySelectorAll('li.esp-inbox-item-slot')).toHaveLength(2)
    expect(seen!.selecting).toBe(false)
    fireEvent.click(screen.getByText('read m1'))
    await advance(world)
    expect(world.api.rows.find((r) => r.id === 'm1')!.read).toBe(true)
    fireEvent.click(screen.getByText('open m2'))
    await advance(world, 1000)
    expect(world.server.calls.filter((c) => c.body && c.body.action === 'click').map((c) => c.body.ids)).toEqual([['m2']])
    expect(navigate).toHaveBeenCalledWith('https://shop.test/x')
    // The page keeps its own bar, tabs and states.
    expect(screen.getByRole('toolbar')).toBeTruthy()
  })

  it('renderEmpty, renderLoading, renderError and renderFooter each replace their part only', async () => {
    const empty = makeWorld(0)
    await mountWorld(empty, <InboxPage renderEmpty={() => <p>nothing here</p>} renderLoading={() => <p>wait</p>} />)
    expect(screen.getByText('nothing here')).toBeTruthy()
    expect(screen.queryByText('You are all caught up')).toBeNull()
    cleanup()

    const broken = makeWorld(2)
    const base = broken.api.handler
    broken.server.handler = (call) => (call.path === '/v1/inbox/messages' ? { status: 500, body: { error: 'x', code: 'server_error' } } : base(call))
    let errorCtx: ErrorSlotContext | null = null
    await mountWorld(
      broken,
      <InboxPage
        renderError={(ctx) => {
          errorCtx = ctx
          return <button onClick={ctx.retry}>custom retry</button>
        }}
      />,
    )
    expect(errorCtx).toMatchObject({ code: 'server_error', offline: false, blocked: false, hasItems: false })
    expect(screen.getByText('custom retry')).toBeTruthy()
    expect(screen.queryByText('We could not load your notifications')).toBeNull()
    cleanup()

    const restore = stubLayout({ scrollY: 0, viewport: 800, rowHeight: 250 })
    const full = makeWorld(25)
    let footer: FooterSlotContext | null = null
    await mountWorld(
      full,
      <InboxPage
        renderFooter={(ctx) => {
          footer = ctx
          return <button onClick={ctx.loadMore}>more please ({ctx.count})</button>
        }}
      />,
    )
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull()
    expect(footer).toMatchObject({ hasMore: true, count: 20 })
    restore()
  })

  it('renderLoading shows while the first page is on its way', async () => {
    const world = makeWorld(1)
    const hold = new Promise<void>(() => undefined)
    const base = world.api.handler
    world.server.handler = async (call) => (call.path === '/v1/inbox/messages' ? hold.then(() => base(call)) : base(call))
    await mountWorld(world, <InboxList renderLoading={({ rows }) => <p>loading {rows}</p>} />)
    expect(screen.getByText('loading 3')).toBeTruthy()
  })

  it('renderTabs gets the tabs, the selected one and the counts, and selecting works', async () => {
    const world = makeWorld(4, (n) => ({ category: n % 2 === 0 ? 'orders' : 'news' }))
    world.api.tabs = TWO_TABS as never
    let ctx: TabsSlotContext | null = null
    await mountWorld(
      world,
      <InboxPage
        renderTabs={(c) => {
          ctx = c
          return (
            <nav>
              {c.tabs.map((t) => (
                <button key={t.id} onClick={() => c.select(t.id)}>
                  {t.label}:{c.counts[t.id] ? c.counts[t.id].total : '-'}
                </button>
              ))}
            </nav>
          )
        }}
      />,
    )
    expect(screen.queryByRole('tablist')).toBeNull()
    expect(screen.getByText('All:4')).toBeTruthy()
    expect(screen.getByText('Orders:2')).toBeTruthy()
    expect(ctx!.selected).toBe('t1')
    fireEvent.click(screen.getByText('Orders:2'))
    await advance(world, 0)
    expect(ctx!.selected).toBe('t2')
  })

  it('renderHeader replaces the title and gets what it needs to mark all as read', async () => {
    const world = makeWorld(3)
    let ctx: HeaderSlotContext | null = null
    await mountWorld(
      world,
      <InboxPage
        renderHeader={(c) => {
          ctx = c
          return <button onClick={c.markAllRead}>mark {c.unseen}</button>
        }}
      />,
    )
    expect(ctx).toMatchObject({ title: 'Notifications', unseen: 3, canMarkAllRead: true })
    expect(screen.queryByRole('heading')).toBeNull()
    expect(screen.getByRole('region', { name: 'Notifications' })).toBeTruthy()
    fireEvent.click(screen.getByText('mark 3'))
    await advance(world)
    expect(world.server.calls.filter((c) => c.path === '/v1/inbox/messages/bulk').map((c) => c.body.action)).toEqual(['read_all'])
  })

  it('renderBell replaces the bell and gets the button ref, the label and what to show', async () => {
    const world = makeWorld(3)
    let ctx: BellSlotContext | null = null
    await mountWorld(
      world,
      <InboxBell
        renderBell={(c) => {
          ctx = c
          return (
            <button ref={c.buttonRef} className="mine" aria-label={c.label}>
              {c.known ? c.count : '…'}
            </button>
          )
        }}
      />,
    )
    expect(ctx).toMatchObject({ count: 3, known: true, showBadge: true, label: 'Notifications, 3 unseen', inert: false })
    expect(document.querySelector('.esp-inbox-bell')).toBeNull()
    expect(screen.getByRole('button', { name: 'Notifications, 3 unseen' }).textContent).toBe('3')
  })

  it('renderBell in the popover keeps the panel working: it opens and Escape gives the focus back to the custom bell', async () => {
    setSheet(false)
    const world = makeWorld(2)
    await mountWorld(
      world,
      <InboxPopover
        renderBell={(c) => (
          <button ref={c.buttonRef} className="mine" aria-label={c.label} aria-expanded={c.expanded} onClick={c.onPress}>
            bell
          </button>
        )}
      />,
    )
    const mine = screen.getByRole('button', { name: /^Notifications/ })
    fireEvent.click(mine)
    expect(screen.getByRole('dialog')).toBeTruthy()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(mine)
  })

  it('renderHeader in the popover keeps the dialog named, and gets a close function', async () => {
    setSheet(false)
    const world = makeWorld(2)
    await mountWorld(world, <InboxPopover renderHeader={(c) => <button onClick={c.close}>shut</button>} />)
    fireEvent.click(screen.getByRole('button', { name: /^Notifications/ }))
    expect(screen.getByRole('dialog', { name: 'Notifications' })).toBeTruthy()
    fireEvent.click(within(screen.getByRole('dialog')).getByText('shut'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('a slot passed to the page reaches the list inside, and a part left out is the built-in one', async () => {
    const world = makeWorld(0)
    await mountWorld(world, <InboxPage renderEmpty={() => <p>mine</p>} />)
    expect(screen.getByText('mine')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Notifications' })).toBeTruthy()
  })
})
