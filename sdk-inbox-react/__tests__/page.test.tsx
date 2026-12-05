/** @jest-environment jsdom */
// feature: inbox.ui
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { createInboxClient } from '@espresso-notify/core/inbox'
import { createMemoryStorage } from '@espresso-notify/core'
import { InboxPage, InboxProvider, UndoHost } from '../src'
import { FakeClock, FakeServer } from '../../sdk-core/__tests__/helpers/fakes'
import { TWO_TABS, makeWorld, mountWorld, settle } from './helpers/harness'

const rowCount = () => document.querySelectorAll('li.esp-inbox-item').length
const advance = (world: ReturnType<typeof makeWorld>, ms = 0) => act(() => world.clock.advance(ms))

describe('the states of the page (S-INB-22, INB-21.5)', () => {
  it('loading: three placeholder rows, announced as loading', async () => {
    const world = makeWorld(3)
    const hold = new Promise<void>(() => undefined)
    const base = world.api.handler
    world.server.handler = async (call) => (call.path === '/v1/inbox/messages' ? hold.then(() => base(call)) : base(call))
    await mountWorld(world, <InboxPage />)
    const skeleton = screen.getByRole('status', { name: 'Loading notifications' })
    expect(skeleton.querySelectorAll('.esp-inbox-skeleton-row')).toHaveLength(3)
    expect(rowCount()).toBe(0)
    expect(screen.queryByText('You are all caught up')).toBeNull()
  })

  it('empty: "all caught up", with the bulk actions inert', async () => {
    const world = makeWorld(0)
    await mountWorld(world, <InboxPage />)
    expect(screen.getByText('You are all caught up')).toBeTruthy()
    expect(screen.getByText('New notifications will show up here.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Mark all as read' }).getAttribute('aria-disabled')).toBe('true')
  })

  it('error: says so and "Try again" loads the list', async () => {
    const world = makeWorld(2)
    const base = world.api.handler
    let broken = true
    world.server.handler = (call) => (broken && call.path === '/v1/inbox/messages' ? { status: 500, body: { error: 'x', code: 'server_error' } } : base(call))
    await mountWorld(world, <InboxPage />)
    expect(screen.getByRole('alert').textContent).toContain('We could not load your notifications')
    broken = false
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await advance(world)
    await act(async () => void (await settle(80)))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(rowCount()).toBe(2)
  })

  it('offline with nothing saved: says you are offline', async () => {
    const world = makeWorld(2)
    const base = world.api.handler
    world.server.handler = (call) => (call.path === '/v1/inbox/messages' ? { status: -1 } : base(call))
    await mountWorld(world, <InboxPage />)
    expect(screen.getByRole('alert').textContent).toContain('You are offline. Connect to the internet and try again.')
  })

  it('403 origin_not_allowed: tells the integrator what to do and offers no retry', async () => {
    const world = makeWorld(2)
    const base = world.api.handler
    world.server.handler = (call) => (call.path.startsWith('/v1/inbox') && call.path !== '/v1/inbox/config' ? { status: 403, body: { error: 'x', code: 'origin_not_allowed' } } : base(call))
    await mountWorld(world, <InboxPage />)
    expect(screen.getByRole('alert').textContent).toContain('This site is not allowed to load notifications yet')
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  it('403 inbox_disabled: renders nothing and does not throw', async () => {
    const world = makeWorld(2)
    world.api.disabled = 'inbox_disabled'
    await mountWorld(world, <InboxPage />)
    expect(document.querySelector('.esp-inbox-page')).toBeNull()
    expect(screen.queryByRole('heading')).toBeNull()
  })

  it('nobody identified: asks to sign in and shows no list and no bulk actions', async () => {
    const world = makeWorld(2)
    await mountWorld(world, <InboxPage />, { identified: false })
    expect(screen.getByText('Sign in to see your notifications.').getAttribute('role')).toBe('status')
    expect(rowCount()).toBe(0)
    expect(screen.queryByRole('toolbar')).toBeNull()
  })

  async function staleWorld(failure: 'network' | 'server') {
    // The first client fills the cache; a second one starts offline on the same storage and shows it as old.
    const storage = createMemoryStorage()
    const clock = new FakeClock()
    const server = new FakeServer()
    const world = makeWorld(3)
    server.handler = world.api.handler
    const options = { baseUrl: 'https://api.test', projectKey: 'pk_test', tokenSource: { get: async () => 'tok-1' }, user: 'ana', storage, fetch: server.fetch, clock: clock.ports() }
    const first = createInboxClient(options)
    await act(async () => {
      await first.refresh()
      await clock.advance(1000)
    })
    first.destroy()
    server.handler = (call) => (call.path === '/v1/inbox/config' ? world.api.handler(call) : failure === 'network' ? { status: -1 } : { status: 500, body: { error: 'x', code: 'server_error' } })
    const second = createInboxClient({ ...options, clock: clock.ports() })
    await act(async () => {
      render(
        <InboxProvider client={second} language="en" identified>
          <UndoHost>
            <InboxPage />
          </UndoHost>
        </InboxProvider>,
      )
      await settle(100)
      await clock.advance(500)
    })
    await act(async () => void (await settle(100)))
    return second
  }

  it('stale after an offline start: the saved list stays, with the offline notice and a retry', async () => {
    await staleWorld('network')
    expect(rowCount()).toBe(3)
    expect(screen.getByText('You are offline. Showing the notifications saved on this device.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
  })

  it('stale after a failed refresh: the saved list stays, with the "out of date" notice', async () => {
    await staleWorld('server')
    expect(rowCount()).toBe(3)
    expect(screen.getByText('These notifications may be out of date.')).toBeTruthy()
  })
})

describe('the words and the brand (INB-23.7, INB-23.4)', () => {
  const sweep = async (language: string): Promise<string[]> => {
    const html: string[] = []
    const worlds = [
      { make: () => makeWorld(3), setup: (w: ReturnType<typeof makeWorld>) => void w },
      { make: () => makeWorld(0), setup: (w: ReturnType<typeof makeWorld>) => void w },
      { make: () => makeWorld(2), setup: (w: ReturnType<typeof makeWorld>) => void (w.server.handler = (c) => (c.path === '/v1/inbox/messages' ? { status: 500, body: { error: 'x', code: 'server_error' } } : w.api.handler(c))) },
    ]
    for (const w of worlds) {
      const world = w.make()
      w.setup(world)
      world.api.tabs = TWO_TABS as never
      const { view } = await mountWorld(world, <InboxPage />, { language })
      html.push(view.container.innerHTML)
      view.unmount()
    }
    return html
  }

  it.each(['en-US', 'pt-BR', 'es-ES'])('%s: no state shows the name of the product', async (language) => {
    const pages = await sweep(language)
    expect(pages.join('')).toContain('esp-inbox-page')
    for (const html of pages) expect(html).not.toMatch(/espresso\s*notify/i)
  })

  it('the page speaks the language of the UI in each state', async () => {
    const world = makeWorld(0)
    await mountWorld(world, <InboxPage />, { language: 'pt-BR' })
    expect(screen.getByText('Tudo em dia')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Notificações' })).toBeTruthy()
  })
})

describe('the page', () => {
  it('has a title at the level the app chooses, and the section is named by it', async () => {
    const world = makeWorld(1)
    await mountWorld(world, <InboxPage headingLevel={2} title="Your messages" />)
    expect(screen.getByRole('heading', { level: 2, name: 'Your messages' })).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Your messages' })).toBeTruthy()
  })

  it('shows the tabs, the bar and the list together, and "bulkActions={false}" takes the bar off', async () => {
    const world = makeWorld(2)
    world.api.tabs = TWO_TABS as never
    const { view } = await mountWorld(world, <InboxPage />)
    expect(screen.getByRole('tablist')).toBeTruthy()
    expect(screen.getByRole('toolbar')).toBeTruthy()
    expect(screen.getByRole('tabpanel')).toBeTruthy()
    view.unmount()
    const again = makeWorld(2)
    await mountWorld(again, <InboxPage bulkActions={false} />)
    expect(screen.queryByRole('toolbar')).toBeNull()
  })

  it('onAction owns the navigation of its rows', async () => {
    const world = makeWorld(1, () => ({ web_url: 'https://shop.test/o/1' }))
    const onAction = jest.fn()
    const navigate = jest.fn()
    await mountWorld(world, <InboxPage onAction={onAction} />, { navigate })
    fireEvent.click(document.querySelector('button.esp-inbox-item-main')!)
    await advance(world)
    expect(onAction).toHaveBeenCalledTimes(1)
    expect(navigate).not.toHaveBeenCalled()
  })

  it('the page is as wide as a reading column and centered', () => {
    const fs = jest.requireActual('fs') as typeof import('fs')
    const css = fs.readFileSync(`${__dirname}/../src/page.css`, 'utf8')
    expect(css).toMatch(/\.esp-inbox-page \{[^}]*max-inline-size: 720px;[^}]*margin-inline: auto/)
  })
})

describe('the states inside the dropdown', () => {
  it('the list under the bell shows the same empty state', async () => {
    const { InboxPopover } = await import('../src')
    ;(window as unknown as { matchMedia?: unknown }).matchMedia = undefined
    const world = makeWorld(0)
    await mountWorld(world, <InboxPopover />)
    fireEvent.click(screen.getByRole('button', { name: /^Notifications/ }))
    expect(within(screen.getByRole('dialog')).getByText('You are all caught up')).toBeTruthy()
  })
})
