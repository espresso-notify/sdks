import { DropBatch, createBatchQueue } from '../batch-queue'
import { CoreError, Http } from '../http'
import type { Ports } from '../ports'
import type { StorageAdapter } from '../storage'
import { INAPP_EVENT_BATCH_MAX, INAPP_EVENT_FLUSH_SECONDS, INAPP_EVENT_FLUSH_SIZE, INAPP_EVENT_QUEUE_MAX } from './constants'
import type { RecordInput } from './scheduler'
import type { OutEvent } from './types'

export const EVENTS_PATH = '/v1/in-app/events'
const EVENTS_KEY = 'events'
const EXPOSURES_KEY = 'exposures'

/** The only fields an event may carry on the wire. Text, variable values and any other field are dropped (IAM-23.4). */
const WIRE_FIELDS: Array<keyof OutEvent> = ['id', 'type', 'campaign_id', 'version', 'at', 'variant', 'grant_id', 'button_id', 'reason']

export interface RejectedEvent {
  id: string
  reason: string
}

export interface InAppEventQueueOptions {
  ports: Ports
  http: Http
  /** Storage of this person's partition (`store.scoped(partition)`): erased with the partition at logout. */
  storage: StorageAdapter
  deviceId: () => string
  deviceSecret?: () => string | undefined
  /** False when the app started with `autoStart: false` or called `setEnabled(false)` without consent. */
  enabled?: boolean
  onRejected?(rejected: RejectedEvent[]): void
  onError?(code: string): void
}

interface Exposure {
  at: number
  version: number
  variant?: string
  grantId?: string
  event: string
  windowMs: number
  converted: boolean
}

export interface InAppEventQueue {
  load(): Promise<void>
  /** Queues an event; ignored while disabled (nothing is kept). */
  record(input: RecordInput): Promise<void>
  /** The app tracked a business event: sends one `conversion` per window for each campaign it concludes (IAM-20.6). */
  trackBusinessEvent(name: string): Promise<void>
  setEnabled(enabled: boolean): void
  flush(): Promise<void>
  /** The network is back. */
  nudge(): Promise<void>
  pending(): OutEvent[]
  size(): number
  clear(): Promise<void>
  stop(): void
}

export function toWire(event: OutEvent): Record<string, unknown> {
  const wire: Record<string, unknown> = {}
  for (const key of WIRE_FIELDS) if (event[key] !== undefined) wire[key] = event[key]
  return wire
}

export function createInAppEventQueue(opts: InAppEventQueueOptions): InAppEventQueue {
  const { ports } = opts
  let enabled = opts.enabled !== false
  let exposures: Record<string, Exposure> = {}

  async function saveExposures(): Promise<void> {
    try {
      await opts.storage.set(EXPOSURES_KEY, JSON.stringify(exposures))
    } catch {
      /* in memory only */
    }
  }

  const queue = createBatchQueue<OutEvent>({
    ports,
    storage: opts.storage,
    storageKey: EVENTS_KEY,
    maxBatch: INAPP_EVENT_BATCH_MAX,
    flushSize: INAPP_EVENT_FLUSH_SIZE,
    flushMs: INAPP_EVENT_FLUSH_SECONDS * 1000,
    maxQueue: INAPP_EVENT_QUEUE_MAX,
    async send(items) {
      if (!enabled) throw new Error('disabled')
      const headers: Record<string, string> = { 'X-Device-Id': opts.deviceId() }
      const secret = opts.deviceSecret ? opts.deviceSecret() : undefined
      if (secret) headers['X-In-App-Device-Secret'] = secret
      try {
        const res = await opts.http.request({ method: 'POST', path: EVENTS_PATH, headers, body: { events: items.map(toWire) } })
        const rejected = res.body && Array.isArray(res.body.rejected) ? (res.body.rejected as RejectedEvent[]) : []
        if (rejected.length && opts.onRejected) opts.onRejected(rejected)
      } catch (err) {
        const error = err instanceof CoreError ? err : new CoreError('network_error', 0)
        if (opts.onError) opts.onError(error.code)
        // The server will not take this batch however often it is sent: drop it and go on.
        if (error.status === 400 || error.status === 413) throw new DropBatch()
        throw error
      }
    },
  })

  async function enqueue(event: OutEvent): Promise<void> {
    await queue.add(event)
  }

  return {
    async load() {
      await queue.load()
      try {
        const raw = await opts.storage.get(EXPOSURES_KEY)
        if (raw) exposures = JSON.parse(raw)
      } catch {
        exposures = {}
      }
      if (!enabled) queue.stop()
    },
    async record(input) {
      if (!enabled) return
      const event: OutEvent = {
        id: ports.uuid(),
        type: input.type,
        campaign_id: input.campaignId,
        version: input.version,
        at: new Date(ports.now()).toISOString(),
      }
      if (input.variant) event.variant = input.variant
      if (input.grantId) event.grant_id = input.grantId
      if (input.buttonId) event.button_id = input.buttonId
      if (input.reason) event.reason = input.reason
      await enqueue(event)
      if ((input.type === 'impression' || input.type === 'control_eligible') && input.conversion && input.conversion.event) {
        exposures[input.campaignId] = {
          at: ports.now(),
          version: input.version,
          variant: input.variant || undefined,
          grantId: input.grantId,
          event: input.conversion.event,
          windowMs: Math.max(1, input.conversion.window_hours) * 3_600_000,
          converted: false,
        }
        await saveExposures()
      }
    },
    async trackBusinessEvent(name) {
      if (!enabled) return
      let changed = false
      for (const campaignId of Object.keys(exposures)) {
        const exposure = exposures[campaignId]
        if (exposure.event !== name || exposure.converted || ports.now() - exposure.at > exposure.windowMs) continue
        exposure.converted = true
        changed = true
        const event: OutEvent = { id: ports.uuid(), type: 'conversion', campaign_id: campaignId, version: exposure.version, at: new Date(ports.now()).toISOString() }
        if (exposure.variant) event.variant = exposure.variant
        if (exposure.grantId) event.grant_id = exposure.grantId
        await enqueue(event)
      }
      if (changed) await saveExposures()
    },
    setEnabled(value) {
      enabled = value
      if (!value) queue.stop()
      else void queue.flush()
    },
    async flush() {
      if (enabled) await queue.flush()
    },
    async nudge() {
      if (enabled) await queue.nudge()
    },
    pending: () => queue.pending(),
    size: () => queue.size(),
    async clear() {
      exposures = {}
      await queue.clear()
      try {
        await opts.storage.remove(EXPOSURES_KEY)
      } catch {
        /* nothing to clear */
      }
    },
    stop: () => queue.stop(),
  }
}
