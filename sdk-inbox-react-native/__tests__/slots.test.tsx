// feature: inbox.ui
// The render slots: each part can be replaced and receives a typed context, a part left out uses the default, and an inbox that is off renders nothing (INB-20.5, INB-23.3).
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { Pressable, Text } from 'react-native'
import { InboxBell, InboxList, InboxProvider, InboxScreen, InboxSheet, InboxTabs, SLOT_NAMES } from '../src'
import type { InboxFeedState } from '../src'
import type { EmptySlotContext, ErrorSlotContext, FooterSlotContext, HeaderSlotContext, ItemSlotContext, LoadingSlotContext, TabsSlotContext } from '../src'
import { makeManualClient, makeWorld, mountWorld, settle } from './helpers/harness'

const flush = (world: ReturnType<typeof makeWorld>, ms = 300) => act(() => world.clock.advance(ms))
const actions = (world: ReturnType<typeof makeWorld>) => world.server.calls.filter((c) => c.path === '/v1/inbox/messages/actions').map((c) => c.body)
const feed = (patch: Record<string, unknown>): InboxFeedState => ({ items: [], hasMore: false, status: 'ready', stale: false, ...patch })

describe('the slots are the eight of the web screens', () => {
  it('has the same names', () => {
    expect([...SLOT_NAMES]).toEqual(['renderBell', 'renderHeader', 'renderItem', 'renderEmpty', 'renderLoading', 'renderError', 'renderFooter', 'renderTabs'])
  })
})

describe('renderBell', () => {
  it('replaces the bell and gets the count, the name, the state and a press that works', async () => {
    const world = makeWorld(3)
    const onPress = jest.fn()
    let seen: unknown
    await mountWorld(
      world,
      <InboxBell
        onPress={onPress}
        expanded
        renderBell={(c) => {
          seen = c
          return (
            <Pressable accessibilityRole="button" accessibilityLabel={c.label} onPress={c.onPress}>
              <Text>{`custom ${c.count}`}</Text>
            </Pressable>
          )
        }}
      />,
    )
    expect(seen).toEqual(expect.objectContaining({ count: 3, known: true, showBadge: true, label: 'Notifications, 3 unseen', expanded: true, inert: false }))
    fireEvent.press(screen.getByText('custom 3'))
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it('an inert bell does not call onPress through the slot', async () => {
    const manual = makeManualClient()
    const onPress = jest.fn()
    render(
      <InboxProvider client={manual.client} identified={false}>
        <InboxBell whenUnidentified="inert" onPress={onPress} renderBell={(c) => <Pressable accessibilityRole="button" onPress={c.onPress}><Text>x</Text></Pressable>} />
      </InboxProvider>,
    )
    await act(settle)
    fireEvent.press(screen.getByText('x'))
    expect(onPress).not.toHaveBeenCalled()
  })
})

describe('renderHeader, renderTabs', () => {
  it('the screen header slot replaces the title and gets the title, the counts and a mark-all that works', async () => {
    const world = makeWorld(2)
    let ctx!: HeaderSlotContext
    await mountWorld(
      world,
      <InboxScreen
        title="Alerts"
        renderHeader={(c) => {
          ctx = c
          return <Pressable accessibilityRole="button" onPress={c.markAllRead}><Text>{`head ${c.title}`}</Text></Pressable>
        }}
      />,
    )
    expect(ctx).toEqual(expect.objectContaining({ title: 'Alerts', unseen: 2, unread: 2, canMarkAllRead: true }))
    expect(ctx.close).toBeUndefined()
    expect(screen.queryByRole('header')).toBeNull()
    fireEvent.press(screen.getByText('head Alerts'))
    await flush(world)
    expect(world.server.calls.some((c) => c.path === '/v1/inbox/messages/bulk' && c.body.action === 'read_all')).toBe(true)
  })

  it('the sheet header slot gets a close that closes', async () => {
    const world = makeWorld(1)
    const onClose = jest.fn()
    await mountWorld(world, <InboxSheet open onClose={onClose} renderHeader={(c) => <Pressable accessibilityRole="button" onPress={c.close}><Text>custom close</Text></Pressable>} />)
    expect(screen.queryByRole('header')).toBeNull()
    fireEvent.press(screen.getByText('custom close'))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('the tabs slot replaces the bar and gets the tabs, the selected id, select and the counts', async () => {
    const world = makeWorld(4, (n) => ({ category: n <= 2 ? 'orders' : 'news' }))
    world.api.tabs = ([
      { id: 't1', names: { en: 'All' }, filter: { state: 'active' } },
      { id: 't2', names: { en: 'Orders' }, filter: { state: 'active', category: ['orders'] } },
    ] as unknown) as typeof world.api.tabs
    let ctx!: TabsSlotContext
    await mountWorld(
      world,
      <InboxScreen
        renderTabs={(c) => {
          ctx = c
          return c.tabs.map((t) => (
            <Pressable key={t.id} accessibilityRole="button" onPress={() => c.select(t.id)}>
              <Text>{`tab ${t.label}`}</Text>
            </Pressable>
          ))
        }}
      />,
    )
    await flush(world)
    expect(ctx.tabs.map((t) => t.id)).toEqual(['t1', 't2'])
    expect(ctx.selected).toBe('t1')
    expect(ctx.counts.t2.total).toBe(2)
    expect(screen.queryByLabelText('Notification tabs')).toBeNull()
    fireEvent.press(screen.getByText('tab Orders'))
    await flush(world)
    expect(ctx.selected).toBe('t2')
  })

  it('InboxTabs on its own takes the slot as a prop', async () => {
    const world = makeWorld(1)
    let seen = false
    const tabs = [
      { id: 'a', label: 'A', filter: {} },
      { id: 'b', label: 'B', filter: {} },
    ]
    await mountWorld(world, <InboxTabs tabs={tabs} value="a" onChange={() => undefined} renderTabs={() => ((seen = true), <Text>mine</Text>)} />)
    expect(seen).toBe(true)
    expect(screen.getByText('mine')).toBeTruthy()
  })
})

describe('renderItem', () => {
  it('replaces the row, gets the message and the actions, and renderDefault gives the built-in row back', async () => {
    const world = makeWorld(2)
    const seen: ItemSlotContext[] = []
    await mountWorld(
      world,
      <InboxList
        renderItem={(c) => {
          seen.push(c)
          return (
            <>
              <Text>{`mine ${c.message.id}`}</Text>
              {c.message.id === 'm2' ? c.renderDefault() : null}
            </>
          )
        }}
      />,
    )
    expect(screen.getByText('mine m1')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Title 1/ })).toBeNull()
    expect(screen.getByRole('button', { name: /Title 2/ })).toBeTruthy()
    const first = seen.find((c) => c.message.id === 'm1')!
    expect(first).toEqual(expect.objectContaining({ selecting: false, selected: false }))
    act(() => first.actions.markRead())
    await flush(world)
    act(() => first.actions.archive())
    await flush(world)
    expect(actions(world)).toEqual([{ action: 'read', ids: ['m1'] }, { action: 'archive', ids: ['m1'] }])
    expect(screen.getByText('Message archived')).toBeTruthy()
  })

  it('open() sends click and then calls onAction', async () => {
    const world = makeWorld(1)
    const onAction = jest.fn()
    let ctx!: ItemSlotContext
    await mountWorld(world, <InboxList onAction={onAction} renderItem={(c) => ((ctx = c), <Text>row</Text>)} />)
    act(() => ctx.open())
    await flush(world)
    expect(onAction).toHaveBeenCalledTimes(1)
    expect(world.server.calls.some((c) => c.body && c.body.action === 'click')).toBe(true)
  })
})

describe('renderEmpty, renderLoading, renderError, renderFooter', () => {
  const show = async (state: Record<string, unknown>, props: Record<string, unknown>) => {
    const manual = makeManualClient()
    manual.set(state)
    render(<InboxProvider client={manual.client} language="en"><InboxList {...props} /></InboxProvider>)
    await act(settle)
    return manual
  }

  it('renderEmpty replaces the empty state and gets the tab', async () => {
    let ctx!: EmptySlotContext
    await show({ feeds: { all: feed({}) } }, { tab: { id: 't', label: 'Orders', filter: {} }, renderEmpty: (c: EmptySlotContext) => ((ctx = c), <Text>nothing here</Text>) })
    expect(ctx.tab!.id).toBe('t')
    expect(screen.getByText('nothing here')).toBeTruthy()
    expect(screen.queryByText('You are all caught up')).toBeNull()
  })

  it('renderLoading replaces the placeholder and gets the number of rows', async () => {
    let ctx!: LoadingSlotContext
    await show({ feeds: { all: feed({ status: 'loading' }) } }, { renderLoading: (c: LoadingSlotContext) => ((ctx = c), <Text>wait</Text>) })
    expect(ctx.rows).toBe(3)
    expect(screen.getByText('wait')).toBeTruthy()
    expect(screen.queryByTestId('esp-inbox-skeleton')).toBeNull()
  })

  it('renderError replaces the error state and the notice, and gets the code, offline, blocked and retry', async () => {
    const seen: ErrorSlotContext[] = []
    const manual = await show({ status: 'error', error: 'network_error', feeds: { all: feed({ status: 'error' }) } }, { renderError: (c: ErrorSlotContext) => (seen.push(c), <Text>oops</Text>) })
    expect(seen[0]).toEqual(expect.objectContaining({ code: 'network_error', offline: true, blocked: false, hasItems: false }))
    seen[0].retry()
    expect(manual.refresh).toHaveBeenCalled()
    expect(screen.getByText('oops')).toBeTruthy()
    expect(screen.queryByText('We could not load your notifications')).toBeNull()
  })

  it('renderError also replaces the notice over a list that is out of date', async () => {
    const item = { id: 'a', title: 'Old', body: '', severity: 'none', category: '', read: false, seen: false, archived: false, createdAt: '2026-11-04T12:00:00Z', imageUrl: '', webUrl: '' }
    const seen: ErrorSlotContext[] = []
    await show({ feeds: { all: feed({ items: [item], stale: true }) } }, { renderError: (c: ErrorSlotContext) => (seen.push(c), <Text>stale notice</Text>) })
    expect(seen[0].hasItems).toBe(true)
    expect(screen.getByText('stale notice')).toBeTruthy()
    expect(screen.queryByText('These notifications may be out of date.')).toBeNull()
  })

  it('renderFooter replaces the end of the list and gets hasMore, loading, count and loadMore', async () => {
    const item = { id: 'a', title: 'A', body: '', severity: 'none', category: '', read: false, seen: false, archived: false, createdAt: '2026-11-04T12:00:00Z', imageUrl: '', webUrl: '' }
    let ctx!: FooterSlotContext
    const manual = await show({ feeds: { all: feed({ items: [item], hasMore: true }) } }, { renderFooter: (c: FooterSlotContext) => ((ctx = c), <Text>footer</Text>) })
    expect(ctx).toEqual(expect.objectContaining({ hasMore: true, loading: false, count: 1 }))
    act(() => ctx.loadMore())
    expect(manual.loadMore).toHaveBeenCalledWith('all')
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull()
  })

  it('a slot left out keeps the default part', async () => {
    await show({ feeds: { all: feed({}) } }, {})
    expect(screen.getByText('You are all caught up')).toBeTruthy()
  })

  it('the slots of the screen reach the list below it', async () => {
    const manual = makeManualClient()
    manual.set({ feeds: { all: feed({}) } })
    render(<InboxProvider client={manual.client} language="en"><InboxScreen renderEmpty={() => <Text>screen empty</Text>} /></InboxProvider>)
    await act(settle)
    expect(screen.getByText('screen empty')).toBeTruthy()
  })
})

describe('an inbox that is off renders nothing and never calls a slot (INB-20.5)', () => {
  it('403 inbox_disabled: no bell, sheet, screen, list or tabs, and no throw', async () => {
    const world = makeWorld(3)
    world.api.disabled = 'inbox_disabled'
    const slot = jest.fn(() => <Text>never</Text>)
    const all = { renderBell: slot, renderHeader: slot, renderItem: slot, renderEmpty: slot, renderLoading: slot, renderError: slot, renderFooter: slot, renderTabs: slot }
    const { client } = await mountWorld(
      world,
      <>
        <InboxBell {...all} />
        <InboxSheet open onClose={() => undefined} {...all} />
        <InboxScreen {...all} />
        <InboxList {...all} />
        <InboxTabs tabs={[{ id: 'a', label: 'A', filter: {} }, { id: 'b', label: 'B', filter: {} }]} value="a" onChange={() => undefined} {...all} />
      </>,
    )
    // Before the answer arrives the parts are drawn; once the project says the inbox is off, none is drawn and no slot is asked again.
    expect(screen.queryByText('never')).toBeNull()
    slot.mockClear()
    await act(async () => {
      await client.hint('reopen')
      await settle(60)
    })
    expect(slot).not.toHaveBeenCalled()
    expect(screen.queryByTestId('esp-inbox-screen')).toBeNull()
    expect(screen.queryByTestId('esp-inbox-sheet')).toBeNull()
  })
})
