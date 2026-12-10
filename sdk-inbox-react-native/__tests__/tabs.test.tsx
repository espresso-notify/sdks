// feature: inbox.ui
// The tabs with their counts and the screen that holds them (INB-22.2, INB-22.9).
import { act, fireEvent, screen } from '@testing-library/react-native'
import { Platform, StyleSheet } from 'react-native'
import { InboxScreen, SCREEN_MAX_WIDTH, tabHeight } from '../src'
import { makeWorld, mountWorld } from './helpers/harness'

const flush = (world: ReturnType<typeof makeWorld>, ms = 300) => act(() => world.clock.advance(ms))
const style = (node: { props: { style?: unknown } }) => StyleSheet.flatten(node.props.style as never) as Record<string, number | string>
const TWO = [
  { id: 't1', names: { en: 'All', pt: 'Todas', es: 'Todas' }, filter: { state: 'active' } },
  { id: 't2', names: { en: 'Orders', pt: 'Pedidos', es: 'Pedidos' }, filter: { state: 'active', category: ['orders'] } },
]
const world2 = () => {
  const world = makeWorld(6, (n) => ({ category: n <= 2 ? 'orders' : 'news' }))
  world.api.tabs = TWO
  return world
}
const gets = (world: ReturnType<typeof makeWorld>) => world.server.calls.filter((c) => c.method === 'GET' && c.path === '/v1/inbox/messages')

afterEach(() => {
  ;(Platform as { OS: string }).OS = 'ios'
})

describe('the tab bar (INB-22.2, INB-22.9)', () => {
  it('draws one tab per tab of the project, in the language of the UI, with the count of each', async () => {
    const world = world2()
    await mountWorld(world, <InboxScreen />, { language: 'pt' })
    await flush(world)
    expect(screen.getByLabelText('Abas de notificações')).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Todas, 6 novas' })).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Pedidos, 2 novas' })).toBeTruthy()
  })

  it('marks the selected tab, and pressing another loads its own feed with its filter', async () => {
    const world = world2()
    await mountWorld(world, <InboxScreen />)
    await flush(world)
    expect(screen.getByTestId('esp-inbox-tab-t1').props.accessibilityState).toEqual({ selected: true })
    expect(screen.getByTestId('esp-inbox-tab-t2').props.accessibilityState).toEqual({ selected: false })
    fireEvent.press(screen.getByTestId('esp-inbox-tab-t2'))
    await flush(world)
    expect(screen.getByTestId('esp-inbox-tab-t2').props.accessibilityState).toEqual({ selected: true })
    const last = gets(world)[gets(world).length - 1]
    expect(last.query.category).toBe('orders')
    expect(screen.getByText('Title 1')).toBeTruthy()
    expect(screen.queryByText('Title 4')).toBeNull()
  })

  it('a tab is 44 dp tall on iOS and 48 dp on Android', async () => {
    const world = world2()
    await mountWorld(world, <InboxScreen />)
    expect(tabHeight()).toBe(44)
    expect(style(screen.getByTestId('esp-inbox-tab-t1')).minHeight).toBe(44)
    screen.unmount()
    ;(Platform as { OS: string }).OS = 'android'
    await mountWorld(world2(), <InboxScreen />)
    expect(tabHeight()).toBe(48)
    expect(style(screen.getByTestId('esp-inbox-tab-t1')).minHeight).toBe(48)
  })

  it('draws no bar for a single tab, and the list shows the one feed', async () => {
    const world = makeWorld(3)
    await mountWorld(world, <InboxScreen />)
    expect(screen.queryByLabelText('Notification tabs')).toBeNull()
    expect(screen.getByText('Title 1')).toBeTruthy()
  })

  it('a count that failed shows no number and no alarm, and the list keeps working', async () => {
    const world = world2()
    const base = world.api.handler
    world.server.handler = (call) => (call.path === '/v1/inbox/counts' ? { status: 500, body: { error: 'x', code: 'server_error' } } : base(call))
    await mountWorld(world, <InboxScreen />)
    await flush(world)
    expect(screen.getByRole('tab', { name: 'All' })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByText('Title 1')).toBeTruthy()
  })
})

describe('the screen (INB-22.9)', () => {
  it('holds the list in a column of at most 720 dp, centered, under a title', async () => {
    const world = makeWorld(2)
    await mountWorld(world, <InboxScreen />)
    expect(SCREEN_MAX_WIDTH).toBe(720)
    const column = screen.getByTestId('esp-inbox-column')
    expect(style(column).maxWidth).toBe(720)
    expect(style(column).alignSelf).toBe('center')
  })

  it('keeps clear of the safe area, unless the app says it already does', async () => {
    const world = makeWorld(1)
    await mountWorld(world, <InboxScreen />, { safeAreaInsets: { top: 47, bottom: 34, left: 0, right: 0 } })
    expect(style(screen.getByTestId('esp-inbox-screen')).paddingTop).toBe(47)
    expect(style(screen.getByTestId('esp-inbox-screen')).paddingBottom).toBe(34)
    screen.unmount()
    await mountWorld(makeWorld(1), <InboxScreen safeArea={false} />, { safeAreaInsets: { top: 47, bottom: 34, left: 0, right: 0 } })
    expect(style(screen.getByTestId('esp-inbox-screen')).paddingTop).toBeUndefined()
  })

  it('the title can be replaced or left out', async () => {
    await mountWorld(makeWorld(1), <InboxScreen title="Alerts" />)
    expect(screen.getByRole('header', { name: 'Alerts' })).toBeTruthy()
    screen.unmount()
    await mountWorld(makeWorld(1), <InboxScreen showTitle={false} />)
    expect(screen.queryByRole('header')).toBeNull()
  })

  it('renders nothing when the inbox is off, and does not throw', async () => {
    const world = makeWorld(1)
    world.api.disabled = 'inbox_disabled'
    await mountWorld(world, <InboxScreen />)
    expect(screen.queryByTestId('esp-inbox-screen')).toBeNull()
  })

  it('the app can take over what a row does', async () => {
    const world = makeWorld(1, () => ({ web_url: 'https://shop.test/o/1' }))
    const onAction = jest.fn()
    await mountWorld(world, <InboxScreen onAction={onAction} />)
    fireEvent.press(screen.getByRole('button', { name: /Title 1/ }))
    expect(onAction).toHaveBeenCalledTimes(1)
  })
})
