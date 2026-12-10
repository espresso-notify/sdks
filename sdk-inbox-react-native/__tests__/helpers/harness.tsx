import { createInboxClient } from '@espresso-notify/core/inbox'
import type { InboxClient, InboxSnapshot } from '@espresso-notify/core/inbox'
import { FakeClock, FakeServer } from '../../../sdk-core/__tests__/helpers/fakes'
import { FakeInboxApi } from '../../../sdk-core/__tests__/helpers/inboxApi'

/** The real core client over the fake of the six routes: the screens are tested against the contract, not against a mock of the client. */
export function makeWorld(count = 5, extra: (n: number) => Record<string, unknown> = () => ({})) {
  const api = new FakeInboxApi(count, extra)
  const server = new FakeServer()
  const clock = new FakeClock()
  server.handler = api.handler
  const make = (user: string | null = 'ana', options: { badge?: 'unseen' | 'unread'; pageSize?: number } = {}): InboxClient =>
    createInboxClient({
      ...options,
      baseUrl: 'https://api.test',
      projectKey: 'pk_test',
      tokenSource: { get: async () => 'tok-1', renew: async () => 'tok-1' },
      user,
      fetch: server.fetch,
      clock: clock.ports(),
    })
  return { api, server, clock, make }
}

/** A client whose snapshot the test moves by hand, to count renders. */
export function makeManualClient() {
  let snapshot: InboxSnapshot = { feeds: {}, unseen: 0, unread: 0, badge: 0, capped: false, counts: {}, status: 'ready', error: null }
  const listeners = new Set<() => void>()
  const hints: string[] = []
  const client = {
    subscribe: (l: () => void) => {
      listeners.add(l)
      return () => void listeners.delete(l)
    },
    getSnapshot: () => snapshot,
    hint: async (h: string) => void hints.push(h),
    refresh: jest.fn(async () => undefined),
    loadMore: jest.fn(async () => undefined),
    markAllRead: jest.fn(async () => undefined),
    counts: async () => ({ counts: {}, capped: false }),
    getConfig: async () => ({ badge: 'unseen', pageSize: 20, retentionDays: 30, maxTabs: 5, features: { realtime: false, actions: false, pin: false }, tabs: [], appearance: null }),
  } as unknown as InboxClient
  return {
    client,
    refresh: (client as unknown as { refresh: jest.Mock }).refresh,
    loadMore: (client as unknown as { loadMore: jest.Mock }).loadMore,
    hints,
    listeners,
    set(next: Partial<InboxSnapshot>) {
      snapshot = { ...snapshot, ...next }
      listeners.forEach((l) => l())
    },
  }
}

export async function settle(times = 30): Promise<void> {
  for (let i = 0; i < times; i++) await Promise.resolve()
}

import { act, render } from '@testing-library/react-native'
import type { ReactNode } from 'react'
import { InboxProvider, UndoHost, useInbox } from '../../src'
import type { InboxMessage, InboxProviderProps } from '../../src'

/** The rows of the first feed, as a plain list: what a screen does with the snapshot. */
export function Rows(props: { renderRow: (m: InboxMessage) => ReactNode }) {
  const { feeds } = useInbox()
  return <>{((feeds.all && feeds.all.items) || []).map((m) => props.renderRow(m))}</>
}

/** Mounts the children under a provider with a real client that has loaded the first page, and waits for the list to be there. */
export async function mountWorld(world: ReturnType<typeof makeWorld>, children: ReactNode, props: Partial<InboxProviderProps> = {}, clientOptions: { pageSize?: number } = {}) {
  const client = world.make('ana', { badge: props.badge, ...clientOptions })
  const view = render(
    <InboxProvider client={client} language="en" {...props}>
      <UndoHost>{children}</UndoHost>
    </InboxProvider>,
  )
  await act(async () => void (await settle(60)))
  await act(() => world.clock.advance(0))
  await act(async () => void (await settle(120)))
  return { client, view, calls: () => world.server.calls }
}

/** A touch history the way the responder system builds one, for a finger that went from `from` to `to`. */
export function touches(from: { x: number; y: number }, to: { x: number; y: number }, at = 100) {
  const bank = { touchActive: true, startPageX: from.x, startPageY: from.y, startTimeStamp: at - 80, currentPageX: to.x, currentPageY: to.y, currentTimeStamp: at, previousPageX: from.x, previousPageY: from.y, previousTimeStamp: at - 16 }
  return { nativeEvent: { touches: [], changedTouches: [], identifier: 1, timestamp: at }, touchHistory: { touchBank: [bank], numberActiveTouches: 1, indexOfSingleActiveTouch: 0, mostRecentTimeStamp: at } } as never
}

type Handlers = Record<string, (event: never) => unknown>
/** Drags a finger across a view through the responder handlers its props carry, and lets go (or not). */
let clockBase = 0
export async function drag(view: { props: Handlers }, dx: number, options: { dy?: number; release?: boolean; width?: number } = {}) {
  const from = { x: 200, y: 20 }
  const to = { x: 200 + dx, y: 20 + (options.dy || 0) }
  const h = view.props
  let take: unknown
  const t = (clockBase += 1000)
  await act(async () => {
    h.onStartShouldSetResponder?.(touches(from, from, t))
    h.onResponderGrant?.(touches(from, from, t + 20))
    // The capture phase comes first and updates the gesture; the bubble phase then asks whether this view wants the touch.
    h.onMoveShouldSetResponderCapture?.(touches(from, to, t + 60))
    take = h.onMoveShouldSetResponder?.(touches(from, to, t + 60))
    h.onResponderMove?.(touches(to, to, t + 100))
    if (options.release !== false) h.onResponderRelease?.(touches(to, to, t + 140))
  })
  return take as boolean
}
