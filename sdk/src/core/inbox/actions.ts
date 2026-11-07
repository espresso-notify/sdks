import { Http } from '../http'
import type { Ports } from '../ports'
import { Entry, EntryQueue, BulkAction, IdAction } from './queue'
import { DropBatch } from '../batch-queue'
import { toInboxError } from './feeds'
import { InboxStore, counted } from './store'
import { InboxBulkFilter, InboxError, InboxMessage } from './types'

export const COALESCE_MS = 250
export const MAX_IDS = 100

type Outcome = 'ok' | 'queued' | InboxError

/** What one action did to the store, kept to undo exactly that if the API refuses it. */
interface Change {
  before: Map<string, InboxMessage>
  after: Map<string, InboxMessage | undefined>
}

const FIELDS: Array<keyof InboxMessage> = ['seen', 'seenAt', 'read', 'readAt', 'clicked', 'clickedAt', 'archived']

function transform(action: IdAction, m: InboxMessage, now: string): InboxMessage | null {
  const seen = { seen: true, seenAt: m.seenAt || now }
  switch (action) {
    case 'seen':
      return m.seen ? m : { ...m, ...seen }
    case 'read':
      return m.read && m.seen ? m : { ...m, ...seen, read: true, readAt: m.readAt || now }
    case 'unread':
      return { ...m, read: false, readAt: null }
    case 'archive':
      return { ...m, archived: true }
    case 'unarchive':
      return { ...m, archived: false }
    case 'click':
      return { ...m, ...seen, read: true, readAt: m.readAt || now, clicked: true, clickedAt: m.clickedAt || now }
    default:
      return null
  }
}

const BULK_ACTION: Record<BulkAction, IdAction> = { seen_all: 'seen', read_all: 'read', archive_all: 'archive', archive_read: 'archive', delete_all: 'delete' }

export interface Actions {
  ids(action: IdAction, ids: string | string[]): Promise<void>
  bulk(action: BulkAction, filter?: InboxBulkFilter, confirm?: boolean): Promise<void>
  /** The queue's sender: one request for one entry. */
  send(entry: Entry): Promise<void>
  /** Applies what another tab did, with no request. */
  applyRemote(entry: Entry): void
  /** Sends what is waiting in the 250 ms window now. */
  flush(): void
  /** Forgets the window and the entries in flight (the user went away). */
  stop(): void
}

interface Call {
  ids: Set<string>
  change: Change
  left: number
  error: InboxError | null
  done: boolean
  resolve(): void
  reject(e: InboxError): void
}

export function createActions(deps: {
  http: Http
  store: InboxStore
  ports: Ports
  queue(): EntryQueue
  /** Called after a request is settled, so the host can write the cache and tell the other tabs. */
  onSettled?(entry: Entry, outcome: Outcome): void
  /** Called when an entry goes to the queue, so the host can tell the other tabs. */
  onEntry?(entry: Entry): void
  /** Called after a bulk action or a missing message: the numbers are the server's to say. */
  reconcile?(): void
}): Actions {
  const { store, ports } = deps
  const ops = new Map<string, (o: Outcome) => void>()
  // True from a request that failed on the network until one that went through: new entries wait behind the first, so they are answered as queued.
  let offline = false
  const buffers: { seen: { calls: Call[]; ids: Set<string>; timer: unknown } | null; read: { calls: Call[]; ids: Set<string>; timer: unknown } | null } = { seen: null, read: null }

  function apply(action: IdAction, ids: string[]): Change {
    const change: Change = { before: new Map(), after: new Map() }
    const now = new Date(ports.now()).toISOString()
    store.batch(() => {
      for (const id of ids) {
        const m = store.get(id)
        if (!m) continue
        const next = transform(action, m, now)
        store.replace(id, next)
        change.before.set(id, m)
        change.after.set(id, store.get(id))
        store.adjust(store.deltaOf(m, store.get(id)), 1)
      }
    })
    return change
  }

  /**
   * Puts back what the change did to these ids: the fields it set, and only where they still hold the value it gave them. A later change of the
   * same message (a click after a failed archive) stays.
   */
  function revert(change: Change, only?: Set<string>): void {
    store.batch(() => {
      change.before.forEach((before, id) => {
        if (only && !only.has(id)) return
        const made = change.after.get(id)
        const current = store.get(id)
        let next: InboxMessage | undefined
        if (!made) next = current ? undefined : before
        else if (current) {
          const patch: Record<string, unknown> = {}
          FIELDS.forEach((k) => {
            if (current[k] === made[k] && made[k] !== before[k]) patch[k] = before[k]
          })
          next = Object.keys(patch).length ? { ...current, ...patch } : undefined
        }
        if (!next) return
        store.replace(id, next)
        store.adjust(store.deltaOf(current, store.get(id)), 1)
      })
    })
  }

  function localBulk(action: BulkAction, filter?: InboxBulkFilter): Change {
    const f = { state: 'active' as const, ...(filter || {}) }
    const ids = store.all().filter((m) => counted(f, m) && (action !== 'archive_read' || m.read)).map((m) => m.id)
    return apply(BULK_ACTION[action], ids)
  }

  function post(entry: Entry): Promise<unknown> {
    if ('ids' in entry) return deps.http.request({ method: 'POST', path: '/v1/inbox/messages/actions', body: { action: entry.action, ids: entry.ids } })
    const body: Record<string, unknown> = { action: entry.action }
    if (entry.filter && (entry.filter.category || entry.filter.severity)) body.filter = entry.filter
    if (entry.confirm) body.confirm = true
    return deps.http.request({ method: 'POST', path: '/v1/inbox/messages/bulk', body })
  }

  async function send(entry: Entry): Promise<void> {
    const settle = ops.get(entry.id)
    try {
      await post(entry)
    } catch (e) {
      const err = toInboxError(e)
      // The network is down: the entry stays in the queue and the change stays on the screen; the call that asked is answered at once.
      if (err.status === 0) {
        offline = true
        if (settle) settle('queued')
        throw err
      }
      offline = false
      ops.delete(entry.id)
      if (settle) settle(err)
      if (deps.onSettled) deps.onSettled(entry, err)
      throw new DropBatch()
    }
    offline = false
    ops.delete(entry.id)
    if (settle) settle('ok')
    if (!('ids' in entry) && deps.reconcile) deps.reconcile()
    if (deps.onSettled) deps.onSettled(entry, 'ok')
  }

  /** A message the API says is gone leaves the screen, and the numbers are asked again. */
  function gone(entry: Entry): void {
    if ('ids' in entry) entry.ids.forEach((id) => store.replace(id, null))
    if (deps.reconcile) deps.reconcile()
  }

  function enqueue(entry: Entry): void {
    if (deps.onEntry) deps.onEntry(entry)
    void deps.queue().add(entry).then(() => {
      if (offline && ops.has(entry.id)) ops.get(entry.id)!('queued')
    })
  }

  function track(entry: Entry, change: Change, only?: Set<string>): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      let done = false
      ops.set(entry.id, (o) => {
        if (o instanceof InboxError) {
          revert(change, only)
          if (o.status === 404 && o.code === 'message_not_found') gone(entry)
        }
        if (done) return
        done = true
        if (o instanceof InboxError) reject(o)
        else resolve()
      })
      enqueue(entry)
    })
  }

  const unique = (ids: string | string[]): string[] => Array.from(new Set(typeof ids === 'string' ? [ids] : ids))

  function chunks(ids: string[]): string[][] {
    const out: string[][] = []
    for (let i = 0; i < ids.length; i += MAX_IDS) out.push(ids.slice(i, i + MAX_IDS))
    return out
  }

  function flushBuffer(action: 'seen' | 'read'): void {
    const buf = buffers[action]
    buffers[action] = null
    if (!buf) return
    ports.clearTimer(buf.timer)
    const parts = chunks(Array.from(buf.ids))
    buf.calls.forEach((call) => (call.left = parts.filter((part) => part.some((id) => call.ids.has(id))).length))
    parts.forEach((part) => {
      const entry: Entry = { id: ports.uuid(), action, ids: part }
      const set = new Set(part)
      let first = true
      ops.set(entry.id, (o) => {
        const failed = o instanceof InboxError
        if (failed) {
          buf.calls.forEach((call) => revert(call.change, set))
          if (o.status === 404 && o.code === 'message_not_found') gone(entry)
        }
        // A chunk answers its calls once: 'queued' and then 'ok' must not count twice.
        if (!first) return
        first = false
        buf.calls.forEach((call) => {
          if (call.done || !part.some((id) => call.ids.has(id))) return
          if (failed) call.error = call.error || o
          call.left -= 1
          if (call.left <= 0) {
            call.done = true
            if (call.error) call.reject(call.error)
            else call.resolve()
          }
        })
      })
      enqueue(entry)
    })
  }

  function coalesce(action: 'seen' | 'read', ids: string[]): Promise<void> {
    // What the screen already shows as done needs no request.
    const todo = ids.filter((id) => {
      const m = store.get(id)
      return !m || (action === 'seen' ? !m.seen : !m.read || !m.seen)
    })
    if (!todo.length) return Promise.resolve()
    const change = apply(action, todo)
    return new Promise<void>((resolve, reject) => {
      const buf = buffers[action] || (buffers[action] = { calls: [], ids: new Set(), timer: ports.setTimer(() => flushBuffer(action), COALESCE_MS) })
      buf.calls.push({ ids: new Set(todo), change, left: 0, error: null, done: false, resolve, reject })
      todo.forEach((id) => buf.ids.add(id))
      if (buf.ids.size >= MAX_IDS) flushBuffer(action)
    })
  }

  return {
    ids(action, ids) {
      const list = unique(ids)
      if (!list.length) return Promise.resolve()
      if (action === 'seen' || action === 'read') return coalesce(action, list)
      const change = apply(action, list)
      return Promise.all(chunks(list).map((part) => track({ id: ports.uuid(), action, ids: part }, change, new Set(part)))).then(() => undefined)
    },
    bulk(action, filter, confirm) {
      if (action === 'delete_all' && confirm !== true) return Promise.reject(new InboxError('confirmation_required', 0))
      const entry: Entry = { id: ports.uuid(), action, filter, confirm: confirm === true ? true : undefined }
      return track(entry, localBulk(action, filter))
    },
    send,
    applyRemote(entry) {
      if ('ids' in entry) apply(entry.action, entry.ids)
      else localBulk(entry.action, entry.filter)
    },
    flush() {
      flushBuffer('seen')
      flushBuffer('read')
    },
    stop() {
      for (const action of ['seen', 'read'] as const) {
        const buf = buffers[action]
        if (buf) ports.clearTimer(buf.timer)
        buffers[action] = null
      }
      ops.clear()
    },
  }
}
