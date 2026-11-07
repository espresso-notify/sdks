import type { Ports, TimerHandle } from '../ports'
import type { Session } from '../session'
import type { StorageAdapter } from '../storage'
import {
  INAPP_DEFAULT_MIN_INTERVAL_SECONDS,
  INAPP_HOLD_BEFORE_SYNC_SECONDS,
  INAPP_QUEUE_MAX,
  INAPP_STALE_TRIGGER_SECONDS,
  INAPP_TAB_LOCK_SECONDS,
} from './constants'
import { Match, TriggerContext, conditionHolds, createDelayRunner, evaluate } from './triggers'
import { assessActions } from './usability'
import type {
  ActionSpec,
  BeforeDisplayDecision,
  Bundle,
  BundleItem,
  BundleSettings,
  Conversion,
  DeviceFacts,
  DismissReason,
  ExplainReason,
  GrantItem,
  InAppDocument,
  InAppEventMap,
  MessageRef,
  OutEventType,
  Priority,
  TriggerEvent,
} from './types'

const RANK: Record<Priority, number> = { critical: 0, high: 1, normal: 2, low: 3 }

/** Compares two app versions of 1 to 3 numeric components by component (a missing one is 0). Mirror of CompareInAppVersions. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.')
  const pb = b.split('.')
  for (let i = 0; i < 3; i++) {
    const x = parseInt(pa[i] || '0', 10) || 0
    const y = parseInt(pb[i] || '0', 10) || 0
    if (x !== y) return x < y ? -1 : 1
  }
  return 0
}

/** A campaign locale such as `pt` matches the device locale `pt`, `pt-BR` and `pt_BR`; `pt-BR` matches only `pt-BR`. */
export function localeMatches(wanted: string[], device: string | undefined): boolean {
  if (wanted.length === 0) return true
  if (!device) return false
  const d = device.toLowerCase().replace(/_/g, '-')
  return wanted.some((w) => {
    const l = w.toLowerCase().replace(/_/g, '-')
    return d === l || d.startsWith(l + '-')
  })
}

/** What the engine records for the events queue. It carries ids and codes, never text or a variable value (IAM-23.4). */
export interface RecordInput {
  /** The conversion rule of the campaign, so the queue can open a conversion window for an impression or a control occasion (IAM-20.6). It is never sent. */
  conversion?: Conversion | null
  type: OutEventType
  campaignId: string
  version: number
  variant?: string
  grantId?: string
  buttonId?: string
  reason?: DismissReason
}

export interface LocalState {
  /** Per campaign: impressions (and control occasions) counted on this device, and the last one. */
  shown: Record<string, { count: number; lastAt: number }>
  /** Grants already shown here. */
  grants: Record<string, true>
  lastDismissAt: number
  day: string
  dayCount: number
}

const EMPTY_STATE = (): LocalState => ({ shown: {}, grants: {}, lastDismissAt: 0, day: '', dayCount: 0 })

/** What the host draws. */
export interface DisplayRequest {
  ref: MessageRef
  item: BundleItem
  content: InAppDocument
  /** Seconds until the message closes by itself, or 0. */
  autoDismissSeconds: number
}

export interface SchedulerDeps {
  ports: Ports
  store: { getDocument(item: BundleItem): Promise<InAppDocument | null>; isReady(item: BundleItem): Promise<boolean> }
  facts(): DeviceFacts
  /** The server clock: the schedule of a campaign follows it, not the device clock (IAM-07.5). */
  serverNow(): number
  /** The local state of the person (frequency counts, last dismissal). */
  state: StorageAdapter
  record(input: RecordInput): void
  emit<K extends keyof InAppEventMap>(name: K, payload: InAppEventMap[K]): void
  display(request: DisplayRequest): void
  hide(): void
  beforeDisplay?(ref: MessageRef): Promise<BeforeDisplayDecision>
  /** One message at a time across tabs (10 s). The web adapter keeps the lock alive while a message shows; others pass nothing. */
  tabLock?: { acquire(ttlMs: number): boolean | Promise<boolean>; release(): void }
  /** The screen changed: lets `suppressUntil` release. */
  onScreenChange?(screen: string): void
  session?: Session
}

export interface Scheduler {
  init(): Promise<void>
  /** A new bundle (or the cached one): updates campaigns, grants and settings, queues the grants, and answers the held triggers. */
  setBundle(bundle: Bundle): Promise<void>
  /** The cache was read and there is nothing to wait for: held triggers are evaluated now. */
  markReady(): void
  trigger(event: TriggerEvent): void
  setHold(reason: 'api' | 'suppress', held: boolean): void
  /** Evaluates the queue again (resume, notifyReady, a screen change). */
  evaluateQueue(): Promise<void>
  reportDisplayed(): void
  reportRenderFailed(code: string): void
  reportClick(buttonId: string, action: ActionSpec['type'], extra?: { name?: string; value?: string | number | boolean }): void
  dismiss(reason: DismissReason): void
  /** A failure of the message on screen (an action, a render): the `error` event with the code. */
  reportError(code: string): void
  /** The pointer, a touch or the focus is on the message: the automatic dismissal waits (IAM-08.10). */
  setInteraction(active: boolean): void
  /** A screen reader is on the message: it is never dismissed by `timeout`. */
  setScreenReader(on: boolean): void
  explain(campaignId: string): ExplainReason | null
  current(): MessageRef | null
  queued(): string[]
  /** Stops every timer and drops the queue (shutdown, key change). */
  destroy(): void
}

interface QueueEntry {
  key: string
  item: BundleItem
  grantId?: string
  match: Match | null
  triggeredAt: number
}

interface Current {
  entry: QueueEntry
  ref: MessageRef
  content: InAppDocument
  displayed: boolean
  autoSeconds: number
  autoRemainingMs: number
  autoStartedAt: number | null
  autoHandle: TimerHandle | null
  interacting: boolean
  screenReader: boolean
}

export function createScheduler(deps: SchedulerDeps): Scheduler {
  const { ports } = deps
  let local: LocalState = EMPTY_STATE()
  let campaigns: BundleItem[] = []
  let grants: GrantItem[] = []
  let settings: BundleSettings = { paused: false, min_interval_seconds: INAPP_DEFAULT_MIN_INTERVAL_SECONDS, daily_cap: null }
  let ready = false
  let held: Array<{ event: TriggerEvent; at: number }> = []
  let heldTimer: TimerHandle | null = null
  let queue: QueueEntry[] = []
  let current: Current | null = null
  const holds = new Set<'api' | 'suppress'>()
  const ctx: TriggerContext = { platform: deps.facts().platform, screen: null, url: null }
  let wake: TimerHandle | null = null
  let pumping = false
  let again = false
  let deferred = new Set<string>()
  let lockHeld = false
  let destroyed = false

  const runner = createDelayRunner({
    ports,
    foreground: deps.session ? deps.session.isForeground() : true,
    fire: (match) => enqueue(match),
  })

  if (deps.session) {
    deps.session.events.on('sessionEnd', () => runner.cancelAll())
    deps.session.events.on('background', () => runner.pause())
    deps.session.events.on('foreground', () => {
      runner.resume()
      void pump()
    })
    deps.session.events.on('sessionStart', () => scheduler.trigger({ type: 'session_start' }))
  }

  // ---- helpers ----

  const day = (): string => new Date(deps.serverNow()).toISOString().slice(0, 10)

  async function persist(): Promise<void> {
    try {
      await deps.state.set('local', JSON.stringify(local))
    } catch {
      /* the in-memory state keeps working */
    }
  }

  function refOf(item: BundleItem, grantId?: string, doc?: InAppDocument | null): MessageRef {
    const ref: MessageRef = { campaignId: item.id, version: item.version, variant: item.variant, data: doc && doc.data ? doc.data : null }
    if (grantId) ref.grantId = grantId
    return ref
  }

  const keyOf = (item: BundleItem, grantId?: string): string => (grantId ? 'g:' + grantId : 'c:' + item.id)
  const minIntervalMs = (): number => Math.max(0, settings.min_interval_seconds) * 1000
  const isCritical = (item: BundleItem): boolean => item.priority === 'critical'

  function rankOf(e: QueueEntry): [number, number, number] {
    return [RANK[e.item.priority] ?? 2, -e.item.version, e.triggeredAt]
  }

  function sorted(): QueueEntry[] {
    return queue.slice().sort((a, b) => {
      const x = rankOf(a)
      const y = rankOf(b)
      return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]
    })
  }

  function paused(): boolean {
    return settings.paused || holds.size > 0
  }

  /** The static rules of this device: schedule (server clock), platform, version, locale. */
  function staticBlock(item: BundleItem): ExplainReason | null {
    const t = item.targeting || {}
    const now = deps.serverNow()
    if (t.starts_at && Date.parse(t.starts_at) > now) return 'not_started'
    if (t.ends_at && Date.parse(t.ends_at) <= now) return 'ended'
    return null
  }

  function targetingBlock(item: BundleItem): ExplainReason | null {
    const t = item.targeting || {}
    const facts = deps.facts()
    if (t.platforms && t.platforms.length > 0 && !t.platforms.includes(facts.platform)) return 'targeting_platform'
    const range = t.app_version
    if (range && (range.min || range.max)) {
      if (!facts.appVersion) return 'targeting_version'
      if (range.min && compareVersions(facts.appVersion, range.min) < 0) return 'targeting_version'
      if (range.max && compareVersions(facts.appVersion, range.max) > 0) return 'targeting_version'
    }
    if (!localeMatches(t.locales || [], facts.locale)) return 'targeting_locale'
    return null
  }

  function shownInfo(item: BundleItem): { count: number; sinceLastMs: number } {
    const server = item.state
    const mine = local.shown[item.id]
    const count = Math.max(server ? server.shown_count : 0, mine ? mine.count : 0)
    let since = Number.POSITIVE_INFINITY
    if (server && server.last_shown_at) {
      const at = Date.parse(server.last_shown_at)
      if (Number.isFinite(at)) since = Math.min(since, deps.serverNow() - at)
    }
    if (mine && mine.lastAt > 0) since = Math.min(since, ports.now() - mine.lastAt)
    return { count, sinceLastMs: since }
  }

  function frequencyBlocks(item: BundleItem, grantId?: string): boolean {
    if (grantId) return !!local.grants[grantId]
    const freq = item.controls.frequency || { mode: 'once' as const }
    const info = shownInfo(item)
    switch (freq.mode) {
      case 'every_trigger':
        return false
      case 'limit': {
        if (isCritical(item)) return false // a critical message ignores the limit mode (IAM-08.5)
        if (info.count >= (freq.max_count ?? 0)) return true
        return info.count > 0 && info.sinceLastMs < (freq.interval_seconds ?? 0) * 1000
      }
      default:
        return info.count > 0
    }
  }

  function dailyCapBlocks(item: BundleItem): boolean {
    if (isCritical(item) || settings.daily_cap === null) return false
    return local.day === day() && local.dayCount >= settings.daily_cap
  }

  function intervalWaitMs(item: BundleItem): number {
    if (isCritical(item) || local.lastDismissAt <= 0) return 0
    return Math.max(0, local.lastDismissAt + minIntervalMs() - ports.now())
  }

  function releaseLock(): void {
    if (lockHeld && deps.tabLock) deps.tabLock.release()
    lockHeld = false
  }

  function suppressed(entry: QueueEntry, reason: string): void {
    deps.emit('suppressed', { ...refOf(entry.item, entry.grantId), reason })
  }

  // ---- queue ----

  function enqueue(match: Match): void {
    const item = match.item
    const reason = staticBlock(item) || targetingBlock(item)
    if (reason) {
      deps.emit('suppressed', { ...refOf(item), reason })
      return
    }
    add({ key: keyOf(item), item, match, triggeredAt: ports.now() })
  }

  function add(entry: QueueEntry): void {
    const existing = queue.findIndex((e) => e.key === entry.key)
    if (existing >= 0) queue.splice(existing, 1)
    if (queue.length >= INAPP_QUEUE_MAX) {
      const worst = sorted()[queue.length - 1]
      const a = rankOf(entry)
      const b = rankOf(worst)
      const outranks = a[0] < b[0] || (a[0] === b[0] && a[1] < b[1])
      if (!outranks) {
        suppressed(entry, 'queue_full')
        return
      }
      queue = queue.filter((e) => e !== worst)
      suppressed(worst, 'queue_full')
    }
    queue.push(entry)
    // Every match of one event joins the queue before the best one is picked (IAM-13.2).
    void Promise.resolve().then(pump)
  }

  function dropStale(): void {
    const now = ports.now()
    const keep: QueueEntry[] = []
    for (const entry of queue) {
      // A grant is not a trigger: it waits for its turn at the next sync, not for 120 seconds.
      if (!entry.grantId && now - entry.triggeredAt > INAPP_STALE_TRIGGER_SECONDS * 1000) suppressed(entry, 'stale')
      else if (entry.match && !conditionHolds(entry.match.trigger, ctx)) suppressed(entry, 'condition_lost')
      else keep.push(entry)
    }
    queue = keep
  }

  function schedulePump(ms: number): void {
    if (wake !== null) ports.clearTimer(wake)
    wake = ports.setTimer(() => {
      wake = null
      void pump()
    }, Math.max(1, ms))
  }

  async function pump(): Promise<void> {
    if (pumping) {
      again = true
      return
    }
    pumping = true
    deferred = new Set()
    try {
      do {
        again = false
        await pumpOnce()
      } while (again && !destroyed)
    } finally {
      pumping = false
    }
  }

  async function pumpOnce(): Promise<void> {
    if (!ready || current || destroyed) return
    for (;;) {
      dropStale()
      if (paused() || queue.length === 0) return
      const entry = sorted().find((e) => !deferred.has(e.key))
      if (!entry) return
      const item = entry.item
      const wait = intervalWaitMs(item)
      if (wait > 0) {
        // The next message waits for the interval; the 120 s rule may drop it first.
        const stale = queue.filter((e) => !e.grantId).map((e) => e.triggeredAt + INAPP_STALE_TRIGGER_SECONDS * 1000 - ports.now() + 1)
        schedulePump(Math.min(wait, ...stale))
        return
      }
      if (dailyCapBlocks(item)) {
        queue = queue.filter((e) => e !== entry)
        suppressed(entry, 'daily_cap')
        continue
      }
      if (frequencyBlocks(item, entry.grantId)) {
        queue = queue.filter((e) => e !== entry)
        suppressed(entry, 'frequency')
        continue
      }
      if (!(await deps.store.isReady(item))) {
        queue = queue.filter((e) => e !== entry)
        deps.emit('error', { ...refOf(item, entry.grantId), code: 'content_unavailable' })
        continue
      }
      const message = item.control ? null : await deps.store.getDocument(item)
      if (!item.control && !message) {
        queue = queue.filter((e) => e !== entry)
        deps.emit('error', { ...refOf(item, entry.grantId), code: 'content_unavailable' })
        continue
      }
      const ref = refOf(item, entry.grantId, message)
      const autoSeconds = message ? message.dismiss?.auto_dismiss_seconds || item.controls.auto_dismiss_seconds || 0 : 0
      if (message && assessActions(message, deps.facts(), item.kit, autoSeconds) === 'no_actions_left') {
        queue = queue.filter((e) => e !== entry)
        deps.emit('error', { ...ref, code: 'no_actions_left' })
        continue
      }

      if (item.control) {
        queue = queue.filter((e) => e !== entry)
        deps.record({ type: 'control_eligible', campaignId: item.id, version: item.version, variant: item.variant || undefined, conversion: item.conversion })
        count(item)
        await persist()
        continue
      }

      if (deps.tabLock && !lockHeld) {
        if (!(await deps.tabLock.acquire(INAPP_TAB_LOCK_SECONDS * 1000))) {
          schedulePump(1000)
          return
        }
        lockHeld = true
      }
      const decision = deps.beforeDisplay ? await deps.beforeDisplay(ref) : 'show'
      if (decision !== 'show') {
        releaseLock()
        if (decision === 'defer') {
          deferred.add(entry.key)
          continue
        }
        queue = queue.filter((e) => e !== entry)
        if (typeof decision === 'object' && decision.countAgainstFrequency) {
          count(item, entry.grantId)
          await persist()
        }
        continue
      }
      if (current || paused()) {
        // A hold or a message appeared while the hook was thinking: the entry stays queued.
        releaseLock()
        return
      }
      queue = queue.filter((e) => e !== entry)
      current = {
        entry,
        ref,
        content: message as InAppDocument,
        displayed: false,
        autoSeconds,
        autoRemainingMs: autoSeconds * 1000,
        autoStartedAt: null,
        autoHandle: null,
        interacting: false,
        screenReader: false,
      }
      deps.emit('willDisplay', ref)
      deps.display({ ref, item, content: message as InAppDocument, autoDismissSeconds: autoSeconds })
      return
    }
  }

  /** Counts an occasion (a display, a control occasion, a discard that counts) for the frequency rule. */
  function count(item: BundleItem, grantId?: string): void {
    const now = ports.now()
    if (grantId) {
      local.grants[grantId] = true
      return
    }
    const mine = local.shown[item.id] || { count: 0, lastAt: 0 }
    local.shown[item.id] = { count: mine.count + 1, lastAt: now }
  }

  // ---- automatic dismissal ----

  function syncAuto(): void {
    const c = current
    if (!c || !c.displayed || c.autoSeconds <= 0) return
    const shouldRun = !c.interacting && !c.screenReader
    if (shouldRun && c.autoHandle === null) {
      c.autoStartedAt = ports.now()
      c.autoHandle = ports.setTimer(() => {
        c.autoHandle = null
        c.autoStartedAt = null
        if (current === c && !c.interacting && !c.screenReader) scheduler.dismiss('timeout')
      }, Math.max(1, c.autoRemainingMs))
    } else if (!shouldRun && c.autoHandle !== null) {
      ports.clearTimer(c.autoHandle)
      c.autoHandle = null
      if (c.autoStartedAt !== null) c.autoRemainingMs = Math.max(1, c.autoRemainingMs - (ports.now() - c.autoStartedAt))
      c.autoStartedAt = null
    }
  }

  function endCurrent(): void {
    const c = current
    if (!c) return
    if (c.autoHandle !== null) ports.clearTimer(c.autoHandle)
    current = null
    releaseLock()
  }

  // ---- triggers ----

  function eligible(): BundleItem[] {
    return campaigns
  }

  function process(event: TriggerEvent): void {
    for (const match of evaluate(event, eligible(), ctx)) runner.schedule(match)
  }

  function flushHeld(): void {
    if (heldTimer !== null) ports.clearTimer(heldTimer)
    heldTimer = null
    const cutoff = ports.now() - INAPP_HOLD_BEFORE_SYNC_SECONDS * 1000
    const events = held.filter((h) => h.at >= cutoff)
    held = []
    for (const h of events) process(h.event)
  }

  function queueGrants(): void {
    const now = deps.serverNow()
    for (const grant of grants) {
      if (grant.expires_at && Date.parse(grant.expires_at) <= now) continue
      const key = 'g:' + grant.grant_id
      if (local.grants[grant.grant_id] || queue.some((e) => e.key === key) || (current && current.entry.key === key)) continue
      add({ key, item: grant, grantId: grant.grant_id, match: null, triggeredAt: ports.now() })
    }
  }

  const scheduler: Scheduler = {
    async init() {
      try {
        const raw = await deps.state.get('local')
        if (raw) {
          const parsed = JSON.parse(raw)
          local = { ...EMPTY_STATE(), ...parsed }
        }
      } catch {
        local = EMPTY_STATE()
      }
    },
    async setBundle(bundle) {
      campaigns = bundle.campaigns
      grants = bundle.grants
      settings = bundle.settings
      const listed = new Set(campaigns.map((c) => 'c:' + c.id))
      for (const g of grants) listed.add('g:' + g.grant_id)
      queue = queue.filter((e) => listed.has(e.key))
      const first = !ready
      ready = true
      if (first) flushHeld()
      queueGrants()
      await pump()
    },
    markReady() {
      ready = true
      flushHeld()
      void pump()
    },
    trigger(event) {
      if (destroyed) return
      if (event.type === 'screen_view') {
        if (ctx.screen !== event.screen) runner.cancelScreenTriggers()
        ctx.screen = event.screen
        if (deps.onScreenChange) deps.onScreenChange(event.screen)
      }
      if (event.type === 'url_change') ctx.url = event.url
      if (deps.session) deps.session.activity()
      if (!ready) {
        held.push({ event, at: ports.now() })
        if (heldTimer === null) {
          heldTimer = ports.setTimer(() => {
            heldTimer = null
            const events = held
            held = []
            for (const h of events) process(h.event)
          }, INAPP_HOLD_BEFORE_SYNC_SECONDS * 1000)
        }
        return
      }
      process(event)
      void pump()
    },
    setHold(reason, isHeld) {
      if (isHeld) holds.add(reason)
      else holds.delete(reason)
      if (!isHeld) void pump()
    },
    async evaluateQueue() {
      await pump()
    },
    reportDisplayed() {
      const c = current
      if (!c || c.displayed) return
      c.displayed = true
      count(c.entry.item, c.entry.grantId)
      if (local.day !== day()) {
        local.day = day()
        local.dayCount = 0
      }
      local.dayCount += 1
      void persist()
      const item = c.entry.item
      deps.record({ type: 'impression', campaignId: item.id, version: item.version, variant: item.variant || undefined, grantId: c.entry.grantId, conversion: item.conversion })
      deps.emit('didDisplay', { ...c.ref, timing_ms: Math.max(0, ports.now() - c.entry.triggeredAt) })
      syncAuto()
    },
    reportRenderFailed(code) {
      const c = current
      if (!c) return
      deps.emit('error', { ...c.ref, code })
      endCurrent()
      deps.hide()
      void pump()
    },
    reportClick(buttonId, action, extra) {
      const c = current
      if (!c) return
      const item = c.entry.item
      deps.record({ type: 'click', campaignId: item.id, version: item.version, variant: item.variant || undefined, grantId: c.entry.grantId, buttonId })
      deps.emit('click', { ...c.ref, button_id: buttonId, action, ...(extra || {}) })
    },
    dismiss(reason) {
      const c = current
      if (!c) return
      const item = c.entry.item
      const wasDisplayed = c.displayed
      endCurrent()
      if (wasDisplayed) {
        deps.record({ type: 'dismiss', campaignId: item.id, version: item.version, variant: item.variant || undefined, grantId: c.entry.grantId, reason })
        local.lastDismissAt = ports.now()
        void persist()
      }
      deps.hide()
      if (wasDisplayed) deps.emit('didDismiss', { ...c.ref, reason })
      void pump()
    },
    reportError(code) {
      if (current) deps.emit('error', { ...current.ref, code })
    },
    setInteraction(active) {
      if (!current) return
      current.interacting = active
      syncAuto()
    },
    setScreenReader(on) {
      if (!current) return
      current.screenReader = on
      syncAuto()
    },
    explain(campaignId) {
      const item = campaigns.find((c) => c.id === campaignId) || grants.find((g) => g.id === campaignId)
      if (!item) return 'no_trigger_yet'
      if (current && current.entry.item.id === campaignId) return null
      const early = staticBlock(item)
      if (early) return early
      if (paused()) return 'paused'
      const target = targetingBlock(item)
      if (target) return target
      if (frequencyBlocks(item) || dailyCapBlocks(item)) return 'frequency'
      const queued = queue.some((e) => e.item.id === campaignId)
      if (intervalWaitMs(item) > 0) return 'min_interval'
      if (queued || current) return 'queue_wait'
      return 'no_trigger_yet'
    },
    current: () => (current ? current.ref : null),
    queued: () => sorted().map((e) => e.item.id),
    destroy() {
      destroyed = true
      runner.cancelAll()
      if (wake !== null) ports.clearTimer(wake)
      if (heldTimer !== null) ports.clearTimer(heldTimer)
      endCurrent()
      queue = []
      held = []
    },
  }
  return scheduler
}
