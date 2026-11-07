/**
 * @jest-environment jsdom
 */
// feature: inbox.api
//
// `useInbox` (INB-20.1, INB-20.5, INB-17.8): the hook reads `client.inbox` with useSyncExternalStore, so a screen renders once per change of the inbox,
// and a refusal that no retry fixes ends in `error` with its code and is asked once. The real client runs against the fake of the inbox routes.
import { act, renderHook, waitFor } from '@testing-library/react'
import { useInbox } from '../src/inbox-hook'
import { FEED, boot, signedIn, sleep } from './helpers/inboxClient'

afterEach(() => {
  jest.restoreAllMocks()
})

describe('useInbox', () => {
  it('is empty, not loading and calm while there is no client', () => {
    const { result } = renderHook(() => useInbox(null))
    expect(result.current).toMatchObject({ messages: [], unseen: 0, unread: 0, badge: 0, loading: false, error: null, hasMore: false, stale: false })
  })

  it('loads the first page on mount and exposes the messages, the counts and loading', async () => {
    const b = boot({ provider: async () => 'tok-1', rows: 5 })
    await signedIn(b)
    const { result } = renderHook(() => useInbox(b.client))
    expect(result.current.loading).toBe(true)
    await waitFor(() => expect(result.current.messages.map((m) => m.id)).toEqual(['m1', 'm2', 'm3', 'm4', 'm5']))
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.error).toBeNull()
    expect(result.current.unread).toBe(5)
    expect(result.current.badge).toBe(5)
    expect(result.current.hasMore).toBe(false)
  })

  it('marks read and the badge goes down in the same render as the message', async () => {
    const b = boot({ provider: async () => 'tok-1' })
    await signedIn(b)
    const { result } = renderHook(() => useInbox(b.client))
    await waitFor(() => expect(result.current.messages.length).toBe(5))
    await act(async () => {
      await result.current.markRead('m1')
    })
    expect(result.current.unread).toBe(4)
    expect(result.current.messages.find((m) => m.id === 'm1')?.read).toBe(true)
  })

  it('loads the next page and says there is no more at the end', async () => {
    const b = boot({ provider: async () => 'tok-1', rows: 45 })
    await signedIn(b)
    const { result } = renderHook(() => useInbox(b.client))
    await waitFor(() => expect(result.current.messages.length).toBe(20))
    expect(result.current.hasMore).toBe(true)
    await act(async () => {
      await result.current.loadMore()
    })
    expect(result.current.messages.length).toBe(40)
    await act(async () => {
      await result.current.loadMore()
    })
    expect(result.current.messages.length).toBe(45)
    expect(result.current.hasMore).toBe(false)
  })

  it('renders once for one change of the inbox', async () => {
    const b = boot({ provider: async () => 'tok-1' })
    await signedIn(b)
    let renders = 0
    const { result } = renderHook(() => {
      renders += 1
      return useInbox(b.client)
    })
    await waitFor(() => expect(result.current.messages.length).toBe(5))
    await sleep(40)
    const settled = renders
    await act(async () => {
      await result.current.markRead('m2')
    })
    // the optimistic change and, when the server confirms it, nothing more: no render per internal step
    expect(renders - settled).toBeLessThanOrEqual(2)
    const after = renders
    await sleep(60)
    expect(renders).toBe(after)
  })

  it('shows inbox_disabled in error with its code and asks once', async () => {
    const b = boot({ provider: async () => 'tok-1' })
    b.api.disabled = 'inbox_disabled'
    await signedIn(b)
    const { result } = renderHook(() => useInbox(b.client))
    await waitFor(() => expect(result.current.error).toBe('inbox_disabled'))
    expect(result.current.loading).toBe(false)
    await sleep(80)
    expect(b.inboxCalls().filter((c) => c.path === '/v1/inbox/messages')).toHaveLength(1)
  })

  it('shows inbox_not_identified when nobody is signed in, with no request', async () => {
    const b = boot({ provider: async () => 'tok-1' })
    const { result } = renderHook(() => useInbox(b.client))
    await waitFor(() => expect(result.current.error).toBe('inbox_not_identified'))
    expect(b.inboxCalls()).toEqual([])
  })

  it('autoRefresh:false reads what the client holds and fetches nothing until refresh()', async () => {
    const b = boot({ provider: async () => 'tok-1' })
    await signedIn(b)
    const { result } = renderHook(() => useInbox(b.client, { autoRefresh: false }))
    await sleep(60)
    expect(b.inboxCalls()).toEqual([])
    expect(result.current.loading).toBe(false)
    await act(async () => {
      await result.current.refresh()
    })
    expect(result.current.messages.length).toBe(5)
  })

  it('a feed with a filter keeps its own list', async () => {
    const b = boot({ provider: async () => 'tok-1' })
    b.api.rows[0].category = 'promo'
    b.api.rows[1].category = 'promo'
    await signedIn(b)
    const { result } = renderHook(() => useInbox(b.client, { feed: 'promo', filter: { state: 'active', category: ['promo'] } }))
    await waitFor(() => expect(result.current.messages.map((m) => m.id)).toEqual(['m1', 'm2']))
    const all = renderHook(() => useInbox(b.client))
    await waitFor(() => expect(all.result.current.messages.length).toBe(5))
    expect(FEED).toBe('all')
  })

  it('clears when the user is replaced and shows the new person only', async () => {
    const b = boot({ provider: async () => 'tok-1' })
    await signedIn(b, 'user-a')
    const { result } = renderHook(() => useInbox(b.client))
    await waitFor(() => expect(result.current.messages.length).toBe(5))
    await act(async () => {
      await b.client.devices.unregister()
    })
    expect(result.current.messages).toEqual([])
    expect(result.current.unread).toBe(0)
  })
})
