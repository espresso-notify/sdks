import { backoffDelayMs } from './backoff'
import type { Ports, TimerHandle } from './ports'
import { StorageAdapter, createMemoryStorage } from './storage'

/** Thrown by `send` when the server refused the whole batch for good (a 4xx that a retry cannot fix): the batch is dropped, not retried. */
export class DropBatch extends Error {
  constructor() {
    super('drop_batch')
    this.name = 'DropBatch'
  }
}

export interface BatchQueueOptions<T extends { id: string }> {
  ports: Ports
  storage?: StorageAdapter
  storageKey: string
  /** Items per request (100). */
  maxBatch: number
  /** A queue this long is sent at once (20). */
  flushSize: number
  /** A queued item waits this long at most before the send (30 s). */
  flushMs: number
  /** The queue keeps this many items; the oldest go first (500). */
  maxQueue: number
  /**
   * Sends one batch. Resolve when the server took it (items it rejected are the caller's to count), throw to retry with backoff, throw
   * `DropBatch` to discard the batch for good.
   */
  send(items: T[]): Promise<void>
  onDropped?(items: T[], reason: 'refused' | 'overflow'): void
}

/**
 * A generic queue of items with an idempotent `id`: joins by size and time, retries with exponential backoff, keeps itself in the storage
 * adapter so a restart sends what was left, and never holds an id twice (INB-19.2, IAM-11, IAM-12.3).
 */
export interface BatchQueue<T extends { id: string }> {
  load(): Promise<void>
  add(item: T): Promise<void>
  /** Sends now, batch after batch, until the queue is empty or a batch fails. Safe to call while a send is running. */
  flush(): Promise<void>
  /** Called when the network returns: forgets the backoff and sends now. */
  nudge(): Promise<void>
  pending(): T[]
  size(): number
  /** Empties the queue and the storage. */
  clear(): Promise<void>
  /** Stops the timers; the items stay in the storage. */
  stop(): void
}

export function createBatchQueue<T extends { id: string }>(opts: BatchQueueOptions<T>): BatchQueue<T> {
  const storage = opts.storage || createMemoryStorage()
  let items: T[] = []
  let timer: TimerHandle | null = null
  let retryTimer: TimerHandle | null = null
  let attempt = 0
  let running: Promise<void> | null = null
  let stopped = false

  async function persist(): Promise<void> {
    try {
      await storage.set(opts.storageKey, JSON.stringify(items))
    } catch {
      /* the in-memory queue keeps working */
    }
  }

  function clearTimers(): void {
    if (timer !== null) opts.ports.clearTimer(timer)
    if (retryTimer !== null) opts.ports.clearTimer(retryTimer)
    timer = null
    retryTimer = null
  }

  function schedule(): void {
    if (stopped || timer !== null || retryTimer !== null || items.length === 0) return
    timer = opts.ports.setTimer(() => {
      timer = null
      void flush()
    }, opts.flushMs)
  }

  async function runFlush(): Promise<void> {
    if (timer !== null) {
      opts.ports.clearTimer(timer)
      timer = null
    }
    while (items.length > 0 && !stopped) {
      const batch = items.slice(0, opts.maxBatch)
      try {
        await opts.send(batch)
      } catch (err) {
        if (err instanceof DropBatch) {
          removeIds(batch)
          await persist()
          if (opts.onDropped) opts.onDropped(batch, 'refused')
          attempt = 0
          continue
        }
        attempt += 1
        if (retryTimer !== null) opts.ports.clearTimer(retryTimer)
        retryTimer = opts.ports.setTimer(() => {
          retryTimer = null
          void flush()
        }, backoffDelayMs(attempt, opts.ports))
        return
      }
      attempt = 0
      removeIds(batch)
      await persist()
    }
  }

  function removeIds(batch: T[]): void {
    const gone = new Set(batch.map((item) => item.id))
    items = items.filter((item) => !gone.has(item.id))
  }

  function flush(): Promise<void> {
    stopped = false // an explicit flush after stop() sends again
    if (running) return running
    running = runFlush().finally(() => {
      running = null
      schedule()
    })
    return running
  }

  return {
    async load() {
      stopped = false
      let raw: string | null = null
      try {
        raw = await storage.get(opts.storageKey)
      } catch {
        raw = null
      }
      if (!raw) return
      try {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) {
          const seen = new Set(items.map((item) => item.id))
          for (const item of parsed) if (item && typeof item.id === 'string' && !seen.has(item.id)) items.push(item)
        }
      } catch {
        /* a damaged record is the same as an empty one */
      }
      schedule()
    },
    async add(item) {
      stopped = false
      if (items.some((existing) => existing.id === item.id)) return
      items.push(item)
      if (items.length > opts.maxQueue) {
        const dropped = items.splice(0, items.length - opts.maxQueue)
        if (opts.onDropped) opts.onDropped(dropped, 'overflow')
      }
      await persist()
      if (items.length >= opts.flushSize && retryTimer === null) void flush()
      else schedule()
    },
    flush,
    async nudge() {
      attempt = 0
      if (retryTimer !== null) {
        opts.ports.clearTimer(retryTimer)
        retryTimer = null
      }
      await flush()
    },
    pending: () => items.slice(),
    size: () => items.length,
    async clear() {
      items = []
      clearTimers()
      attempt = 0
      try {
        await storage.remove(opts.storageKey)
      } catch {
        /* nothing to clear */
      }
    },
    stop() {
      stopped = true
      clearTimers()
    },
  }
}
