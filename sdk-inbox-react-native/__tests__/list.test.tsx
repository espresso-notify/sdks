// feature: inbox.ui
// The list: virtualized, pull to refresh, the next page at the end, and every state it can be in (INB-22.2).
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { FlatList } from 'react-native'
import { InboxList, InboxProvider } from '../src'
import type { InboxFeedState } from '../src'
import { makeManualClient, makeWorld, mountWorld, settle } from './helpers/harness'

const flush = (world: ReturnType<typeof makeWorld>, ms = 300) => act(() => world.clock.advance(ms))
const list = () => screen.UNSAFE_getByType(FlatList)
const rowCount = () => screen.queryAllByTestId(/^esp-inbox-item-/).length
const gets = (world: ReturnType<typeof makeWorld>) => world.server.calls.filter((c) => c.method === 'GET' && c.path === '/v1/inbox/messages')

const msg = (id: string, title = id) => ({ id, title, body: '', severity: 'none', category: '', read: false, seen: false, archived: false, createdAt: '2026-11-04T12:00:00Z', imageUrl: '', webUrl: '' }) as never
const feed = (patch: Partial<InboxFeedState>): InboxFeedState => ({ items: [], hasMore: false, status: 'ready', stale: false, ...patch })
const withManual = async (state: Parameters<ReturnType<typeof makeManualClient>['set']>[0], extra: Record<string, unknown> = {}, props: Record<string, unknown> = {}) => {
  const manual = makeManualClient()
  manual.set(state)
  render(<InboxProvider client={manual.client} language="en" {...extra}><InboxList {...props} /></InboxProvider>)
  await act(settle)
  return manual
}

describe('the list is virtualized (INB-22.2)', () => {
  it('draws a window of a long feed, not all of it', async () => {
    const world = makeWorld(300)
    await mountWorld(world, <InboxList />, {}, { pageSize: 200 })
    expect(list().props.data).toHaveLength(200)
    expect(rowCount()).toBeGreaterThan(0)
    expect(rowCount()).toBeLessThanOrEqual(30)
    expect(list().props.windowSize).toBeLessThanOrEqual(10)
    expect(list().props.initialNumToRender).toBeLessThanOrEqual(15)
  })

  it('keys the rows by message id and names the list', async () => {
    const world = makeWorld(3)
    await mountWorld(world, <InboxList />)
    expect(list().props.keyExtractor({ id: 'm7' })).toBe('m7')
    expect(list().props.accessibilityLabel).toBe('Notifications list')
  })
})

describe('refreshing and paging (INB-22.2)', () => {
  it('pulling to refresh fetches the first page again and stops spinning', async () => {
    const world = makeWorld(3)
    await mountWorld(world, <InboxList />)
    const before = gets(world).length
    await act(async () => {
      list().props.refreshControl.props.onRefresh()
      await settle(60)
    })
    await flush(world)
    expect(gets(world).length).toBe(before + 1)
    expect(gets(world)[before].query.cursor).toBeUndefined()
    expect(list().props.refreshControl.props.refreshing).toBe(false)
  })

  it('shows the spinner while the refresh runs', async () => {
    const manual = await withManual({ feeds: { all: feed({ items: [msg('a', 'A')] }) } })
    let finish: () => void = () => undefined
    manual.refresh.mockImplementation(() => new Promise<void>((r) => void (finish = r)))
    act(() => void list().props.refreshControl.props.onRefresh())
    expect(list().props.refreshControl.props.refreshing).toBe(true)
    await act(async () => {
      finish()
      await settle()
    })
    expect(list().props.refreshControl.props.refreshing).toBe(false)
  })

  it('reaching the end asks for the next page, once the first is ready', async () => {
    const world = makeWorld(45)
    await mountWorld(world, <InboxList />)
    const before = gets(world).length
    await act(async () => {
      list().props.onEndReached()
      await settle(60)
    })
    await flush(world)
    const next = gets(world)[before]
    expect(next.query.cursor).toBeTruthy()
    expect(list().props.data.length).toBe(40)
  })

  it('asks for nothing at the end when there is no more, or while one page is already coming', async () => {
    const manual = await withManual({ feeds: { all: feed({ items: [msg('a')], hasMore: false }) } })
    act(() => void list().props.onEndReached())
    expect(manual.loadMore).not.toHaveBeenCalled()
    act(() => manual.set({ feeds: { all: feed({ items: [msg('a')], hasMore: true, status: 'loadingMore' }) } }))
    act(() => void list().props.onEndReached())
    expect(manual.loadMore).not.toHaveBeenCalled()
  })

  it('has a Load more button as the way for a screen reader, and says when there is no more', async () => {
    const manual = await withManual({ feeds: { all: feed({ items: [msg('a', 'A')], hasMore: true }) } })
    fireEvent.press(screen.getByRole('button', { name: 'Load more' }))
    expect(manual.loadMore).toHaveBeenCalledWith('all')
    act(() => manual.set({ feeds: { all: feed({ items: [msg('a', 'A')], hasMore: false }) } }))
    expect(screen.getByText('No more notifications')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull()
  })
})

describe('the states render (INB-22.2)', () => {
  it('loading: placeholder rows named for a screen reader, no empty message', async () => {
    await withManual({ feeds: { all: feed({ status: 'loading' }) } })
    expect(screen.getByTestId('esp-inbox-skeleton').props.accessibilityLabel).toBe('Loading notifications')
    expect(screen.getByTestId('esp-inbox-skeleton').props.accessibilityState).toEqual({ busy: true })
    expect(screen.queryByText('You are all caught up')).toBeNull()
  })

  it('empty: says all caught up and what happens next', async () => {
    await withManual({ feeds: { all: feed({}) } })
    expect(screen.getByText('You are all caught up')).toBeTruthy()
    expect(screen.getByText('New notifications will show up here.')).toBeTruthy()
  })

  it('error with nothing to show: a message and Try again, which refreshes', async () => {
    const manual = await withManual({ status: 'error', error: 'server_error', feeds: { all: feed({ status: 'error' }) } })
    expect(screen.getByText('We could not load your notifications')).toBeTruthy()
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }))
    expect(manual.refresh).toHaveBeenCalledWith('all', undefined)
  })

  it('offline with nothing to show says so', async () => {
    await withManual({ status: 'error', error: 'network_error', feeds: { all: feed({ status: 'error' }) } })
    expect(screen.getByText('You are offline. Connect to the internet and try again.')).toBeTruthy()
  })

  it('a blocked origin has no Try again, because no retry fixes it', async () => {
    await withManual({ status: 'error', error: 'origin_not_allowed', feeds: { all: feed({ status: 'error' }) } })
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  it('out of date: the list stays and a notice says it may be old, with a retry', async () => {
    const item = msg('a', 'Cached message')
    const manual = await withManual({ feeds: { all: feed({ items: [item], stale: true }) } })
    expect(screen.getByText('Cached message')).toBeTruthy()
    expect(screen.getByTestId('esp-inbox-notice')).toBeTruthy()
    expect(screen.getByText('These notifications may be out of date.')).toBeTruthy()
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }))
    expect(manual.refresh).toHaveBeenCalled()
  })

  it('out of date and offline says the cache is from this device', async () => {
    const item = msg('a', 'Cached')
    await withManual({ status: 'error', error: 'network_error', feeds: { all: feed({ items: [item], stale: true }) } })
    expect(screen.getByText('You are offline. Showing the notifications saved on this device.')).toBeTruthy()
  })

  it('nobody identified: asks to sign in, loads nothing, shows no bulk bar', async () => {
    const manual = makeManualClient()
    render(<InboxProvider client={manual.client} identified={false} language="en"><InboxList bulkActions /></InboxProvider>)
    await act(settle)
    expect(screen.getByText('Sign in to see your notifications.')).toBeTruthy()
    expect(screen.queryByTestId('esp-inbox-bulk')).toBeNull()
    expect(manual.refresh).not.toHaveBeenCalled()
  })

  it('the inbox being off renders nothing', async () => {
    const world = makeWorld(3)
    world.api.disabled = 'inbox_disabled'
    await mountWorld(world, <InboxList />)
    expect(screen.queryByTestId('esp-inbox-list')).toBeNull()
  })

  it('the words follow the language', async () => {
    await withManual({ feeds: { all: feed({}) } }, { language: 'pt' })
    expect(screen.getByText('Tudo em dia')).toBeTruthy()
  })
})
