/** @jest-environment jsdom */
// feature: inbox.ui
import { act, fireEvent, screen } from '@testing-library/react'
import { InboxPopover } from '../src'
import { TWO_TABS, TabbedList, makeWorld, mountWorld, setSheet, settle } from './helpers/harness'

const tabs = () => screen.queryAllByRole('tab')
const names = () => tabs().map((t) => t.textContent)
const category = (n: number) => ({ category: n % 2 === 0 ? 'orders' : 'news' })
const messageCalls = (world: ReturnType<typeof makeWorld>) => world.server.calls.filter((c) => c.path === '/v1/inbox/messages')

describe('the tab bar (S-INB-24, INB-21.11, INB-21.13)', () => {
  it('is not drawn when there is one tab', async () => {
    const world = makeWorld(3)
    await mountWorld(world, <TabbedList />)
    expect(screen.queryByRole('tablist')).toBeNull()
    expect(document.querySelectorAll('li.esp-inbox-item')).toHaveLength(3)
  })

  it('with several tabs it draws them with their names and the count of each', async () => {
    const world = makeWorld(6, category)
    world.api.tabs = TWO_TABS as never
    await mountWorld(world, <TabbedList />)
    expect(screen.getByRole('tablist', { name: 'Notification tabs' })).toBeTruthy()
    expect(names()).toEqual(['All6, 6 new', 'Orders3, 3 new'])
    expect(tabs().map((t) => t.getAttribute('aria-selected'))).toEqual(['true', 'false'])
    const countCall = world.server.calls.find((c) => c.path === '/v1/inbox/counts')!
    expect(countCall.body.filters.map((f: { name: string }) => f.name)).toEqual(['t1', 't2'])
    expect(countCall.body.filters[1]).toMatchObject({ name: 't2', category: ['orders'] })
  })

  it('names the tabs in the language of the UI and falls back to English', async () => {
    const world = makeWorld(2, category)
    world.api.tabs = [TWO_TABS[0], { id: 't2', names: { en: 'Orders' }, filter: { state: 'active', category: ['orders'] } }] as never
    await mountWorld(world, <TabbedList />, { language: 'pt-BR' })
    expect(tabs().map((t) => t.querySelector('.esp-inbox-tab-label')!.textContent)).toEqual(['Todas', 'Orders'])
  })

  it('a count of zero shows no number, and above 99 it shows 99+', async () => {
    const world = makeWorld(150, () => ({ category: 'news' }))
    world.api.tabs = TWO_TABS as never
    await mountWorld(world, <TabbedList />)
    const counts = tabs().map((t) => t.querySelector('.esp-inbox-tab-count')?.textContent ?? null)
    expect(counts).toEqual(['99+', null])
  })

  it('when the counts request fails the tabs have no number and the list keeps working', async () => {
    const world = makeWorld(4, category)
    world.api.tabs = TWO_TABS as never
    const base = world.api.handler
    world.server.handler = (call) => (call.path === '/v1/inbox/counts' ? { status: 500, body: { error: 'x', code: 'server_error' } } : base(call))
    await mountWorld(world, <TabbedList />)
    await act(() => world.clock.advance(0))
    expect(document.querySelector('.esp-inbox-tab-count')).toBeNull()
    expect(document.querySelector('[role="alert"]')).toBeNull()
    expect(names()).toEqual(['All', 'Orders'])
    expect(document.querySelectorAll('li.esp-inbox-item')).toHaveLength(4)
  })

  it('selecting a tab loads the messages of its filter and shows only those', async () => {
    const world = makeWorld(6, category)
    world.api.tabs = TWO_TABS as never
    await mountWorld(world, <TabbedList />)
    fireEvent.click(tabs()[1])
    await act(() => world.clock.advance(0))
    expect(tabs()[1].getAttribute('aria-selected')).toBe('true')
    const call = messageCalls(world).pop()!
    expect(call.query.category).toBe('orders')
    expect(Array.from(document.querySelectorAll('li.esp-inbox-item')).map((l) => l.getAttribute('data-id'))).toEqual(['m2', 'm4', 'm6'])
    fireEvent.click(tabs()[0])
    await act(() => world.clock.advance(0))
    expect(document.querySelectorAll('li.esp-inbox-item')).toHaveLength(6)
  })

  it('the arrows move the selection and the focus, Home and End go to the ends, and only the selected tab is in the tab order', async () => {
    const world = makeWorld(4, category)
    world.api.tabs = [...TWO_TABS, { id: 't3', names: { en: 'News' }, filter: { state: 'active', category: ['news'] } }] as never
    await mountWorld(world, <TabbedList />)
    expect(tabs().map((t) => t.tabIndex)).toEqual([0, -1, -1])
    tabs()[0].focus()
    fireEvent.keyDown(tabs()[0], { key: 'ArrowRight' })
    expect(document.activeElement).toBe(tabs()[1])
    expect(tabs()[1].getAttribute('aria-selected')).toBe('true')
    fireEvent.keyDown(tabs()[1], { key: 'End' })
    expect(document.activeElement).toBe(tabs()[2])
    fireEvent.keyDown(tabs()[2], { key: 'ArrowRight' })
    expect(document.activeElement).toBe(tabs()[0])
    fireEvent.keyDown(tabs()[0], { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(tabs()[2])
    fireEvent.keyDown(tabs()[2], { key: 'Home' })
    expect(document.activeElement).toBe(tabs()[0])
    expect(tabs().map((t) => t.tabIndex)).toEqual([0, -1, -1])
    await act(() => world.clock.advance(0))
    await act(async () => void (await settle(100)))
  })

  it('in a right-to-left UI the arrows swap', async () => {
    const world = makeWorld(2, category)
    world.api.tabs = TWO_TABS as never
    await mountWorld(world, <TabbedList />, { dir: 'rtl' })
    tabs()[0].focus()
    fireEvent.keyDown(tabs()[0], { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(tabs()[1])
    await act(() => world.clock.advance(0))
    await act(async () => void (await settle(100)))
  })

  it('the bar scrolls inside its own container', () => {
    const fs = jest.requireActual('fs') as typeof import('fs')
    const css = fs.readFileSync(`${__dirname}/../src/tabs.css`, 'utf8')
    expect(css).toMatch(/\.esp-inbox-tabs \{[^}]*overflow-x: auto/)
    expect(css).toMatch(/\.esp-inbox-tab \{[^}]*flex: none/)
    expect(css).toMatch(/\.esp-inbox-tab \{[^}]*min-block-size: 44px/)
  })
})

describe('the tabs in the panel', () => {
  beforeEach(() => setSheet(false))

  it('"Mark all as read" acts on the selected tab only', async () => {
    const world = makeWorld(6, category)
    world.api.tabs = TWO_TABS as never
    await mountWorld(world, <InboxPopover />)
    fireEvent.click(screen.getByRole('button', { name: /^Notifications/ }))
    fireEvent.click(screen.getAllByRole('tab')[1])
    await act(() => world.clock.advance(0))
    fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' }))
    await act(() => world.clock.advance(300))
    const bulk = world.server.calls.filter((c) => c.path === '/v1/inbox/messages/bulk')
    expect(bulk.map((c) => c.body)).toEqual([{ action: 'read_all', filter: { category: ['orders'] } }])
    expect(screen.getByRole('tabpanel')).toBeTruthy()
  })
})
