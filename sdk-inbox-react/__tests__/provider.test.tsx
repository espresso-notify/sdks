/** @jest-environment jsdom */
// feature: inbox.ui
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { useRef } from 'react'
import { InboxProvider, useInbox, useInboxCounts } from '../src'
import { makeManualClient, makeWorld, settle } from './helpers/harness'

const tokenSource = { get: async () => 'tok-1', renew: async () => 'tok-1' }

describe('the provider and useInbox (INB-21.1)', () => {
  it('creates the client, asks for the numbers once the user is known, and delivers the snapshot', async () => {
    const world = makeWorld(4)
    const Probe = () => {
      const i = useInbox()
      return <p data-testid="out">{`${i.status}|${i.unseen}|${i.badge}|${i.feeds.all ? i.feeds.all.items.length : 'none'}`}</p>
    }
    // The client of the provider talks to the fake server through the fetch of the window.
    const original = (globalThis as { fetch?: unknown }).fetch
    ;(globalThis as { fetch?: unknown }).fetch = world.server.fetch
    try {
      render(
        <InboxProvider baseUrl="https://api.test" projectKey="pk_test" tokenSource={tokenSource} userId="ana" defaults={false}>
          <Probe />
        </InboxProvider>,
      )
      await waitFor(() => expect(screen.getByTestId('out').textContent).toBe('ready|4|4|4'))
      expect(world.server.calls.every((c) => c.headers['X-Identity-Token'] === 'tok-1')).toBe(true)
    } finally {
      ;(globalThis as { fetch?: unknown }).fetch = original
    }
  })

  it('sends no request while nobody is identified, and starts when a user appears', async () => {
    const world = makeWorld(2)
    const original = (globalThis as { fetch?: unknown }).fetch
    ;(globalThis as { fetch?: unknown }).fetch = world.server.fetch
    try {
      const Probe = () => <p data-testid="out">{String(useInbox().identified)}</p>
      const view = render(
        <InboxProvider baseUrl="https://api.test" projectKey="pk_test" tokenSource={tokenSource} userId={null} defaults={false}>
          <Probe />
        </InboxProvider>,
      )
      await act(settle)
      expect(screen.getByTestId('out').textContent).toBe('false')
      expect(world.server.calls).toHaveLength(0)
      view.rerender(
        <InboxProvider baseUrl="https://api.test" projectKey="pk_test" tokenSource={tokenSource} userId="ana" defaults={false}>
          <Probe />
        </InboxProvider>,
      )
      await waitFor(() => expect(world.server.calls.length).toBeGreaterThan(0))
      expect(screen.getByTestId('out').textContent).toBe('true')
    } finally {
      ;(globalThis as { fetch?: unknown }).fetch = original
    }
  })

  it('takes a client the app owns, hints once, and re-renders exactly once per change of the snapshot', async () => {
    const manual = makeManualClient()
    let renders = 0
    const Probe = () => {
      renders += 1
      const i = useInbox()
      return <p data-testid="out">{i.unseen}</p>
    }
    render(
      <InboxProvider client={manual.client}>
        <Probe />
      </InboxProvider>,
    )
    await act(settle)
    expect(manual.hints).toEqual(['reopen'])
    const before = renders
    act(() => manual.set({ unseen: 3 }))
    expect(renders).toBe(before + 1)
    expect(screen.getByTestId('out').textContent).toBe('3')
    act(() => manual.set({ unseen: 4 }))
    expect(renders).toBe(before + 2)
    expect(manual.listeners.size).toBe(1)
  })

  it('a client the app owns with identified={false} is not hinted', async () => {
    const manual = makeManualClient()
    render(<InboxProvider client={manual.client} identified={false}><span /></InboxProvider>)
    await act(settle)
    expect(manual.hints).toEqual([])
  })

  it('marks the inbox unavailable on 403 inbox_disabled, without throwing', async () => {
    const manual = makeManualClient()
    const Probe = () => <p data-testid="out">{String(useInbox().unavailable)}</p>
    render(<InboxProvider client={manual.client}><Probe /></InboxProvider>)
    await act(settle)
    expect(screen.getByTestId('out').textContent).toBe('false')
    act(() => manual.set({ error: 'inbox_disabled', status: 'error' }))
    expect(screen.getByTestId('out').textContent).toBe('true')
  })

  it('stops listening and destroys the client it made when it unmounts', async () => {
    const world = makeWorld(1)
    const original = (globalThis as { fetch?: unknown }).fetch
    ;(globalThis as { fetch?: unknown }).fetch = world.server.fetch
    try {
      const view = render(<InboxProvider baseUrl="https://api.test" projectKey="pk_test" tokenSource={tokenSource} userId="ana" defaults={false}><span /></InboxProvider>)
      await act(settle)
      view.unmount()
      const calls = world.server.calls.length
      await act(settle)
      expect(world.server.calls.length).toBe(calls)
    } finally {
      ;(globalThis as { fetch?: unknown }).fetch = original
    }
  })

  it('useInbox outside a provider says what is missing', () => {
    const Probe = () => (useRef(null), <p>{useInbox().status}</p>)
    const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    expect(() => render(<Probe />)).toThrow('useInbox needs an <InboxProvider> above it')
    spy.mockRestore()
  })
})

describe('useInboxCounts', () => {
  const filters = [{ name: 'all', state: 'active' as const }, { name: 'unread', state: 'unread' as const }]
  const Probe = () => {
    const c = useInboxCounts(filters)
    return <p data-testid="out">{`${c.loading}|${c.failed}|${Object.entries(c.counts).map(([k, v]) => `${k}=${v.total}`).join(',')}`}</p>
  }

  it('returns the number of each tab from one counts call', async () => {
    const world = makeWorld(3, (n) => ({ read: n === 1 }))
    const client = world.make()
    await act(async () => {
      render(<InboxProvider client={client}><Probe /></InboxProvider>)
      await settle(80)
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    expect(screen.getByTestId('out').textContent).toBe('false|false|all=3,unread=2')
    expect(world.server.calls.filter((c) => c.path === '/v1/inbox/counts')[0].body.filters).toHaveLength(2)
    cleanup()
    client.destroy()
  })

  it('shows no number and no alarm when the request fails (INB-21.13)', async () => {
    const world = makeWorld(3)
    const client = world.make()
    const base = world.api.handler
    world.server.handler = (call) => (call.path === '/v1/inbox/counts' ? { status: 500, body: { error: 'x', code: 'server_error' } } : base(call))
    await act(async () => {
      render(<InboxProvider client={client}><Probe /></InboxProvider>)
      await settle(80)
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    expect(screen.getByTestId('out').textContent).toBe('false|true|')
    cleanup()
    client.destroy()
  })
})
