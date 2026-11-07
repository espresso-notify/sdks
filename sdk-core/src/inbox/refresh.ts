import type { Ports } from '../ports'
import type { TransportHandlers } from '../transport'
import type { Feeds } from './feeds'
import type { InboxStore } from './store'
import { InboxError } from './types'

/** The refusals that no retry fixes: the app has to change something first (INB-20.5). */
const BLOCKED = ['inbox_disabled', 'origin_not_allowed']

export interface Refresh extends TransportHandlers {
  /** The whole refresh now, with no throttle: the first page of every feed, the summary and the counts of the tabs. Rejects with the first error. */
  all(): Promise<void>
  /** The code that stopped the hints, or null. */
  blocked(): string | null
  /** Another tab refreshed and told us. */
  markFresh(at: number): void
}

export function createRefresh(deps: {
  ports: Pick<Ports, 'now'>
  store: InboxStore
  feeds: Feeds
  isVisible(): boolean
  /** Only the leader tab refreshes for a hint; the others hear it by the channel. */
  isLeader(): boolean
  alive(): () => boolean
  /** Runs after a refresh succeeded: the cache is written and the other tabs are told. */
  onFresh?(): void
}): Refresh {
  const { store, feeds } = deps
  let lastAt = 0
  let blockedBy: string | null = null

  async function all(): Promise<void> {
    const alive = deps.alive()
    store.setStatusAll('loading')
    const jobs: Array<Promise<unknown>> = store.feedIds().map((id) => feeds.refresh(id))
    jobs.push(feeds.summary())
    // Every request finishes before the verdict, so a late answer never lands after the status says ready.
    const errors = await Promise.all(jobs.map((job) => job.then(() => null, (e: InboxError) => e)))
    const counts = store.countFilters()
    if (counts.length) await feeds.counts(counts).catch(() => undefined)
    if (!alive()) return
    const err = errors.find((e) => e !== null)
    if (err) {
      blockedBy = BLOCKED.indexOf(err.code) >= 0 ? err.code : null
      store.setError(err.code)
      throw err
    }
    blockedBy = null
    lastAt = deps.ports.now()
    store.setError(null)
    store.setStatusAll('ready')
    if (deps.onFresh) deps.onFresh()
  }

  return {
    all,
    blocked: () => blockedBy,
    markFresh: (at) => void (lastAt = Math.max(lastAt, at)),
    lastRefreshAt: () => lastAt,
    isVisible: deps.isVisible,
    async refresh() {
      if (blockedBy || !deps.isVisible() || !deps.isLeader()) return
      await all()
    },
  }
}
