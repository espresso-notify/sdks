// feature: inbox.api
// The contract fixture of the inbox (INB-20, design.md "Corpos da API"): a fake server written from the contract alone, and one scenario that every SDK runs.
//
// The server does not use the core or any SDK. It checks each request against the contract (the route and its method, the header of the identity token, the
// query, the body, the sizes) and records what is wrong in `violations`, so a client that sends a field the contract does not have, or puts the token in a URL,
// fails the scenario even when it works against a lenient server. It answers with the bodies and the errors of the contract.
//
// Each SDK test hands `defineInboxScenario` an adapter that starts its own client against the server (the web client in a fake browser, the React Native
// client with a fake transport) and the same cases run on both. The screen packages of the next phases use the same server.
import type { FakeReply, RecordedCall } from './helpers/fakes'

type Row = Record<string, any>

const STATES = ['active', 'unseen', 'unread', 'read', 'archived']
const SEVERITIES = ['none', 'low', 'medium', 'high']
const ACTIONS = ['seen', 'read', 'unread', 'archive', 'unarchive', 'delete', 'click']
const BULK_ACTIONS = ['seen_all', 'read_all', 'archive_all', 'archive_read', 'delete_all']
const MAX_BODY_BYTES = 8 * 1024
const MAX_IDS = 100
const MAX_FILTERS = 10

/** A message as the API sends it (`GET /v1/inbox/messages`). */
export function contractMessage(n: number, extra: Row = {}): Row {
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

export interface ContractServer {
  /** Answers one request of a client. */
  handler(call: RecordedCall): FakeReply
  /** Every request the server received, in order. */
  calls: RecordedCall[]
  /** Everything a request did that the contract does not allow. Empty when the client keeps to the contract. */
  violations: string[]
  /** The messages the server holds; a test reads what a call changed here. */
  rows: Row[]
  /** The calls to the inbox routes only. */
  inboxCalls(): RecordedCall[]
  /** A token the server accepts. Each call gives a new one. */
  issueToken(): string
  /** Makes every token issued so far expired: the next request with one answers 401 `identity_token_expired`. */
  expireTokens(): void
  /** The next requests answer 403 with this `code` (`inbox_disabled`, `origin_not_allowed`) until `null`. */
  refuse(code: string | null): void
  /** Adds a message at the top of the list, as a send to the user would. */
  receive(extra?: Row): Row
}

function bytes(body: unknown): number {
  return body === undefined ? 0 : JSON.stringify(body).length
}

export function createContractServer(options: { count?: number } = {}): ContractServer {
  const rows: Row[] = Array.from({ length: options.count ?? 5 }, (_, i) => contractMessage(i + 1))
  const calls: RecordedCall[] = []
  const violations: string[] = []
  const live = new Set<string>()
  const expired = new Set<string>()
  let issued = 0
  let refusal: string | null = null
  let nextId = (options.count ?? 5) + 1

  const bad = (call: RecordedCall, why: string): FakeReply => {
    violations.push(`${call.method} ${call.path}: ${why}`)
    return { status: 400, body: { error: 'invalid request', code: 'invalid_request', fields: [why] } }
  }
  const shown = (r: Row) => !r.deleted
  const inState = (r: Row, state: string): boolean => {
    if (!shown(r)) return false
    if (state === 'archived') return !!r.archived
    if (r.archived) return false
    return state === 'unseen' ? !r.seen : state === 'unread' ? !r.read : state === 'read' ? !!r.read : true
  }
  const matches = (r: Row, f: { category?: string[]; severity?: string[] }): boolean => (!f.category || f.category.includes(r.category)) && (!f.severity || f.severity.includes(r.severity))
  const apply = (action: string, r: Row): void => {
    const now = '2026-11-04T12:00:01Z'
    if (action === 'seen' || action === 'seen_all') Object.assign(r, { seen: true, seen_at: r.seen_at || now })
    if (action === 'read' || action === 'read_all') Object.assign(r, { seen: true, read: true, seen_at: r.seen_at || now, read_at: r.read_at || now })
    if (action === 'unread') Object.assign(r, { read: false, read_at: null })
    if (action === 'archive' || action === 'archive_all' || action === 'archive_read') r.archived = true
    if (action === 'unarchive') r.archived = false
    if (action === 'delete' || action === 'delete_all') r.deleted = true
    if (action === 'click') Object.assign(r, { clicked: true, clicked_at: now, seen: true, read: true })
  }
  const filterOf = (call: RecordedCall, raw: any, where: string): { category?: string[]; severity?: string[] } | FakeReply => {
    if (raw === undefined) return {}
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return bad(call, `${where} must be an object`)
    for (const key of Object.keys(raw)) if (!['category', 'severity', 'state', 'name'].includes(key)) return bad(call, `${where} has the field ${key}, which the contract does not have`)
    if (raw.category !== undefined && !(Array.isArray(raw.category) && raw.category.every((c: unknown) => typeof c === 'string'))) return bad(call, `${where}.category must be a list of strings`)
    if (raw.severity !== undefined && !(Array.isArray(raw.severity) && raw.severity.every((s: unknown) => SEVERITIES.includes(s as string)))) return bad(call, `${where}.severity must be a list of severities`)
    return { category: raw.category, severity: raw.severity }
  }

  function handler(call: RecordedCall): FakeReply {
    calls.push(call)
    if (!call.path.startsWith('/v1/inbox/')) return { status: 404, body: { error: 'not found', code: 'not_found' } }
    const token = call.headers['X-Identity-Token']
    if (token && call.url.includes(token)) violations.push(`${call.method} ${call.path}: the identity token is in the URL`)
    if (call.body !== undefined && token && JSON.stringify(call.body).includes(token)) violations.push(`${call.method} ${call.path}: the identity token is in the body`)
    if (bytes(call.body) > MAX_BODY_BYTES) return { status: 413, body: { error: 'too large', code: 'payload_too_large' } }
    if (refusal) return { status: 403, body: { error: refusal, code: refusal } }
    if (!token) return { status: 403, body: { error: 'identity verification failed', code: 'identity_verification_failed' } }
    if (expired.has(token)) return { status: 401, body: { error: 'identity token expired', code: 'identity_token_expired' } }
    if (!live.has(token)) return { status: 403, body: { error: 'identity verification failed', code: 'identity_verification_failed' } }

    const route = `${call.method} ${call.path}`
    if (route === 'GET /v1/inbox/config') {
      return { status: 200, body: { badge: 'unseen', page_size: 20, retention_days: 30, max_tabs: 5, features: { realtime: false, actions: false, pin: false }, tabs: [{ id: 't1', names: { en: 'All', pt: 'Todas', es: 'Todas' }, filter: { state: 'active' } }], appearance: null } }
    }
    if (route === 'GET /v1/inbox/messages') {
      const q = call.query
      for (const key of Object.keys(q)) if (!['limit', 'cursor', 'state', 'category', 'severity'].includes(key)) return bad(call, `the query has ${key}, which the contract does not have`)
      const limit = Number(q.limit)
      if (!(Number.isInteger(limit) && limit >= 1 && limit <= 100)) return bad(call, 'limit must be an integer from 1 to 100')
      const state = q.state || 'active'
      if (!STATES.includes(state)) return bad(call, 'state is not one of the states of the contract')
      const severity = q.severity ? q.severity.split(',') : undefined
      if (severity && !severity.every((s) => SEVERITIES.includes(s))) return bad(call, 'severity is not a list of severities')
      const start = q.cursor ? Number(q.cursor) : 0
      if (!Number.isInteger(start) || start < 0) return { status: 400, body: { error: 'invalid cursor', code: 'invalid_cursor' } }
      const list = rows.filter((r) => inState(r, state) && matches(r, { category: q.category ? q.category.split(',') : undefined, severity }))
      const items = list.slice(start, start + limit).map(({ deleted, ...r }) => r)
      return { status: 200, body: { items, next_cursor: start + limit < list.length ? String(start + limit) : null } }
    }
    if (route === 'GET /v1/inbox/summary') {
      if (Object.keys(call.query).length) return bad(call, 'the summary takes no query')
      const active = rows.filter((r) => inState(r, 'active'))
      const body = { unseen: active.filter((r) => !r.seen).length, unread: active.filter((r) => !r.read).length, capped: false }
      const etag = `"${body.unseen}-${body.unread}"`
      return call.headers['If-None-Match'] === etag ? { status: 304 } : { status: 200, body, headers: { ETag: etag } }
    }
    if (route === 'POST /v1/inbox/counts') {
      const b = call.body
      if (!b || typeof b !== 'object' || Object.keys(b).some((k) => k !== 'filters')) return bad(call, 'the body is { filters }')
      if (!Array.isArray(b.filters) || b.filters.length < 1 || b.filters.length > MAX_FILTERS) return bad(call, `filters is a list of 1 to ${MAX_FILTERS}`)
      const counts: Row = {}
      for (const f of b.filters) {
        if (typeof f.name !== 'string' || !f.name) return bad(call, 'each filter has a name')
        const state = f.state || 'active'
        if (!STATES.includes(state)) return bad(call, 'state is not one of the states of the contract')
        const parsed = filterOf(call, f, 'filter')
        if ('status' in parsed) return parsed
        const list = rows.filter((r) => inState(r, state) && matches(r, parsed))
        counts[f.name] = { unseen: list.filter((r) => !r.seen).length, unread: list.filter((r) => !r.read).length, total: list.length }
      }
      return { status: 200, body: { counts, capped: false } }
    }
    if (route === 'POST /v1/inbox/messages/actions') {
      const b = call.body
      if (!b || typeof b !== 'object' || Object.keys(b).some((k) => !['action', 'ids'].includes(k))) return bad(call, 'the body is { action, ids }')
      if (!ACTIONS.includes(b.action)) return bad(call, 'action is not one of the actions of the contract')
      if (!Array.isArray(b.ids) || b.ids.length < 1 || b.ids.length > MAX_IDS || b.ids.some((i: unknown) => typeof i !== 'string')) return bad(call, `ids is a list of 1 to ${MAX_IDS} strings`)
      const hit = rows.filter((r) => shown(r) && b.ids.includes(r.id))
      if (!hit.length) return { status: 404, body: { error: 'message not found', code: 'message_not_found' } }
      hit.forEach((r) => apply(b.action, r))
      return { status: 200, body: { matched: hit.length, updated: hit.length } }
    }
    if (route === 'POST /v1/inbox/messages/bulk') {
      const b = call.body
      if (!b || typeof b !== 'object' || Object.keys(b).some((k) => !['action', 'filter', 'confirm'].includes(k))) return bad(call, 'the body is { action, filter?, confirm? }')
      if (!BULK_ACTIONS.includes(b.action)) return bad(call, 'action is not one of the bulk actions of the contract')
      if (b.confirm !== undefined && typeof b.confirm !== 'boolean') return bad(call, 'confirm is a boolean')
      if (b.action === 'delete_all' && b.confirm !== true) return { status: 400, body: { error: 'confirmation required', code: 'invalid_request', fields: ['confirm'] } }
      const f = filterOf(call, b.filter, 'filter')
      if ('status' in f) return f
      const hit = rows.filter((r) => inState(r, 'active') && matches(r, f) && (b.action !== 'archive_read' || r.read))
      hit.forEach((r) => apply(b.action, r))
      // archive_read and archive_all list the messages they archived, at most 500 (INB-08.10); the other bulk actions answer { updated } alone.
      if (b.action === 'archive_all' || b.action === 'archive_read') return { status: 200, body: { updated: hit.length, ids: hit.map((r) => r.id).slice(-500) } }
      return { status: 200, body: { updated: hit.length } }
    }
    return { status: 404, body: { error: 'not found', code: 'not_found' } }
  }

  return {
    handler,
    calls,
    violations,
    rows,
    inboxCalls: () => calls.filter((c) => c.path.startsWith('/v1/inbox/')),
    issueToken() {
      issued += 1
      const token = `contract-token-${issued}`
      live.add(token)
      return token
    },
    expireTokens() {
      live.forEach((t) => expired.add(t))
      live.clear()
    },
    refuse(code) {
      refusal = code
    },
    receive(extra = {}) {
      const row = contractMessage(nextId++, extra)
      rows.unshift(row)
      return row
    },
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// The scenario every SDK runs.

/** The inbox as a screen reads it: the same names on `push.inbox` and `client.inbox`. */
export interface ScenarioInbox {
  refresh(feed?: string, filter?: unknown): Promise<void>
  loadMore(feed?: string): Promise<void>
  summary(): Promise<{ unseen: number; unread: number; capped: boolean }>
  markRead(ids: string | string[]): Promise<void>
  markAllRead(filter?: unknown): Promise<void>
  getConfig(): Promise<{ badge: string; pageSize: number }>
  getSnapshot(): { feeds: Record<string, { items: ReadonlyArray<{ id: string; read: boolean }> }>; unread: number; unseen: number; badge: number }
}

export interface ScenarioApp {
  inbox: ScenarioInbox
  /** Identifies `user` with the proof the server will accept: the token comes from the identity token provider the SDK was given. */
  signIn(user: string): Promise<void>
  /** The logout of the SDK. */
  signOut(): Promise<void>
  /** Tears the client down. */
  stop(): void
}

export interface ScenarioHarness {
  /** Starts the client of an SDK against `server`; `provider` is its identity token provider. */
  start(server: ContractServer, provider: (externalId: string) => Promise<string>): Promise<ScenarioApp>
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function failure(call: Promise<unknown>): Promise<any> {
  try {
    await call
  } catch (error) {
    return error
  }
  throw new Error('the call did not reject')
}

export async function until(cond: () => boolean, ms = 3000): Promise<void> {
  const end = Date.now() + ms
  while (!cond() && Date.now() < end) await sleep(5)
  if (!cond()) throw new Error('condition not reached')
}

/** Registers the shared cases for one SDK. Call it at the top level of a test file, inside the jest environment the SDK needs. */
export function defineInboxScenario(sdk: string, harness: ScenarioHarness): void {
  let server: ContractServer
  let app: ScenarioApp
  let providerCalls: number

  beforeEach(async () => {
    server = createContractServer()
    providerCalls = 0
    app = await harness.start(server, async () => {
      providerCalls += 1
      return server.issueToken()
    })
  })

  afterEach(() => {
    app.stop()
    // Whatever the case did, the client kept to the contract.
    expect(server.violations).toEqual([])
  })

  describe(`the inbox contract on ${sdk}`, () => {
    it('with nobody identified every call rejects with inbox_not_identified and nothing is sent', async () => {
      const error = await failure(app.inbox.refresh())
      expect({ code: error.code, status: error.status }).toEqual({ code: 'inbox_not_identified', status: 0 })
      expect((await failure(app.inbox.summary())).code).toBe('inbox_not_identified')
      expect(server.calls).toEqual([])
    })

    it('identifies, lists the messages newest first and counts them', async () => {
      await app.signIn('user-a')
      await app.inbox.refresh()
      const snapshot = app.inbox.getSnapshot()
      expect(snapshot.feeds.all.items.map((m) => m.id)).toEqual(['m1', 'm2', 'm3', 'm4', 'm5'])
      expect(snapshot.unread).toBe(5)
      expect(snapshot.unseen).toBe(5)
      expect(snapshot.badge).toBe(5)
      expect(await app.inbox.summary()).toEqual({ unseen: 5, unread: 5, capped: false })
      const config = await app.inbox.getConfig()
      expect(config.badge).toBe('unseen')
      expect(config.pageSize).toBe(20)
    })

    it('marking a message read lowers the badge, and the server holds it', async () => {
      await app.signIn('user-a')
      await app.inbox.refresh()
      await app.inbox.markRead('m1')
      expect(app.inbox.getSnapshot().unread).toBe(4)
      expect(app.inbox.getSnapshot().feeds.all.items.find((m) => m.id === 'm1')?.read).toBe(true)
      await until(() => server.rows.find((r) => r.id === 'm1')?.read === true)
      expect(server.rows.filter((r) => r.read).map((r) => r.id)).toEqual(['m1'])
    })

    it('marks everything read in one call', async () => {
      await app.signIn('user-a')
      await app.inbox.refresh()
      await app.inbox.markAllRead()
      expect(app.inbox.getSnapshot().unread).toBe(0)
      await until(() => server.rows.every((r) => r.read))
    })

    it('a token that expired is renewed once and the app does not notice', async () => {
      await app.signIn('user-a')
      await app.inbox.refresh()
      const before = providerCalls
      server.expireTokens()
      await app.inbox.refresh()
      expect(app.inbox.getSnapshot().feeds.all.items.length).toBe(5)
      expect(providerCalls - before).toBe(1)
      const pages = server.inboxCalls().filter((c) => c.path === '/v1/inbox/messages')
      const last = pages.slice(-2)
      expect(last[0].headers['X-Identity-Token']).not.toBe(last[1].headers['X-Identity-Token'])
      // the next calls use the new token without asking again
      await app.inbox.summary()
      expect(providerCalls - before).toBe(1)
    })

    it('a new message that arrives shows after the next refresh', async () => {
      await app.signIn('user-a')
      await app.inbox.refresh()
      server.receive({ title: 'Fresh' })
      await app.inbox.refresh()
      expect(app.inbox.getSnapshot().feeds.all.items.length).toBe(6)
      expect(app.inbox.getSnapshot().unread).toBe(6)
    })

    it('a project with the inbox off answers 403 inbox_disabled: the call rejects with the code and is asked once', async () => {
      await app.signIn('user-a')
      server.refuse('inbox_disabled')
      const error = await failure(app.inbox.refresh())
      expect({ code: error.code, status: error.status }).toEqual({ code: 'inbox_disabled', status: 403 })
      expect(server.inboxCalls().filter((c) => c.path === '/v1/inbox/messages')).toHaveLength(1)
    })

    it('logging out clears the inbox, and the next call is refused without a request', async () => {
      await app.signIn('user-a')
      await app.inbox.refresh()
      await app.signOut()
      expect(app.inbox.getSnapshot().feeds).toEqual({})
      expect(app.inbox.getSnapshot().unread).toBe(0)
      const before = server.calls.length
      expect((await failure(app.inbox.refresh())).code).toBe('inbox_not_identified')
      expect(server.calls.length).toBe(before)
    })

    it('never puts the identity token in a URL or a body, and sends it on every call', async () => {
      await app.signIn('user-a')
      await app.inbox.refresh()
      await app.inbox.markRead('m2')
      await app.inbox.summary()
      const calls = server.inboxCalls()
      expect(calls.length).toBeGreaterThanOrEqual(3)
      expect(calls.every((c) => typeof c.headers['X-Identity-Token'] === 'string' && c.headers['X-Identity-Token'].length > 0)).toBe(true)
    })
  })
}
