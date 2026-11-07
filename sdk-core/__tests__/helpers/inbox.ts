import { createHttp } from '../../src/http'
import { createFeeds } from '../../src/inbox/feeds'
import { createInboxStore } from '../../src/inbox/store'
import { FakeClock, FakeServer, RecordedCall } from './fakes'

/** The message as the API sends it. */
export function wire(n: number, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: `m${n}`,
    notification_id: 1000 + n,
    title: `Title ${n}`,
    body: `Body ${n}`,
    image_url: '',
    web_url: '',
    data: {},
    category: '',
    severity: 'none',
    actions: [],
    seen: false,
    seen_at: null,
    read: false,
    read_at: null,
    clicked: false,
    clicked_at: null,
    archived: false,
    pinned: false,
    resolved_action: null,
    created_at: '2026-11-04T12:00:00Z',
    expires_at: '2026-12-04T12:00:00Z',
    ...extra,
  }
}

/** A server with a fixed list: pages by `limit`, the cursor is the index to start from. */
export function listHandler(all: Array<Record<string, unknown>>, onOther?: (call: RecordedCall) => any) {
  return (call: RecordedCall) => {
    if (call.method === 'GET' && call.path === '/v1/inbox/messages') {
      const limit = Number(call.query.limit)
      const start = call.query.cursor ? Number(call.query.cursor) : 0
      const category = call.query.category ? call.query.category.split(',') : null
      const rows = all.filter((m) => (call.query.state === 'archived') === !!m.archived && (!category || category.includes(String(m.category))))
      const items = rows.slice(start, start + limit)
      return { status: 200, body: { items, next_cursor: start + limit < rows.length ? String(start + limit) : null } }
    }
    return onOther ? onOther(call) : { status: 404, body: { error: 'x', code: 'not_found' } }
  }
}

export function makeFeeds(opts: { pageSize?: number; alive?: () => boolean } = {}) {
  const clock = new FakeClock()
  const server = new FakeServer()
  const store = createInboxStore()
  const http = createHttp({ baseUrl: 'https://api.test', ports: clock.ports({ fetch: server.fetch }), headers: () => ({ Authorization: 'Bearer pk_test' }), tokenSource: { get: async () => 'tok' } })
  const feeds = createFeeds({ http, store, pageSize: opts.pageSize ?? 20, alive: () => opts.alive || (() => true) })
  return { clock, server, store, http, feeds }
}

import { createActions } from '../../src/inbox/actions'
import { Entry, createEntryQueue } from '../../src/inbox/queue'
import { toMessage } from '../../src/inbox/feeds'
import { createMemoryStorage, StorageAdapter } from '../../src/storage'

/** The store, the actions and the queue wired together over one fake server and one storage, as the client wires them. */
export function makeActions(opts: { storage?: StorageAdapter; count?: number; extra?: (n: number) => Record<string, unknown> } = {}) {
  const parts = makeFeeds()
  const storage = opts.storage || createMemoryStorage()
  const overflow: Entry[][] = []
  const settled: Array<[Entry, unknown]> = []
  let reconciled = 0
  const build = () => {
    const holder: { queue?: ReturnType<typeof createEntryQueue> } = {}
    const ports = parts.clock.ports({ fetch: parts.server.fetch })
    const actions = createActions({
      http: parts.http,
      store: parts.store,
      ports,
      queue: () => holder.queue!,
      reconcile: () => void (reconciled += 1),
      onSettled: (entry, outcome) => void settled.push([entry, outcome]),
    })
    holder.queue = createEntryQueue({ ports, storage, send: actions.send, onOverflow: (d) => void overflow.push(d) })
    return { actions, queue: holder.queue }
  }
  const first = build()
  const n = opts.count ?? 5
  parts.store.ensureFeed('all', { state: 'active' })
  parts.store.setPage('all', Array.from({ length: n }, (_, i) => toMessage(wire(i + 1, opts.extra ? opts.extra(i + 1) : {}))), null, false)
  parts.store.setSummary(n, n, false)
  return { ...parts, ...first, storage, overflow, settled, reconciled: () => reconciled, restart: build }
}

export const okActions = (call: RecordedCall) => (call.path === '/v1/inbox/messages/actions' ? { status: 200, body: { matched: call.body.ids.length, updated: call.body.ids.length } } : { status: 200, body: { updated: 1 } })

import { createInboxClient } from '../../src/inbox/client'
import { InboxClientOptions } from '../../src/inbox/types'
import { LifecycleHandlers } from '../../src/session'
import { ChannelHub } from './channels'
import { FakeInboxApi } from './inboxApi'

let uidSeq = 0

/** A client over the stateful fake API, with a token source the test can expire. */
export function makeClient(opts: { api?: FakeInboxApi; storage?: StorageAdapter; hub?: ChannelHub; clock?: FakeClock; user?: string | null; extra?: Partial<InboxClientOptions> } = {}) {
  const clock = opts.clock || new FakeClock()
  const server = new FakeServer()
  const api = opts.api || new FakeInboxApi()
  server.handler = api.handler
  const token = { current: 'tok-1', renews: 0 }
  let lifecycle: LifecycleHandlers | null = null
  const warnings: string[] = []
  const ports = clock.ports()
  const client = createInboxClient({
    baseUrl: 'https://api.test',
    projectKey: 'pk_test',
    tokenSource: {
      get: async () => token.current,
      renew: async () => {
        token.renews += 1
        token.current = 'tok-' + (token.renews + 1)
        api.valid.add(token.current)
        return token.current
      },
    },
    user: opts.user === undefined ? 'ana' : opts.user,
    storage: opts.storage,
    broadcast: opts.hub ? opts.hub.factory : undefined,
    fetch: server.fetch,
    clock: { now: ports.now, setTimer: ports.setTimer, clearTimer: ports.clearTimer, random: ports.random, uuid: () => 'u' + String(++uidSeq).padStart(8, '0') },
    lifecycle: (h) => {
      lifecycle = h
      return () => {
        lifecycle = null
      }
    },
    onWarning: (c) => warnings.push(c),
    ...(opts.extra || {}),
  })
  return { client, server, api, clock, token, warnings, lifecycle: () => lifecycle }
}
