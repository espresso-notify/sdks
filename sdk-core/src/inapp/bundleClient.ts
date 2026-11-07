import { backoffDelayMs } from '../backoff'
import { CoreError, Http } from '../http'
import type { Ports } from '../ports'
import { INAPP_DEFAULT_MIN_INTERVAL_SECONDS, INAPP_FOREGROUND_RESYNC_MINUTES, INAPP_SYNC_MIN_SECONDS } from './constants'
import type { Bundle, BundleItem, GrantItem, Platform, Priority } from './types'

export const BUNDLE_PATH = '/v1/in-app/bundle'
export const DEFAULT_RATE_LIMIT_WAIT_SECONDS = 60

export interface BundleClientOptions {
  http: Http
  ports: Ports
  /** The id the server issued for this install; it goes in `X-Device-Id`, never in the URL. */
  deviceId: () => string
  /** The secret issued once at registration, sent as `X-In-App-Device-Secret` so the bundle carries the grants bound to this device. */
  deviceSecret?: () => string | undefined
  facts: () => { platform: Platform; appVersion?: string; locale?: string }
  /** Every failure that is not a 304, with its code (the app sees it as the `error` event). */
  onError?: (code: string) => void
}

export type SyncResult =
  | { kind: 'updated'; bundle: Bundle; etag: string | null }
  | { kind: 'not_modified' }
  | { kind: 'skipped'; until: number }
  | { kind: 'failed'; code: string; status: number; until: number }

export interface BundleClient {
  /** Asks the server for the bundle with `If-None-Match`. `force` skips the 60 s spacing of automatic calls, never a Retry-After or a backoff. */
  sync(opts?: { force?: boolean }): Promise<SyncResult>
  /** A foreground syncs only when the last good sync is 15 minutes old or more. */
  syncOnForeground(): Promise<SyncResult>
  etag(): string | null
  /** Seeds the validator from the cache so the first call after a restart can be a 304. */
  restore(etag: string | null): void
  /** Milliseconds to add to the device clock to get the server clock, from `server_time` of the last bundle. */
  serverOffsetMs(): number
  serverNow(): number
  /** The device must not call before this instant (rate limit or backoff); 0 when free. */
  blockedUntil(): number
  reset(): void
}

const PRIORITIES: Priority[] = ['critical', 'high', 'normal', 'low']

function asArray<T>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]) : []
}

function normalizeItem(raw: any): BundleItem {
  const priority: Priority = PRIORITIES.includes(raw?.priority) ? raw.priority : raw?.controls?.priority && PRIORITIES.includes(raw.controls.priority) ? raw.controls.priority : 'normal'
  return {
    id: String(raw?.id ?? ''),
    version: Number(raw?.version ?? 0),
    content_hash: String(raw?.content_hash ?? ''),
    content_url: String(raw?.content_url ?? ''),
    asset_urls: asArray<string>(raw?.asset_urls),
    assets: raw?.assets && typeof raw.assets === 'object' ? raw.assets : {},
    kit: raw?.kit && typeof raw.kit === 'object' ? raw.kit : {},
    triggers: asArray(raw?.triggers),
    targeting: raw?.targeting && typeof raw.targeting === 'object' ? raw.targeting : {},
    controls: raw?.controls && typeof raw.controls === 'object' ? raw.controls : {},
    priority,
    variant: typeof raw?.variant === 'string' ? raw.variant : '',
    control: raw?.control === true,
    state: raw?.state && typeof raw.state === 'object' ? raw.state : null,
    conversion: raw?.conversion && typeof raw.conversion === 'object' ? raw.conversion : null,
  }
}

/** Reads the body of a 200 and gives every field a safe default. A body that is not a bundle throws `invalid_bundle`. */
export function parseBundle(raw: any): Bundle {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.campaigns)) throw new CoreError('invalid_bundle', 200)
  const settings = raw.settings && typeof raw.settings === 'object' ? raw.settings : {}
  return {
    version: String(raw.version ?? ''),
    server_time: String(raw.server_time ?? ''),
    settings: {
      paused: settings.paused === true,
      min_interval_seconds: Number.isFinite(settings.min_interval_seconds) ? settings.min_interval_seconds : INAPP_DEFAULT_MIN_INTERVAL_SECONDS,
      daily_cap: Number.isFinite(settings.daily_cap) ? settings.daily_cap : null,
    },
    campaigns: asArray(raw.campaigns).map(normalizeItem),
    grants: asArray<any>(raw.grants).map((g) => ({ ...normalizeItem(g), grant_id: String(g?.grant_id ?? ''), expires_at: typeof g?.expires_at === 'string' ? g.expires_at : null }) as GrantItem),
  }
}

export function createBundleClient(opts: BundleClientOptions): BundleClient {
  const { ports } = opts
  let etag: string | null = null
  let offset = 0
  let lastCallAt = 0
  let lastGoodAt = 0
  let blocked = 0
  let failures = 0

  async function sync(syncOpts?: { force?: boolean }): Promise<SyncResult> {
    const now = ports.now()
    if (blocked > now) return { kind: 'skipped', until: blocked }
    const spaced = lastCallAt + INAPP_SYNC_MIN_SECONDS * 1000
    if (!syncOpts?.force && lastCallAt > 0 && spaced > now) return { kind: 'skipped', until: spaced }
    lastCallAt = now

    const facts = opts.facts()
    const query: Record<string, string> = { platform: facts.platform }
    if (facts.appVersion) query.app_version = facts.appVersion
    if (facts.locale) query.locale = facts.locale
    const headers: Record<string, string> = { 'X-Device-Id': opts.deviceId() }
    const secret = opts.deviceSecret ? opts.deviceSecret() : undefined
    if (secret) headers['X-In-App-Device-Secret'] = secret
    if (etag) headers['If-None-Match'] = etag

    try {
      const res = await opts.http.request({ method: 'GET', path: BUNDLE_PATH, query, headers })
      failures = 0
      blocked = 0
      lastGoodAt = ports.now()
      if (res.status === 304) return { kind: 'not_modified' }
      const bundle = parseBundle(res.body)
      const serverTime = Date.parse(bundle.server_time)
      if (Number.isFinite(serverTime)) offset = serverTime - ports.now()
      etag = res.headers.get('ETag')
      return { kind: 'updated', bundle, etag }
    } catch (err) {
      const error = err instanceof CoreError ? err : new CoreError('network_error', 0)
      let wait: number
      if (error.status === 429) {
        wait = (error.retryAfterSeconds ?? DEFAULT_RATE_LIMIT_WAIT_SECONDS) * 1000
      } else if (error.status === 0 || error.status >= 500) {
        failures += 1
        wait = backoffDelayMs(failures, ports)
      } else {
        wait = INAPP_SYNC_MIN_SECONDS * 1000
      }
      blocked = ports.now() + wait
      if (opts.onError) opts.onError(error.code)
      return { kind: 'failed', code: error.code, status: error.status, until: blocked }
    }
  }

  return {
    sync,
    async syncOnForeground() {
      const now = ports.now()
      if (lastGoodAt > 0 && now - lastGoodAt < INAPP_FOREGROUND_RESYNC_MINUTES * 60_000) return { kind: 'skipped', until: lastGoodAt + INAPP_FOREGROUND_RESYNC_MINUTES * 60_000 }
      return sync()
    },
    etag: () => etag,
    restore(value) {
      etag = value
    },
    serverOffsetMs: () => offset,
    serverNow: () => ports.now() + offset,
    blockedUntil: () => blocked,
    reset() {
      etag = null
      offset = 0
      lastCallAt = 0
      lastGoodAt = 0
      blocked = 0
      failures = 0
    },
  }
}
