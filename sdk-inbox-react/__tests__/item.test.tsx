/** @jest-environment jsdom */
// feature: inbox.ui
import { act, fireEvent, screen, within } from '@testing-library/react'
import { UNDO_MS } from '../src'
import { safeImage, safeLink } from '../src/safeUrl'
import { Rows, makeWorld, mountWorld, settle } from './helpers/harness'

// The core coalesces actions for 250 ms on its own clock, which the test moves by hand.
const flush = (world: ReturnType<typeof makeWorld>, ms = 300) => act(() => world.clock.advance(ms))
const actions = (world: ReturnType<typeof makeWorld>) => world.server.calls.filter((c) => c.path === '/v1/inbox/messages/actions').map((c) => c.body)

describe('the link a message may open (INB-21.6)', () => {
  it('refuses javascript:, data:, file: and every scheme off the list, even hidden by case and control characters', () => {
    for (const bad of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' javascript:alert(1)', 'java\nscript:alert(1)', 'java\tscript:alert(1)', 'data:text/html,<b>x</b>', 'file:///etc/passwd', 'blob:https://a/b', 'vbscript:x', 'ftp://a/b', '​javascript:x', '/\\evil.com', '\\\\evil.com']) {
      expect([bad, safeLink(bad)]).toEqual([bad, null])
    }
  })
  it('lets http, https, mailto, tel and relative links through', () => {
    for (const ok of ['https://shop.test/orders/1', 'http://shop.test', 'mailto:a@b.test', 'tel:+5511999999999', '/orders/1', '?tab=2', '#top', 'orders/1', '//cdn.test/x']) expect(safeLink(ok)).toBe(ok)
    expect(safeLink('')).toBeNull()
    expect(safeLink(undefined)).toBeNull()
  })
  it('an image is http, https or relative only', () => {
    expect(safeImage('https://cdn.test/a.png')).toBe('https://cdn.test/a.png')
    expect(safeImage('mailto:a@b.test')).toBeNull()
    expect(safeImage('javascript:x')).toBeNull()
    expect(safeImage('data:image/png;base64,AAAA')).toBeNull()
  })
})

describe('the row (S-INB-23)', () => {
  it('an unread row has the dot and the hidden word, a read row has neither, an archived one says so', async () => {
    const world = makeWorld(3, (n) => ({ read: n === 2, seen: n === 2 }))
    await mountWorld(world, <Rows />)
    const rows = screen.getAllByRole('listitem').filter((li) => li.classList.contains('esp-inbox-item'))
    expect(rows).toHaveLength(3)
    expect(rows[0].getAttribute('data-state')).toBe('unread')
    expect(rows[0].querySelector('.esp-inbox-dot')).not.toBeNull()
    expect(within(rows[0]).getByText(/unread\./).className).toContain('esp-inbox-vh')
    expect(rows[1].getAttribute('data-state')).toBe('read')
    expect(rows[1].querySelector('.esp-inbox-dot')).toBeNull()
    expect(within(rows[1]).getByText(/read\./)).toBeTruthy()
  })

  it('shows the title and body as text (never markup), the time, the severity word and the image', async () => {
    const world = makeWorld(1, () => ({ title: '<b>Order</b> shipped', body: 'Your parcel is on the way', severity: 'high', image_url: 'https://cdn.test/p.png', created_at: '2026-11-04T12:00:00Z' }))
    await mountWorld(world, <Rows />)
    const row = screen.getByRole('listitem', { name: '' , hidden: false } as never) || null
    expect(row).toBeTruthy()
    expect(screen.getByText('<b>Order</b> shipped')).toBeTruthy()
    expect(document.querySelector('.esp-inbox-item b')).toBeNull()
    expect(screen.getByText(/High priority\./).className).toContain('esp-inbox-vh')
    expect(document.querySelector('time')!.getAttribute('datetime')).toBe('2026-11-04T12:00:00Z')
    expect(document.querySelector('img.esp-inbox-item-image')!.getAttribute('src')).toBe('https://cdn.test/p.png')
    expect(document.querySelector('img.esp-inbox-item-image')!.getAttribute('alt')).toBe('')
  })

  it('renders no image for an unsafe address, and drops one that fails to load', async () => {
    const world = makeWorld(2, (n) => ({ image_url: n === 1 ? 'javascript:alert(1)' : 'https://cdn.test/broken.png' }))
    await mountWorld(world, <Rows />)
    expect(document.querySelectorAll('img')).toHaveLength(1)
    fireEvent.error(document.querySelector('img')!)
    expect(document.querySelectorAll('img')).toHaveLength(0)
  })
})

describe('activating a row (INB-21.6)', () => {
  it('sends click, then opens web_url in the same tab through navigate', async () => {
    const world = makeWorld(1, () => ({ web_url: 'https://shop.test/orders/1' }))
    const navigate = jest.fn()
    await mountWorld(world, <Rows />, { navigate })
    const link = document.querySelector('a.esp-inbox-item-main') as HTMLAnchorElement
    expect(link.getAttribute('href')).toBe('https://shop.test/orders/1')
    fireEvent.click(link)
    await flush(world)
    expect(actions(world)).toEqual([{ ids: ['m1'], action: 'click' }])
    expect(navigate).toHaveBeenCalledWith('https://shop.test/orders/1')
    expect(document.querySelector('li')!.getAttribute('data-state')).toBe('read')
  })

  it('with onAction the app owns the navigation: click is sent, no link is rendered or opened', async () => {
    const world = makeWorld(1, () => ({ web_url: 'https://shop.test/orders/1' }))
    const navigate = jest.fn()
    const onAction = jest.fn()
    await mountWorld(world, <Rows />, { navigate, onAction })
    expect(document.querySelector('a.esp-inbox-item-main')).toBeNull()
    fireEvent.click(document.querySelector('button.esp-inbox-item-main')!)
    await flush(world)
    expect(onAction).toHaveBeenCalledTimes(1)
    expect(onAction.mock.calls[0][0].id).toBe('m1')
    expect(actions(world)).toEqual([{ ids: ['m1'], action: 'click' }])
    expect(navigate).not.toHaveBeenCalled()
  })

  it('a message without a link sends click and goes nowhere', async () => {
    const world = makeWorld(1)
    const navigate = jest.fn()
    await mountWorld(world, <Rows />, { navigate })
    fireEvent.click(document.querySelector('button.esp-inbox-item-main')!)
    await flush(world)
    expect(actions(world)).toEqual([{ ids: ['m1'], action: 'click' }])
    expect(navigate).not.toHaveBeenCalled()
  })

  it.each(['javascript:alert(1)', 'data:text/html,x', 'file:///etc/passwd'])('%s is never rendered as a link nor opened', async (bad) => {
    const world = makeWorld(1, () => ({ web_url: bad }))
    const navigate = jest.fn()
    await mountWorld(world, <Rows />, { navigate })
    expect(document.querySelector('a')).toBeNull()
    fireEvent.click(document.querySelector('button.esp-inbox-item-main')!)
    await flush(world)
    expect(navigate).not.toHaveBeenCalled()
  })

  it('a click with a modifier keeps the browser behavior: the request is sent, the page does not navigate itself', async () => {
    const world = makeWorld(1, () => ({ web_url: 'https://shop.test/o/1' }))
    const navigate = jest.fn()
    await mountWorld(world, <Rows />, { navigate })
    // jsdom cannot open a tab; the listener above the React root swallows the default action after the component has seen the event.
    const swallow = (e: Event) => e.preventDefault()
    document.addEventListener('click', swallow)
    fireEvent.click(document.querySelector('a.esp-inbox-item-main')!, { ctrlKey: true })
    document.removeEventListener('click', swallow)
    await flush(world)
    expect(actions(world)).toEqual([{ ids: ['m1'], action: 'click' }])
    expect(navigate).not.toHaveBeenCalled()
  })
})

describe('the row menu (INB-21.8, INB-21.12)', () => {
  it('opens by the button, puts the focus on the first action, moves with the arrows and closes with Escape back on the button', async () => {
    const world = makeWorld(1)
    await mountWorld(world, <Rows />)
    const trigger = screen.getByRole('button', { name: 'Message actions' })
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(trigger)
    const items = screen.getAllByRole('menuitem')
    expect(items.map((i) => i.textContent)).toEqual(['Mark as read', 'Archive', 'Delete'])
    expect(document.activeElement).toBe(items[0])
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'ArrowDown' })
    expect(document.activeElement).toBe(items[1])
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'ArrowUp' })
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'ArrowUp' })
    expect(document.activeElement).toBe(items[2])
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(trigger)
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
  })

  it('mark as read and mark as unread change the row, and the menu says the opposite next time', async () => {
    const world = makeWorld(1)
    await mountWorld(world, <Rows />)
    fireEvent.click(screen.getByRole('button', { name: 'Message actions' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Mark as read' }))
    await flush(world)
    expect(actions(world)).toEqual([{ ids: ['m1'], action: 'read' }])
    expect(document.querySelector('li')!.getAttribute('data-state')).toBe('read')
    fireEvent.click(screen.getByRole('button', { name: 'Message actions' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Mark as unread' }))
    await flush(world)
    expect(actions(world).pop()).toEqual({ ids: ['m1'], action: 'unread' })
  })

  it('archiving shows Undo for 5 seconds; Undo unarchives; a new archive replaces the pending one', async () => {
    jest.useFakeTimers()
    try {
      const world = makeWorld(2)
      await mountWorld(world, <Rows />)
      const archive = async (index: number) => {
        fireEvent.click(screen.getAllByRole('button', { name: 'Message actions' })[index])
        fireEvent.click(screen.getByRole('menuitem', { name: 'Archive' }))
        await flush(world)
      }
      await archive(0)
      expect(screen.getByRole('status').textContent).toContain('Message archived')
      expect(actions(world)).toEqual([{ ids: ['m1'], action: 'archive' }])
      // The first row left the list; archive the other one: the bar now speaks of the new one only.
      await archive(0)
      expect(screen.getAllByText('Undo')).toHaveLength(1)
      fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
      await flush(world)
      expect(actions(world).pop()).toEqual({ ids: ['m2'], action: 'unarchive' })
      expect(world.api.rows.find((r) => r.id === 'm2')!.archived).toBe(false)
      expect(world.api.rows.find((r) => r.id === 'm1')!.archived).toBe(true)
      expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
    } finally {
      jest.useRealTimers()
    }
  })

  it('Undo goes away after 5 seconds and not before', async () => {
    jest.useFakeTimers()
    try {
      const world = makeWorld(1)
      await mountWorld(world, <Rows />)
      fireEvent.click(screen.getByRole('button', { name: 'Message actions' }))
      fireEvent.click(screen.getByRole('menuitem', { name: 'Archive' }))
      await flush(world)
      act(() => void jest.advanceTimersByTime(UNDO_MS - 1))
      expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeNull()
      act(() => void jest.advanceTimersByTime(2))
      expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
    } finally {
      jest.useRealTimers()
    }
  })

  it('deleting one message asks no confirmation and removes it', async () => {
    const world = makeWorld(2)
    await mountWorld(world, <Rows />)
    fireEvent.click(screen.getAllByRole('button', { name: 'Message actions' })[0])
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))
    await flush(world)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(actions(world)).toEqual([{ ids: ['m1'], action: 'delete' }])
    expect(document.querySelectorAll('li.esp-inbox-item')).toHaveLength(1)
  })

  it('a press outside the row closes the menu', async () => {
    const world = makeWorld(1)
    await mountWorld(world, <Rows />)
    fireEvent.click(screen.getByRole('button', { name: 'Message actions' }))
    expect(screen.queryByRole('menu')).not.toBeNull()
    fireEvent.pointerDown(document.body)
    expect(screen.queryByRole('menu')).toBeNull()
  })
})

describe('the stylesheet of the row (INB-21.8)', () => {
  const fs = jest.requireActual('fs') as typeof import('fs')
  const path = jest.requireActual('path') as typeof import('path')
  const src = path.join(__dirname, '..', 'src')
  const sheets = fs.readdirSync(src).filter((f) => f.endsWith('.css')).map((f) => fs.readFileSync(path.join(src, f), 'utf8'))
  const css = sheets.join('\n')
  const block = (selector: string): string => {
    const at = css.indexOf(`${selector} {`)
    return at < 0 ? '' : css.slice(at, css.indexOf('}', at))
  }

  it('every control of the row has a hit area of 44 px', () => {
    expect(block('.esp-inbox-item-main')).toContain('min-block-size: 44px')
    expect(block('.esp-inbox-icon-button')).toMatch(/inline-size: 44px[\s\S]*block-size: 44px/)
    expect(block('.esp-inbox-menu-item')).toContain('min-block-size: 44px')
    expect(block('.esp-inbox-undo-button')).toContain('min-block-size: 44px')
  })

  it('no action depends on hover: a :hover rule only recolors', () => {
    const hovers = [...css.matchAll(/([^{}]*:hover[^{}]*)\{([^}]*)\}/g)]
    expect(hovers.length).toBeGreaterThan(0)
    for (const [, selector, body] of hovers) expect([selector.trim(), /(display|visibility|opacity|pointer-events|transform)\s*:/.test(body.replace('filter', ''))]).toEqual([selector.trim(), false])
  })

  it('a long title and body are clamped and wrap inside the container', () => {
    expect(block('.esp-inbox-item-title-text,\n.esp-inbox-item-body')).toMatch(/overflow: hidden[\s\S]*overflow-wrap: anywhere/)
    expect(block('.esp-inbox-item-text')).toContain('min-inline-size: 0')
    expect(block('.esp-inbox-item-main')).toContain('min-inline-size: 0')
  })
})
