import { RecordedCall, FakeReply } from './fakes'
import { wire } from './inbox'

type Row = Record<string, any>

/** A stateful fake of the six routes of /v1/inbox with the contract of the design: the state lives here, so a test can read what the server holds. */
export class FakeInboxApi {
  rows: Row[]
  valid = new Set<string>(['tok-1'])
  tabs = [{ id: 't1', names: { en: 'All', pt: 'Todas', es: 'Todas' }, filter: { state: 'active' } }]
  disabled: string | null = null
  constructor(count = 5, extra: (n: number) => Row = () => ({})) {
    this.rows = Array.from({ length: count }, (_, i) => ({ ...wire(i + 1, extra(i + 1)) }))
  }

  private active = (r: Row) => !r.deleted && !r.archived
  private inState(r: Row, state: string): boolean {
    if (r.deleted) return false
    if (state === 'archived') return !!r.archived
    if (r.archived) return false
    return state === 'unseen' ? !r.seen : state === 'unread' ? !r.read : state === 'read' ? !!r.read : true
  }
  private tags(r: Row, f: { category?: string[]; severity?: string[] }): boolean {
    return (!f.category || f.category.includes(r.category)) && (!f.severity || f.severity.includes(r.severity))
  }

  handler = (call: RecordedCall): FakeReply => {
    if (this.disabled) return { status: 403, body: { error: 'x', code: this.disabled } }
    if (!this.valid.has(call.headers['X-Identity-Token'])) return { status: 401, body: { error: 'x', code: 'identity_token_expired' } }
    if (call.method === 'GET' && call.path === '/v1/inbox/config') {
      return { status: 200, body: { badge: 'unseen', page_size: 20, retention_days: 30, max_tabs: 5, features: { realtime: false, actions: false, pin: false }, tabs: this.tabs, appearance: null } }
    }
    if (call.method === 'GET' && call.path === '/v1/inbox/messages') {
      const limit = Number(call.query.limit)
      const start = call.query.cursor ? Number(call.query.cursor) : 0
      const f = { category: call.query.category ? call.query.category.split(',') : undefined, severity: call.query.severity ? call.query.severity.split(',') : undefined }
      const rows = this.rows.filter((r) => this.inState(r, call.query.state) && this.tags(r, f))
      const items = rows.slice(start, start + limit).map(({ deleted, ...r }) => r)
      return { status: 200, body: { items, next_cursor: start + limit < rows.length ? String(start + limit) : null } }
    }
    if (call.method === 'GET' && call.path === '/v1/inbox/summary') {
      const act = this.rows.filter(this.active)
      const body = { unseen: act.filter((r) => !r.seen).length, unread: act.filter((r) => !r.read).length, capped: false }
      const etag = `"${body.unseen}-${body.unread}"`
      return call.headers['If-None-Match'] === etag ? { status: 304 } : { status: 200, body, headers: { ETag: etag } }
    }
    if (call.method === 'POST' && call.path === '/v1/inbox/counts') {
      const counts: Record<string, any> = {}
      for (const f of call.body.filters) {
        const rows = this.rows.filter((r) => this.inState(r, f.state || 'active') && this.tags(r, f))
        counts[f.name] = { unseen: rows.filter((r) => !r.seen).length, unread: rows.filter((r) => !r.read).length, total: rows.length }
      }
      return { status: 200, body: { counts, capped: false } }
    }
    if (call.method === 'POST' && call.path === '/v1/inbox/messages/actions') {
      const rows = this.rows.filter((r) => !r.deleted && call.body.ids.includes(r.id))
      if (!rows.length) return { status: 404, body: { error: 'x', code: 'message_not_found' } }
      rows.forEach((r) => this.apply(call.body.action, r))
      return { status: 200, body: { matched: rows.length, updated: rows.length } }
    }
    if (call.method === 'POST' && call.path === '/v1/inbox/messages/bulk') {
      const f = call.body.filter || {}
      const map: Record<string, string> = { seen_all: 'seen', read_all: 'read', archive_all: 'archive', archive_read: 'archive', delete_all: 'delete' }
      if (call.body.action === 'delete_all' && call.body.confirm !== true) return { status: 400, body: { error: 'x', code: 'invalid_request' } }
      const rows = this.rows.filter((r) => this.active(r) && this.tags(r, f) && (call.body.action !== 'archive_read' || r.read))
      rows.forEach((r) => this.apply(map[call.body.action], r))
      if (call.body.action === 'archive_all' || call.body.action === 'archive_read') return { status: 200, body: { updated: rows.length, ids: rows.map((r) => r.id).slice(-500) } }
      return { status: 200, body: { updated: rows.length } }
    }
    return { status: 404, body: { error: 'x', code: 'not_found' } }
  }

  private apply(action: string, r: Row): void {
    const now = '2026-11-04T12:00:01Z'
    if (action === 'seen') r.seen = true
    if (action === 'read') Object.assign(r, { read: true, seen: true })
    if (action === 'unread') r.read = false
    if (action === 'archive') r.archived = true
    if (action === 'unarchive') r.archived = false
    if (action === 'delete') r.deleted = true
    if (action === 'click') Object.assign(r, { clicked: true, read: true, seen: true, clicked_at: now })
  }
}
