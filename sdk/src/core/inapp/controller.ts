import type { Http } from '../http'
import type { Ports, TimerHandle } from '../ports'
import { Session, SessionRule, createSession } from '../session'
import type { LifecycleHooks } from '../session'
import type { StorageAdapter } from '../storage'
import { createActionExecutor } from './actions'
import type { ActionPorts, ActionExecutor } from './actions'
import { createBundleClient } from './bundleClient'
import type { BundleClient } from './bundleClient'
import { createInAppEventQueue } from './eventQueue'
import type { InAppEventQueue } from './eventQueue'
import { createHooks } from './hooks'
import type { InAppHooks } from './hooks'
import { DisplayRequest, Scheduler, compareVersions, createScheduler, localeMatches } from './scheduler'
import { bundleItems, createInAppStore, sortByPriority } from './store'
import type { InAppStore, ResourceLoader } from './store'
import type {
  BeforeDisplayHook,
  Bundle,
  BundleItem,
  DeviceFacts,
  DocBlock,
  ExplainReason,
  InAppEventMap,
  PermissionState,
} from './types'
import type { CustomRenderer, HostSink, ShowRequest } from '../inapp-render/hostkit'

/**
 * The public surface of the in-app messages, one object for the web SDK (`push.inApp`) and the React Native SDK (`client.inApp`): the same sixteen
 * methods and types (IAM-18.1). The SDK builds the {@link InAppEnv} (its network, storage, host and lifecycle) and this controller runs the engine on it.
 */
export interface InAppApi {
  /** Turns the in-app on (it also lifts `autoStart: false` and `setEnabled(false)`): reads the cache, syncs the bundle and starts the session. */
  start(): Promise<void>
  /** Holds every message until `resume()`. The queue is kept. */
  pause(): void
  resume(): void
  /** `false` stops every call and every event until `true`. Without consent: nothing is sent and nothing is kept. */
  setEnabled(enabled: boolean): Promise<void>
  /** The app shows a screen: fires the `screen_view` triggers. */
  screen(name: string): void
  /** A business event of the app: fires the `custom_event` triggers (filters read these properties only) and can conclude a conversion. */
  track(name: string, properties?: Record<string, unknown>): void
  /** Values for the variables `{{name}}` of the messages. */
  setContext(context: Record<string, unknown>): void
  /** Syncs the bundle now (the 60 second spacing of automatic calls does not apply; a Retry-After or a backoff does). */
  refresh(): Promise<void>
  /** The first rule that blocks the campaign on this device, or null. */
  explain(campaignId: string): ExplainReason | null
  /** One hook at a time; returns the function that removes it. */
  onBeforeDisplay(hook: BeforeDisplayHook): () => void
  on<K extends keyof InAppEventMap>(name: K, listener: (payload: InAppEventMap[K]) => void): () => void
  /** Draws the messages yourself instead of the SDK frame; `null` removes it. */
  registerRenderer(renderer: CustomRenderer | null): () => void
  dismissCurrent(): void
  /** The app is ready after a `defer`: the queue is asked again. */
  notifyReady(): void
  /** Holds every message until the app shows a screen other than `screen`. */
  suppressUntil(screen: string): void
  /** Erases the cache, the state and the queued events of this project on the device, anonymous ones included. */
  clear(): Promise<void>
}

/** The names of the sixteen methods, for the tests that compare the two SDKs. */
export const INAPP_API_METHODS = [
  'start',
  'pause',
  'resume',
  'setEnabled',
  'screen',
  'track',
  'setContext',
  'refresh',
  'explain',
  'onBeforeDisplay',
  'on',
  'registerRenderer',
  'dismissCurrent',
  'notifyReady',
  'suppressUntil',
  'clear',
] as const

export interface InAppEnv {
  ports: Ports
  /** The request layer of the SDK: base URL, public key, SDK header and the identity token source (the renewal of AD-232). */
  http: Http
  /** The public key; it only names the cache. */
  projectKey: string
  /** The persistent storage of the SDK (browser storage, secure or plain app storage). */
  storage: StorageAdapter
  loader: ResourceLoader
  sessionRule: SessionRule
  lifecycle?: LifecycleHooks
  /** The facts of this device now; the permission is read at every use. */
  facts(): DeviceFacts
  device: { id(): string; secret(): string | undefined }
  /** The verified person of the app, or null while anonymous. */
  externalId(): string | null
  /** The host draws and removes the message; `renderer` reads the registered custom renderer. */
  show(request: ShowRequest): void
  hide(): void
  actions: Pick<ActionPorts, 'requestPushPermission' | 'openAppSettings' | 'openUrl' | 'openStore' | 'setAttribute'>
  tabLock?: { acquire(ttlMs: number): boolean | Promise<boolean>; release(): void }
  colorScheme?(): 'light' | 'dark' | undefined
  /** False when the app asked for `autoStart: false`. */
  autoStart?: boolean
  /** The address of the page (web only): the engine evaluates the `url_rule` triggers against it when it starts. */
  currentUrl?(): string | undefined
  /** Called once when the engine first starts: the SDK connects what it must listen to (history, push messages) and returns the way to disconnect. */
  attach?(control: InAppControl): () => void
  /** Only a short code is logged, never a text, a token or an address. */
  log?(code: string): void
}

/** What the SDK adapters call on the engine; not part of the public API. */
export interface InAppControl {
  /** What the host reports to. */
  sink: HostSink
  renderer(): CustomRenderer | null
  /**
   * The user changed (`identify`) or went (`null`, logout): every cache of a person is erased, with or without an engine, also what an earlier run
   * left. The one of the new user stays; a switch that signs the previous user out before the new one is in names them in `incoming`.
   */
  identityChanged(externalId: string | null, incoming?: string): Promise<void>
  pushReceived(): void
  pushOpened(category?: string): void
  /** Web: the address of the page changed. */
  urlChanged(url: string): void
  started(): boolean
  enabled(): boolean
  destroy(): void
}

export interface InAppController extends InAppApi {
  readonly control: InAppControl
}

interface Engine {
  partition: string
  externalId: string | null
  session: Session
  scheduler: Scheduler
  queue: InAppEventQueue
  client: BundleClient
  executor: ActionExecutor
  scoped: StorageAdapter
  retry: TimerHandle | null
  sessionOff: Array<() => void>
}

function findButton(blocks: DocBlock[], id: string): DocBlock | null {
  for (const block of blocks) {
    if (block.id === id && block.action) return block
    const nested = findButton([...(block.buttons || []), ...(block.columns || []).reduce<DocBlock[]>((all, column) => all.concat(column), [])], id)
    if (nested) return nested
  }
  return null
}

function passesStaticRules(item: BundleItem, facts: DeviceFacts, now: number): boolean {
  const t = item.targeting || {}
  if (t.starts_at && Date.parse(t.starts_at) > now) return false
  if (t.ends_at && Date.parse(t.ends_at) <= now) return false
  if (t.platforms && t.platforms.length > 0 && t.platforms.indexOf(facts.platform) < 0) return false
  const range = t.app_version
  if (range && (range.min || range.max)) {
    if (!facts.appVersion) return false
    if (range.min && compareVersions(facts.appVersion, range.min) < 0) return false
    if (range.max && compareVersions(facts.appVersion, range.max) > 0) return false
  }
  return localeMatches(t.locales || [], facts.locale)
}

export function createInAppController(env: InAppEnv): InAppController {
  const { ports } = env
  const log = (code: string): void => {
    if (env.log) env.log(code)
  }
  const hooks: InAppHooks = createHooks({ ports, log })
  const store: InAppStore = createInAppStore({ ports, loader: env.loader, projectKey: env.projectKey, storage: env.storage })

  let engine: Engine | null = null
  let building: Promise<void> | null = null
  let startedFlag = false
  let enabledFlag = env.autoStart !== false
  let paused = false
  let renderer: CustomRenderer | null = null
  let context: Record<string, unknown> = {}
  let lastEvent: { name: string; properties: Record<string, unknown> } | null = null
  let destroyed = false
  let detach: (() => void) | null = null

  const emitOut = <K extends keyof InAppEventMap>(name: K, payload: InAppEventMap[K]): void => hooks.emit(name, payload)

  function permission(): PermissionState {
    return env.facts().permission
  }

  // ---- the host sink: what a drawn message tells the engine ----

  const sink: HostSink = {
    reportDisplayed: () => engine?.scheduler.reportDisplayed(),
    reportRenderFailed: (code) => engine?.scheduler.reportRenderFailed(code),
    reportError: (code) => engine?.scheduler.reportError(code),
    dismiss: (reason) => engine?.scheduler.dismiss(reason),
    setInteraction: (active) => engine?.scheduler.setInteraction(active),
    setScreenReader: (on) => engine?.scheduler.setScreenReader(on),
    runButton: (buttonId) => {
      const e = engine
      const shown = shownNow
      if (!e || !shown) return
      const button = findButton(shown.content.blocks, buttonId)
      if (!button) return
      void e.executor.run(button, { kit: shown.item.kit, data: (shown.content.data as Record<string, unknown> | undefined) || null })
    },
  }
  let shownNow: DisplayRequest | null = null

  async function showRequest(request: DisplayRequest, owner: Engine): Promise<void> {
    const images: Record<string, string> = {}
    for (const id of Object.keys(request.item.assets || {})) {
      const data = await store.getImage(request.item.assets[id])
      if (data) images[id] = data
    }
    // The message may have been dismissed or the person may have changed while the images were read.
    if (engine !== owner || owner.scheduler.current()?.campaignId !== request.ref.campaignId) return
    shownNow = request
    const event = lastEvent && (request.item.triggers || []).some((t) => t.type === 'custom_event' && t.name === lastEvent!.name) ? lastEvent.properties : undefined
    env.show({
      content: request.content,
      kit: request.item.kit,
      images,
      variables: context,
      event,
      device: env.facts(),
      colorScheme: env.colorScheme ? env.colorScheme() : undefined,
      autoDismissSeconds: request.autoDismissSeconds,
    })
  }

  // ---- the engine of one person ----

  async function build(externalId: string | null): Promise<Engine> {
    const partition = store.partitionOf(externalId)
    const scoped = store.scoped(partition)
    const session = createSession({ ports, rule: env.sessionRule, lifecycle: env.lifecycle })
    const holder: { engine?: Engine } = {}
    const queue = createInAppEventQueue({
      ports,
      http: env.http,
      storage: scoped,
      deviceId: env.device.id,
      deviceSecret: env.device.secret,
      enabled: enabledFlag,
      onError: (code) => log(code),
    })
    await queue.load()
    const client = createBundleClient({
      http: env.http,
      ports,
      deviceId: env.device.id,
      deviceSecret: env.device.secret,
      facts: () => {
        const f = env.facts()
        return { platform: f.platform, appVersion: f.appVersion, locale: f.locale }
      },
      onError: (code) => {
        log(code)
        emitOut('error', { code })
      },
    })
    const scheduler = createScheduler({
      ports,
      store,
      facts: () => env.facts(),
      serverNow: () => client.serverNow(),
      state: scoped,
      record: (input) => void queue.record(input),
      emit: (name, payload) => hooks.emit(name, payload),
      display: (request) => {
        const owner = holder.engine
        if (owner) void showRequest(request, owner)
      },
      hide: () => {
        shownNow = null
        env.hide()
      },
      beforeDisplay: (ref) => hooks.beforeDisplay(ref),
      onScreenChange: (screen) => hooks.onScreenChange(screen),
      tabLock: env.tabLock,
      session,
    })
    hooks.attach(scheduler)
    const executor = createActionExecutor({
      ports: {
        platform: env.facts().platform,
        getPermission: permission,
        requestPushPermission: env.actions.requestPushPermission,
        openAppSettings: env.actions.openAppSettings,
        openUrl: env.actions.openUrl,
        openStore: env.actions.openStore,
        setAttribute: env.actions.setAttribute,
        onCustom: () => undefined,
      },
      host: scheduler,
      storage: scoped,
    })
    const built: Engine = { partition, externalId, session, scheduler, queue, client, executor, scoped, retry: null, sessionOff: [] }
    holder.engine = built
    await scheduler.init()
    if (paused) scheduler.setHold('api', true)
    built.sessionOff.push(
      session.events.on('foreground', () => void syncAndApply(built, false, true)),
      session.events.on('online', () => {
        void queue.nudge()
        void syncAndApply(built, false, false)
      }),
    )
    return built
  }

  function stopEngine(e: Engine): void {
    if (e.retry !== null) ports.clearTimer(e.retry)
    for (const off of e.sessionOff) off()
    e.session.stop()
    e.scheduler.destroy()
    e.queue.stop()
  }

  async function applyBundle(e: Engine, bundle: Bundle): Promise<void> {
    const facts = env.facts()
    const now = e.client.serverNow()
    const ordered = sortByPriority(bundleItems(bundle).filter((item) => passesStaticRules(item, facts, now)))
    // The resources come first: a message whose document or image is not stored is never shown half-drawn (IAM-12.2).
    const report = await store.prefetch(ordered)
    if (engine !== e) return
    for (const problem of report.incomplete) emitOut('error', { campaignId: problem.id, code: problem.reason })
    await e.scheduler.setBundle(bundle)
  }

  async function syncAndApply(e: Engine, force: boolean, foreground: boolean): Promise<void> {
    if (!enabledFlag || engine !== e) return
    const result = foreground ? await e.client.syncOnForeground() : await e.client.sync({ force })
    if (engine !== e) return
    if (result.kind === 'updated') {
      await store.saveBundle(e.partition, result.etag, result.bundle)
      await applyBundle(e, result.bundle)
    } else {
      // Nothing new, skipped or failed: the cache is what there is, so held triggers are answered with it (IAM-13.8).
      e.scheduler.markReady()
      if (result.kind === 'failed') scheduleRetry(e, result.until)
    }
    void e.queue.flush()
  }

  function scheduleRetry(e: Engine, until: number): void {
    if (e.retry !== null) ports.clearTimer(e.retry)
    e.retry = ports.setTimer(() => {
      e.retry = null
      void syncAndApply(e, false, false)
    }, Math.max(1, until - ports.now()))
  }

  async function open(externalId: string | null): Promise<void> {
    await store.init()
    const e = await build(externalId)
    engine = e
    const cached = await store.restore(e.partition)
    if (cached) {
      e.client.restore(cached.etag)
      await e.scheduler.setBundle(cached.bundle)
    }
    e.session.start()
    const url = env.currentUrl ? env.currentUrl() : undefined
    if (url) e.scheduler.trigger({ type: 'url_change', url })
    if (!detach && env.attach) detach = env.attach(control)
    await syncAndApply(e, true, false)
  }

  // ---- the public API ----

  async function start(): Promise<void> {
    if (destroyed) return
    enabledFlag = true
    if (engine && startedFlag) {
      engine.queue.setEnabled(true)
      await syncAndApply(engine, false, false)
      return
    }
    if (building) return building
    startedFlag = true
    building = open(env.externalId()).finally(() => {
      building = null
    })
    return building
  }

  const api: InAppApi = {
    start,
    pause() {
      paused = true
      hooks.pause()
    },
    resume() {
      paused = false
      hooks.resume()
    },
    async setEnabled(enabled) {
      if (!enabled) {
        enabledFlag = false
        if (engine) {
          engine.queue.setEnabled(false)
          engine.scheduler.dismiss('programmatic')
        }
        return
      }
      await start()
    },
    screen(name) {
      if (!engine || !enabledFlag) return
      engine.scheduler.trigger({ type: 'screen_view', screen: name })
    },
    track(name, properties) {
      if (!engine || !enabledFlag) return
      lastEvent = { name, properties: properties || {} }
      engine.scheduler.trigger({ type: 'custom_event', name, properties })
      void engine.queue.trackBusinessEvent(name)
    },
    setContext(next) {
      context = { ...(next || {}) }
    },
    async refresh() {
      if (!engine || !enabledFlag) return
      await syncAndApply(engine, true, false)
    },
    explain: (campaignId) => (engine ? engine.scheduler.explain(campaignId) : 'no_trigger_yet'),
    onBeforeDisplay: (hook) => hooks.onBeforeDisplay(hook),
    on: (name, listener) => hooks.on(name, listener),
    registerRenderer(next) {
      renderer = next
      return () => {
        if (renderer === next) renderer = null
      }
    },
    dismissCurrent: () => hooks.dismissCurrent(),
    notifyReady: () => hooks.notifyReady(),
    suppressUntil: (screen) => hooks.suppressUntil(screen),
    async clear() {
      const e = engine
      engine = null
      startedFlag = false
      shownNow = null
      if (e) {
        stopEngine(e)
        env.hide()
      }
      if (detach) detach()
      detach = null
      await store.init()
      await store.eraseAll()
    },
  }

  const control: InAppControl = {
    sink,
    renderer: () => renderer,
    async identityChanged(externalId, incoming) {
      const previous = engine, keep = externalId ?? incoming
      if (!previous || previous.externalId === externalId) return store.eraseUsers(keep)
      stopEngine(previous)
      env.hide()
      shownNow = null
      // A person who left (logout, identify(null)) takes the bundle, state, grants and queued events with them, as does anyone an earlier run left (IAM-12.5).
      await store.eraseUsers(keep)
      if (!enabledFlag) {
        engine = null
        startedFlag = false
        return
      }
      engine = null
      await open(externalId)
    },
    pushReceived() {
      if (engine && enabledFlag) void syncAndApply(engine, false, false)
    },
    pushOpened(category) {
      if (engine && enabledFlag) engine.scheduler.trigger({ type: 'push_open', category })
    },
    urlChanged(url) {
      if (engine && enabledFlag) engine.scheduler.trigger({ type: 'url_change', url })
    },
    started: () => startedFlag,
    enabled: () => enabledFlag,
    destroy() {
      destroyed = true
      if (engine) stopEngine(engine)
      engine = null
      if (detach) detach()
      detach = null
    },
  }

  // The control is for the SDK adapters, not for the app: it is on the object but not among its enumerable members.
  Object.defineProperty(api, 'control', { value: control, enumerable: false })
  return api as InAppController
}
