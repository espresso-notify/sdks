/** @jest-environment jsdom */
// feature: inbox.ui
import { act, fireEvent, screen, within } from '@testing-library/react'
import { InboxPopover } from '../src'
import { makeWorld, mountWorld, setSheet } from './helpers/harness'

const bellButton = () => screen.getByRole('button', { name: /^Notifications/ })
const seenCalls = (world: ReturnType<typeof makeWorld>) => world.server.calls.filter((c) => c.path === '/v1/inbox/messages/actions' && c.body.action === 'seen')
const open = () => fireEvent.click(bellButton())

afterEach(async () => {
  document.body.style.overflow = ''
  // Closing the sheet takes its history entry back, and jsdom fires the popstate a moment later: let it land before the next test.
  await act(async () => void (await new Promise((r) => setTimeout(r, 30))))
})

describe('opening the panel (INB-21.3)', () => {
  beforeEach(() => setSheet(false))

  it('shows the badge at zero at once and sends one marking after 250 ms for every visible message', async () => {
    const world = makeWorld(4)
    await mountWorld(world, <InboxPopover />)
    expect(document.querySelector('.esp-inbox-badge')!.textContent).toBe('4')
    open()
    expect(document.querySelector('.esp-inbox-badge')).toBeNull()
    expect(bellButton().getAttribute('aria-expanded')).toBe('true')
    await act(() => world.clock.advance(249))
    expect(seenCalls(world)).toHaveLength(0)
    await act(() => world.clock.advance(2))
    expect(seenCalls(world).map((c) => c.body.ids)).toEqual([['m1', 'm2', 'm3', 'm4']])
  })

  it('messages that were already seen are not marked again', async () => {
    const world = makeWorld(3, (n) => ({ seen: n === 1 }))
    await mountWorld(world, <InboxPopover />)
    open()
    await act(() => world.clock.advance(300))
    expect(seenCalls(world).map((c) => c.body.ids)).toEqual([['m2', 'm3']])
  })

  it('closing brings the badge back from the snapshot, and the marked messages no longer count', async () => {
    const world = makeWorld(3)
    await mountWorld(world, <InboxPopover />)
    open()
    await act(() => world.clock.advance(300))
    fireEvent.click(screen.getByRole('button', { name: 'Close notifications' }))
    expect(document.querySelector('.esp-inbox-badge')).toBeNull()
    expect(bellButton().getAttribute('aria-label')).toBe('Notifications, none unseen')
  })

  it('the panel is a dialog named by its title, and lists the messages', async () => {
    const world = makeWorld(2)
    await mountWorld(world, <InboxPopover />)
    open()
    const dialog = screen.getByRole('dialog', { name: 'Notifications' })
    expect(dialog.getAttribute('aria-modal')).toBeNull()
    expect(within(dialog).getAllByRole('listitem').filter((li) => li.classList.contains('esp-inbox-item'))).toHaveLength(2)
    expect(document.activeElement).toBe(dialog)
  })

  it('Escape closes and returns the focus to the bell; a press outside closes without taking the focus', async () => {
    const world = makeWorld(1)
    await mountWorld(world, <><button>other</button><InboxPopover /></>)
    open()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(bellButton())
    open()
    screen.getByText('other').focus()
    fireEvent.pointerDown(screen.getByText('other'))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(screen.getByText('other'))
  })

  it('can be controlled by the app', async () => {
    const world = makeWorld(1)
    const onOpenChange = jest.fn()
    await mountWorld(world, <InboxPopover open={false} onOpenChange={onOpenChange} />)
    open()
    expect(onOpenChange).toHaveBeenCalledWith(true)
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('the sheet under 640 px (INB-21.4)', () => {
  beforeEach(() => setSheet(true))

  it('is a modal dialog, holds the page still, and keeps the focus inside with Tab and Shift+Tab', async () => {
    const world = makeWorld(2)
    await mountWorld(world, <InboxPopover />)
    open()
    const dialog = screen.getByRole('dialog', { name: 'Notifications' })
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(dialog.getAttribute('data-sheet')).toBe('true')
    expect(document.body.style.overflow).toBe('hidden')
    const focusable = Array.from(dialog.querySelectorAll<HTMLElement>('a[href], button, [tabindex]:not([tabindex="-1"])'))
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    last.focus()
    fireEvent.keyDown(last, { key: 'Tab' })
    expect(document.activeElement).toBe(first)
    first.focus()
    fireEvent.keyDown(first, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(last)
  })

  it('pulls the focus back when it tries to leave', async () => {
    const world = makeWorld(1)
    await mountWorld(world, <><button>outside</button><InboxPopover /></>)
    open()
    act(() => screen.getByText('outside').focus())
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true)
  })

  it('Escape closes it, returns the focus to the bell and lets the page scroll again', async () => {
    const world = makeWorld(1)
    await mountWorld(world, <InboxPopover />)
    open()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(bellButton())
    expect(document.body.style.overflow).toBe('')
  })

  it('the back action closes it and returns the focus to the bell', async () => {
    const world = makeWorld(1)
    await mountWorld(world, <InboxPopover />)
    expect(window.history.state).toBeNull()
    open()
    expect(window.history.state).toEqual({ __espInbox: true })
    act(() => void window.dispatchEvent(new PopStateEvent('popstate')))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(bellButton())
  })

  it('has a close control of 44 px', () => {
    const fs = jest.requireActual('fs') as typeof import('fs')
    const css = fs.readFileSync(`${__dirname}/../src/base.css`, 'utf8')
    expect(css).toMatch(/\.esp-inbox-icon-button \{[^}]*inline-size: 44px;[^}]*block-size: 44px/)
  })
})

describe('the sheet stylesheet (INB-21.4, INB-21.8)', () => {
  const fs = jest.requireActual('fs') as typeof import('fs')
  const css = fs.readFileSync(`${__dirname}/../src/popover.css`, 'utf8')

  it('under 640 px the panel fills the screen and keeps clear of the notch and the home bar', () => {
    const media = css.slice(css.indexOf('@media (max-width: 639.98px) {'))
    expect(media).toMatch(/position: fixed;\s*inset: 0/)
    for (const edge of ['top', 'left', 'right']) expect(media).toContain(`safe-area-inset-${edge}`)
    expect(css).toContain('safe-area-inset-bottom')
  })

  it('motion only runs when the user has not asked for less', () => {
    const at = css.indexOf('animation:')
    expect(at).toBeGreaterThan(0)
    expect(css.slice(0, at)).toMatch(/prefers-reduced-motion: no-preference\) \{\s*\.esp-inbox-panel \{\s*$/)
  })
})

describe('the header (INB-21.10)', () => {
  beforeEach(() => setSheet(false))
  const markAll = () => screen.getByRole('button', { name: 'Mark all as read' })
  const bulk = (world: ReturnType<typeof makeWorld>) => world.server.calls.filter((c) => c.path === '/v1/inbox/messages/bulk')

  it('"Mark all as read" works when there are messages', async () => {
    const world = makeWorld(3)
    await mountWorld(world, <InboxPopover />)
    open()
    expect(markAll().getAttribute('aria-disabled')).toBe('false')
    fireEvent.click(markAll())
    await act(() => world.clock.advance(300))
    expect(bulk(world).map((c) => c.body.action)).toEqual(['read_all'])
  })

  it('is aria-disabled and does nothing when the list is empty', async () => {
    const world = makeWorld(0)
    await mountWorld(world, <InboxPopover />)
    open()
    expect(markAll().getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(markAll())
    await act(() => world.clock.advance(300))
    expect(bulk(world)).toHaveLength(0)
  })

  it('is aria-disabled after an error with no cache, and while loading', async () => {
    const world = makeWorld(3)
    const base = world.api.handler
    world.server.handler = (call) => (call.path === '/v1/inbox/messages' ? { status: 500, body: { error: 'x', code: 'server_error' } } : base(call))
    await mountWorld(world, <InboxPopover />)
    open()
    expect(markAll().getAttribute('aria-disabled')).toBe('true')
  })

  it('"View all" appears only when the app says where it goes', async () => {
    const world = makeWorld(1)
    const onViewAll = jest.fn()
    await mountWorld(world, <InboxPopover viewAllHref="/inbox" onViewAll={onViewAll} />)
    open()
    const link = screen.getByRole('link', { name: 'View all' })
    expect(link.getAttribute('href')).toBe('/inbox')
    const swallow = (e: Event) => e.preventDefault()
    document.addEventListener('click', swallow)
    fireEvent.click(link)
    document.removeEventListener('click', swallow)
    expect(onViewAll).toHaveBeenCalledTimes(1)
  })

  it('has no "View all" by default', async () => {
    const world = makeWorld(1)
    await mountWorld(world, <InboxPopover />)
    open()
    expect(screen.queryByText('View all')).toBeNull()
  })
})

describe('when there is nobody or nothing to show', () => {
  beforeEach(() => setSheet(false))

  it('renders nothing when the inbox is off for the project', async () => {
    const world = makeWorld(2)
    world.api.disabled = 'inbox_disabled'
    await mountWorld(world, <InboxPopover />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('archiving from a row of the panel shows Undo inside the panel', async () => {
    const world = makeWorld(2)
    await mountWorld(world, <InboxPopover />)
    open()
    fireEvent.click(screen.getAllByRole('button', { name: 'Message actions' })[0])
    fireEvent.click(screen.getByRole('menuitem', { name: 'Archive' }))
    await act(() => world.clock.advance(300))
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Undo' })).toBeTruthy()
  })
})
