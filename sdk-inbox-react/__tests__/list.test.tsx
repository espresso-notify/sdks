/** @jest-environment jsdom */
// feature: inbox.ui
import { act, fireEvent, screen } from '@testing-library/react'
import { InboxList, NEAR_END_PX } from '../src'
import { makeWorld, mountWorld, stubLayout } from './helpers/harness'

const rows = () => Array.from(document.querySelectorAll('li.esp-inbox-item'))
const count = () => rows().length
const pageCalls = (world: ReturnType<typeof makeWorld>) => world.server.calls.filter((c) => c.path === '/v1/inbox/messages')
const settleClock = (world: ReturnType<typeof makeWorld>) => act(() => world.clock.advance(0))

describe('loading the next page (INB-21.7)', () => {
  let restore: () => void
  afterEach(() => restore && restore())

  it('asks for the next page only when the end of the list is near the end of the screen', async () => {
    // 20 rows of 250 px make a list of 5000 px; a second page makes it 10000.
    const state = { scrollY: 0, viewport: 800, rowHeight: 250 }
    restore = stubLayout(state)
    const world = makeWorld(45)
    await mountWorld(world, <InboxList />)
    expect(count()).toBe(20)
    expect(pageCalls(world)).toHaveLength(1)
    // Scroll until the bottom of the list is NEAR_END_PX from the bottom of the screen.
    state.scrollY = 5000 - 800 - NEAR_END_PX + 10 // the end of the list is 310 px below the screen
    await act(async () => void window.dispatchEvent(new Event('resize')))
    await settleClock(world)
    expect(pageCalls(world)).toHaveLength(2)
    expect(pageCalls(world)[1].query.cursor).toBe('20')
    expect(count()).toBe(40)
  })

  it('does not ask while the end is far, however often it is checked', async () => {
    restore = stubLayout({ scrollY: 0, viewport: 800, rowHeight: 250 })
    const world = makeWorld(45)
    await mountWorld(world, <InboxList />)
    for (let i = 0; i < 3; i++) await act(async () => void window.dispatchEvent(new Event('resize')))
    expect(pageCalls(world)).toHaveLength(1)
  })

  it('fills the screen when the first page does not (a short list on a tall screen)', async () => {
    restore = stubLayout({ scrollY: 0, viewport: 2000, rowHeight: 40 })
    const world = makeWorld(45)
    await mountWorld(world, <InboxList />)
    for (let i = 0; i < 5; i++) await settleClock(world)
    expect(count()).toBe(45)
    expect(screen.getByText('No more notifications')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull()
  })

  it('has a "Load more" button that does the same, and says it is loading while it works', async () => {
    restore = stubLayout({ scrollY: 0, viewport: 800, rowHeight: 250 })
    const world = makeWorld(45)
    await mountWorld(world, <InboxList />)
    const button = screen.getByRole('button', { name: 'Load more' })
    await act(async () => void fireEvent.click(button))
    await settleClock(world)
    expect(count()).toBe(40)
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }))
    await settleClock(world)
    expect(count()).toBe(45)
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull()
    expect(screen.getByText('No more notifications')).toBeTruthy()
  })
})

describe('windowing above 100 rows (INB-21.7)', () => {
  let restore: () => void
  afterEach(() => restore && restore())

  it('up to 100 rows every row is in the DOM', async () => {
    restore = stubLayout({ scrollY: 0, viewport: 800, rowHeight: 80, listHeight: 99999 })
    const world = makeWorld(100)
    await mountWorld(world, <InboxList />, {}, { pageSize: 100 })
    expect(count()).toBe(100)
    expect(document.querySelector('.esp-inbox-spacer')).toBeNull()
  })

  it('above 100 only the visible rows and a few more exist, and the spacer keeps the length of the list', async () => {
    const state = { scrollY: 0, viewport: 800, rowHeight: 80 }
    restore = stubLayout(state)
    const world = makeWorld(300)
    await mountWorld(world, <InboxList />, {}, { pageSize: 300 })
    const first = rows().length
    expect(first).toBeGreaterThan(8)
    expect(first).toBeLessThan(40)
    expect(rows()[0].getAttribute('data-id')).toBe('m1')
    expect(rows()[0].getAttribute('aria-setsize')).toBe('300')
    expect(rows()[0].getAttribute('aria-posinset')).toBe('1')
    const after = document.querySelector('.esp-inbox-spacer:last-child') as HTMLElement
    expect(parseInt(after.style.height, 10)).toBeGreaterThan(300 * 80 - 40 * 80)
  })

  it('scrolling moves the window: the first rows leave the DOM and the rows in view arrive', async () => {
    const state = { scrollY: 0, viewport: 800, rowHeight: 80 }
    restore = stubLayout(state)
    const world = makeWorld(300)
    await mountWorld(world, <InboxList />, {}, { pageSize: 300 })
    state.scrollY = 80 * 150
    await act(async () => void window.dispatchEvent(new Event('scroll')))
    const ids = rows().map((r) => r.getAttribute('data-id'))
    expect(ids).not.toContain('m1')
    expect(ids).toContain('m151')
    expect(rows().length).toBeLessThan(40)
    expect(rows()[0].getAttribute('aria-posinset')).toBe(String(Number((ids[0] as string).slice(1))))
    const before = document.querySelector('.esp-inbox-spacer') as HTMLElement
    expect(parseInt(before.style.height, 10)).toBeGreaterThan(80 * 100)
  })
})

describe('the list element', () => {
  it('is a labelled list and ends with "No more notifications" when it is all loaded', async () => {
    const world = makeWorld(3)
    await mountWorld(world, <InboxList />)
    expect(screen.getByRole('list', { name: 'Notifications list' })).toBeTruthy()
    expect(screen.getByText('No more notifications')).toBeTruthy()
  })
})
