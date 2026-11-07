import { DropBatch, createBatchQueue } from '../batch-queue'
import type { Ports } from '../ports'
import type { StorageAdapter } from '../storage'
import type { InboxBulkFilter } from './types'

export type IdAction = 'seen' | 'read' | 'unread' | 'archive' | 'unarchive' | 'delete' | 'click'
export type BulkAction = 'seen_all' | 'read_all' | 'archive_all' | 'archive_read' | 'delete_all'

/** One request the user asked for. It carries ids and a filter, never a token or a text of a message. */
export type Entry = { id: string; action: IdAction; ids: string[] } | { id: string; action: BulkAction; filter?: InboxBulkFilter; confirm?: boolean }

export const QUEUE_MAX = 50
export const QUEUE_KEY = 'queue'

export interface EntryQueue {
  load(): Promise<void>
  add(entry: Entry): Promise<void>
  nudge(): Promise<void>
  pending(): Entry[]
  clear(): Promise<void>
  stop(): void
}

/**
 * The entries wait here, in order, until the API takes them: the generic batch queue with one entry per request and 50 at most, kept in the
 * storage adapter so a restart sends what was left (INB-19.2). `send` throws to try again later (the network), or `DropBatch` to drop an entry the
 * API refused for good. The oldest entry goes when the 51st arrives.
 */
export function createEntryQueue(opts: {
  ports: Ports
  storage?: StorageAdapter
  send(entry: Entry): Promise<void>
  onOverflow?(dropped: Entry[]): void
}): EntryQueue {
  const queue = createBatchQueue<Entry>({
    ports: opts.ports,
    storage: opts.storage,
    storageKey: QUEUE_KEY,
    maxBatch: 1,
    flushSize: 1,
    flushMs: 1000,
    maxQueue: QUEUE_MAX,
    send: (items) => opts.send(items[0]),
    onDropped: (items, reason) => {
      if (reason === 'overflow' && opts.onOverflow) opts.onOverflow(items)
    },
  })
  return queue
}

export { DropBatch }
