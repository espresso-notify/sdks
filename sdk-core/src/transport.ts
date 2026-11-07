import type { Ports, TimerHandle } from './ports'

/** Why the client may need fresh data: a push arrived, the app came back, the screen opened, the user asked, the server said so. */
export type Hint = 'push_received' | 'foreground' | 'reopen' | 'manual' | 'server_event'

/** What the client gives a transport: how to refresh, when it last did, and whether it may ask now. */
export interface TransportHandlers {
  refresh(): Promise<void>
  /** Milliseconds since the epoch of the last successful refresh, or 0. */
  lastRefreshAt(): number
  /** False while the page is hidden or the app is in the background: no request leaves then (INB-18.4). */
  isVisible(): boolean
}

/**
 * How hints turn into refreshes. The default turns the first four; a transport by server-sent events (wave 2) implements the same
 * interface, calling `handlers.refresh` on its own events and delegating the rest, and the client does not change (INB-18.7).
 */
export interface Transport {
  start(handlers: TransportHandlers): void
  stop(): void
  /** Resolves when the refresh the hint caused is done, or at once when it caused none. Never rejects. */
  hint(hint: Hint): Promise<void>
}

export const THROTTLE_MS = 5_000
export const PUSH_DELAY_MAX_MS = 3_000
export const REOPEN_STALE_MS = 60_000

export function createDefaultTransport(ports: Pick<Ports, 'now' | 'setTimer' | 'clearTimer' | 'random'>): Transport {
  let handlers: TransportHandlers | null = null
  let lastRun = -Infinity
  let trailing: { timer: TimerHandle; waiters: Array<() => void> } | null = null
  const delayed: Array<{ timer: TimerHandle; done: () => void }> = []

  function run(): Promise<void> {
    lastRun = ports.now()
    return handlers ? handlers.refresh().catch(() => undefined) : Promise.resolve()
  }

  // At most one refresh in 5 seconds. A hint that changes the content (a push, the server) inside the window earns one more at its end;
  // the others (foreground, reopen, manual) would find the same data and are dropped.
  function count(hint: Hint): Promise<void> {
    if (!handlers) return Promise.resolve()
    if (!handlers.isVisible()) return Promise.resolve()
    if (hint === 'reopen' && handlers.lastRefreshAt() > 0 && ports.now() - handlers.lastRefreshAt() <= REOPEN_STALE_MS) return Promise.resolve()
    const wait = lastRun + THROTTLE_MS - ports.now()
    if (wait <= 0) return run()
    if (hint !== 'push_received' && hint !== 'server_event') return Promise.resolve()
    if (trailing) return new Promise((resolve) => trailing!.waiters.push(resolve))
    return new Promise((resolve) => {
      const pending = { timer: ports.setTimer(() => {
        trailing = null
        void run().then(() => pending.waiters.forEach((w) => w()))
      }, wait), waiters: [resolve] as Array<() => void> }
      trailing = pending
    })
  }

  return {
    start(next) {
      handlers = next
    },
    stop() {
      handlers = null
      if (trailing) {
        ports.clearTimer(trailing.timer)
        trailing.waiters.forEach((w) => w())
        trailing = null
      }
      delayed.splice(0).forEach((d) => {
        ports.clearTimer(d.timer)
        d.done()
      })
    },
    hint(hint) {
      if (hint !== 'push_received') return count(hint)
      // The push is told by many devices at once: a random wait of 0 to 3 seconds spreads the requests.
      return new Promise((resolve) => {
        const entry = {
          timer: ports.setTimer(() => {
            delayed.splice(delayed.indexOf(entry), 1)
            void count(hint).then(resolve)
          }, Math.floor(ports.random() * PUSH_DELAY_MAX_MS)),
          done: resolve,
        }
        delayed.push(entry)
      })
    },
  }
}
