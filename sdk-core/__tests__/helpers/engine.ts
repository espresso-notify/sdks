import { createHooks, InAppHooks } from '../../src/inapp/hooks'
import { createMemoryStorage } from '../../src/storage'
import { createSession, Session } from '../../src/session'
import { DisplayRequest, RecordInput, Scheduler, SchedulerDeps, createScheduler } from '../../src/inapp/scheduler'
import type { BeforeDisplayDecision, Bundle, BundleItem, DeviceFacts, GrantItem, InAppDocument, InAppEventMap, MessageRef } from '../../src/inapp/types'
import { FakeClock, flushPromises } from './fakes'
import { bundle as makeBundle, doc as makeDoc, item as makeItem } from './inapp'

export interface Harness {
  clock: FakeClock
  scheduler: Scheduler
  facts: DeviceFacts
  recorded: RecordInput[]
  emitted: Array<{ name: string; payload: any }>
  displays: DisplayRequest[]
  hides: { count: number }
  docs: Map<string, InAppDocument>
  offset: { ms: number }
  beforeDisplay: { fn: ((ref: MessageRef) => Promise<BeforeDisplayDecision>) | null }
  items: BundleItem[]
  grants: GrantItem[]
  settings: Bundle['settings']
  session?: Session
  hooks?: InAppHooks
  logs: string[]
  add(id: string, over?: Partial<BundleItem>, document?: InAppDocument): BundleItem
  addGrant(id: string, grantId: string, over?: Partial<GrantItem>, document?: InAppDocument): GrantItem
  sync(): Promise<void>
  settle(): Promise<void>
  advance(ms: number): Promise<void>
  displayedIds(): string[]
  events(name: string): any[]
  records(type: string): RecordInput[]
}

export function harness(
  opts: {
    facts?: Partial<DeviceFacts>
    autoRender?: boolean
    tabLock?: SchedulerDeps['tabLock']
    state?: ReturnType<typeof createMemoryStorage>
    withSession?: boolean
    clock?: FakeClock
    hooks?: boolean
  } = {},
): Harness {
  const clock = opts.clock || new FakeClock()
  const offset = { ms: 0 }
  const facts: DeviceFacts = { platform: 'ios', appVersion: '2.0.0', locale: 'pt-BR', permission: 'default', ...(opts.facts || {}) }
  const recorded: RecordInput[] = []
  const emitted: Array<{ name: string; payload: any }> = []
  const displays: DisplayRequest[] = []
  const hides = { count: 0 }
  const docs = new Map<string, InAppDocument>()
  const beforeDisplay: Harness['beforeDisplay'] = { fn: null }
  const items: BundleItem[] = []
  const grants: GrantItem[] = []
  const settings: Bundle['settings'] = { paused: false, min_interval_seconds: 30, daily_cap: null }
  const ports = clock.ports()
  const hooks = opts.hooks ? createHooks({ ports, log: (code) => logs.push(code) }) : undefined
  const session = opts.withSession ? createSession({ ports, rule: { kind: 'app', outOfFocusMs: 30_000 } }) : undefined
  const holder: { scheduler?: Scheduler } = {}
  const logs: string[] = []

  const scheduler = createScheduler({
    ports,
    store: {
      isReady: async (it) => it.control || docs.has(it.id),
      getDocument: async (it) => docs.get(it.id) ?? null,
    },
    facts: () => facts,
    serverNow: () => clock.nowMs + offset.ms,
    state: opts.state || createMemoryStorage(),
    record: (r) => recorded.push(r),
    emit: (name, payload) => {
      emitted.push({ name: String(name), payload })
      if (hooks) hooks.emit(name, payload)
    },
    display: (req) => {
      displays.push(req)
      if (opts.autoRender !== false) Promise.resolve().then(() => holder.scheduler?.reportDisplayed())
    },
    hide: () => {
      hides.count += 1
    },
    beforeDisplay: (ref) => (hooks ? hooks.beforeDisplay(ref) : beforeDisplay.fn ? beforeDisplay.fn(ref) : Promise.resolve('show')),
    onScreenChange: hooks ? (screen) => hooks.onScreenChange(screen) : undefined,
    tabLock: opts.tabLock,
    session,
  })
  holder.scheduler = scheduler
  if (hooks) hooks.attach(scheduler)

  const h: Harness = {
    clock,
    scheduler,
    facts,
    recorded,
    emitted,
    displays,
    hides,
    docs,
    offset,
    beforeDisplay,
    items,
    grants,
    settings,
    session,
    hooks,
    logs,
    add(id, over = {}, document = makeDoc()) {
      const built = makeItem(id, over, document)
      items.push(built.item)
      docs.set(id, document)
      return built.item
    },
    addGrant(id, grantId, over = {}, document = makeDoc()) {
      const built = makeItem(id, over, document)
      const grant: GrantItem = { ...built.item, grant_id: grantId, expires_at: new Date(clock.nowMs + 3_600_000).toISOString() }
      grants.push(grant)
      docs.set(id, document)
      return grant
    },
    async sync() {
      await scheduler.setBundle({ ...makeBundle(items), grants, settings: { ...settings } })
      await flushPromises(60)
    },
    async settle() {
      await flushPromises(60)
    },
    async advance(ms) {
      await clock.advance(ms)
      await flushPromises(60)
    },
    displayedIds: () => displays.map((d) => d.ref.campaignId),
    events: (name) => emitted.filter((e) => e.name === name).map((e) => e.payload),
    records: (type) => recorded.filter((r) => r.type === type),
  }
  return h
}

export async function ready(h: Harness): Promise<void> {
  await h.scheduler.init()
  await h.sync()
}
