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
  const make = (user: string | null = 'ana', extra: { badge?: 'unseen' | 'unread'; pageSize?: number } = {}): InboxClient =>
    createInboxClient({
      ...extra,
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
    counts: async () => ({ counts: {}, capped: false }),
    getConfig: async () => ({ badge: 'unseen', pageSize: 20, retentionDays: 30, maxTabs: 5, features: { realtime: false, actions: false, pin: false }, tabs: [], appearance: null }),
  } as unknown as InboxClient
  return {
    client,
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

import { act, render } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { InboxItem, InboxProvider, UndoHost, useInbox } from '../../src'
import type { InboxProviderProps } from '../../src'

/** The rows of the first feed, as a list: what a screen does with the snapshot. */
export function Rows(): ReactElement {
  const { feeds } = useInbox()
  return (
    <ul>
      {((feeds.all && feeds.all.items) || []).map((m) => (
        <InboxItem key={m.id} message={m} />
      ))}
    </ul>
  )
}

/** Mounts the children under a provider with a real client that has loaded the first page, and waits for the list to be there. */
export async function mountWorld(world: ReturnType<typeof makeWorld>, children: ReactNode, props: Partial<InboxProviderProps> = {}, clientOptions: { pageSize?: number } = {}) {
  const client = world.make('ana', { badge: props.badge, ...clientOptions })
  let view!: ReturnType<typeof render>
  await act(async () => {
    view = render(
      <InboxProvider client={client} language="en" {...props}>
        <UndoHost>{children}</UndoHost>
      </InboxProvider>,
    )
    await settle(60)
  })
  await act(() => world.clock.advance(0))
  await act(async () => void (await settle(120)))
  return { client, view, calls: () => world.server.calls }
}

/** Makes `matchMedia` answer for the sheet breakpoint (under 640 px) and nothing else. */
export function setSheet(sheet: boolean): void {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: /max-width/.test(query) ? sheet : false,
      media: query,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
    }),
  })
}


/** The page of the app: tabs and list as the full page builds them. */
import { InboxList, InboxTabs, useInboxTabs } from '../../src'
export function TabbedList(props: { bulk?: boolean }): ReactElement {
  const tabs = useInboxTabs()
  return (
    <div>
      <InboxTabs tabs={tabs.tabs} value={tabs.selected} onChange={tabs.select} />
      <InboxList feed={tabs.feedId} filter={tabs.filter} bulkFilter={tabs.bulkFilter} bulkActions={props.bulk} />
    </div>
  )
}

export const TWO_TABS = [
  { id: 't1', names: { en: 'All', pt: 'Todas', es: 'Todas' }, filter: { state: 'active' } },
  { id: 't2', names: { en: 'Orders', pt: 'Pedidos', es: 'Pedidos' }, filter: { state: 'active', category: ['orders'] } },
]

/** Lets a test place the list and the screen: the rectangles jsdom does not compute. */
export function stubLayout(state: { scrollY: number; viewport: number; rowHeight: number; listHeight?: number }): () => void {
  const spy = jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const rect = (top: number, height: number) => ({ top, bottom: top + height, height, left: 0, right: 0, width: 0, x: 0, y: top, toJSON: () => ({}) })
    if (this.classList.contains('esp-inbox-list-wrap')) {
      const height = state.listHeight ?? this.querySelectorAll('li[data-id]').length * state.rowHeight
      return rect(-state.scrollY, height) as DOMRect
    }
    if (this.hasAttribute('data-id')) return rect(0, state.rowHeight) as DOMRect
    return rect(0, 0) as DOMRect
  })
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: state.viewport })
  return () => spy.mockRestore()
}
