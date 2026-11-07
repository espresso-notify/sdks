import type { Ports } from '../core/ports'
import { attachA11y } from './a11y'
import type { A11yHandle } from './a11y'
import {
  HostRefusal,
  cappedHeight,
  createReadyWatchdog,
  isFromFrame,
  parseFrameMessage,
  prepareFrame,
  routeFrameMessage,
  runCustomRenderer,
} from '../core/inapp-render'
import type { CustomRenderer, HostSink, PreparedFrame, ReadyWatchdog, ShowRequest } from '../core/inapp-render'

/**
 * The web host of the in-app messages (IAM-14, IAM-15): it shows the message the core drew in an `iframe` with `srcdoc` and `sandbox="allow-scripts"`
 * and nothing else, so what the document says can never run in the page of the customer. The frame has no network (its policy allows nothing), its
 * messages come through the closed bridge of the core, and the host does every action from outside: the address a button opens, the permission request
 * (called from the click that reached the host, which is what the browser needs), the dismissal.
 *
 * One message at a time: the scheduler never asks for two. The host only draws; whether and when to show is the engine's.
 */

const Z_INDEX = '2147483000'
const EXIT_MS = 150
const FRAME_BASE = 'border:0;display:block;background:transparent;margin:0;padding:0;'

export interface WebHostOptions {
  ports: Ports
  sink: HostSink
  /** The window to draw in; the global one by default. */
  window?: Window
  /** The renderer of the app, read at every message: when set, no frame is created (IAM-14.8). */
  renderer?: () => CustomRenderer | null | undefined
}

interface Active {
  request: ShowRequest
  prepared: PreparedFrame
  root: HTMLElement
  frame: HTMLIFrameElement
  watchdog: ReadyWatchdog
  ready: boolean
  loads: number
  contentHeight: number
  restoreScroll: (() => void) | null
  a11y: A11yHandle | null
  cleanups: Array<() => void>
}

/** Random numbers for the nonce: the browser's generator when it has one. */
function randomFrom(win: Window, ports: Ports): () => number {
  const crypto = (win as unknown as { crypto?: { getRandomValues?: (a: Uint32Array) => Uint32Array } }).crypto
  if (crypto && typeof crypto.getRandomValues === 'function') {
    return () => crypto.getRandomValues!(new Uint32Array(1))[0] / 4294967296
  }
  return () => ports.random()
}

/** True when the page itself sits in a frame of another site: nothing is drawn there (an attacker's page could cover a button of ours). */
export function framedByOtherSite(win: Window): boolean {
  try {
    if (win.top === win) return false
    void (win.top as Window).location.href
    return false
  } catch {
    return true
  }
}

function viewportHeight(win: Window): number {
  const visual = (win as unknown as { visualViewport?: { height: number } }).visualViewport
  return visual && visual.height > 0 ? visual.height : win.innerHeight
}

export class InAppWebHost {
  private active: Active | null = null
  private readonly win: Window

  constructor(private readonly options: WebHostOptions) {
    this.win = options.window || (globalThis as unknown as { window: Window }).window
  }

  isShowing(): boolean {
    return this.active !== null
  }

  /** The frame of the message on the screen, for tests and for the host of the focus. */
  frameElement(): HTMLIFrameElement | null {
    return this.active ? this.active.frame : null
  }

  show(request: ShowRequest): void {
    const { sink, ports } = this.options
    if (this.active) this.hide()
    if (runCustomRenderer(this.options.renderer ? this.options.renderer() : null, request, sink)) return
    if (framedByOtherSite(this.win)) {
      sink.reportRenderFailed('embedded_frame')
      return
    }
    let prepared: PreparedFrame
    try {
      prepared = prepareFrame(request, randomFrom(this.win, ports), { reducedMotion: this.reducedMotion() })
    } catch (e) {
      if (e instanceof HostRefusal) {
        sink.reportRenderFailed(e.code)
        return
      }
      throw e
    }

    const doc = this.win.document
    const format = prepared.rendered.format
    const frame = doc.createElement('iframe')
    // The attribute is exactly this and nothing more: no allow-same-origin, allow-popups, allow-top-navigation or allow-forms (IAM-14.2).
    frame.setAttribute('sandbox', 'allow-scripts')
    frame.setAttribute('referrerpolicy', 'no-referrer')
    frame.setAttribute('title', request.campaignName || 'Message')
    frame.srcdoc = prepared.html
    const root = doc.createElement('div')
    root.setAttribute('data-espresso-inapp', format)
    this.applyLayout(root, frame, prepared)
    root.appendChild(frame)

    const watchdog = createReadyWatchdog(ports, () => this.onNoReady())
    const active: Active = { request, prepared, root, frame, watchdog, ready: false, loads: 0, contentHeight: 0, restoreScroll: null, a11y: null, cleanups: [] }
    this.active = active

    const onMessage = (event: MessageEvent): void => this.onMessage(active, event)
    this.win.addEventListener('message', onMessage)
    active.cleanups.push(() => this.win.removeEventListener('message', onMessage))
    const onLoad = (): void => this.onLoad(active)
    frame.addEventListener('load', onLoad)
    const onResize = (): void => this.applyHeight(active)
    this.win.addEventListener('resize', onResize)
    active.cleanups.push(() => this.win.removeEventListener('resize', onResize))
    const visual = (this.win as unknown as { visualViewport?: EventTarget }).visualViewport
    if (visual) {
      visual.addEventListener('resize', onResize)
      active.cleanups.push(() => visual.removeEventListener('resize', onResize))
    }
    if ((format === 'modal' || format === 'bottom_sheet') && prepared.rendered.dismiss.backdrop) {
      const onBackdrop = (event: Event): void => {
        if (event.target === root) this.options.sink.dismiss('backdrop')
      }
      root.addEventListener('click', onBackdrop)
    }

    if (format === 'banner_top') doc.body.insertBefore(root, doc.body.firstChild)
    else doc.body.appendChild(root)
    if (format !== 'banner_top' && format !== 'banner_bottom') active.restoreScroll = this.lockScroll()
    active.a11y = attachA11y({ win: this.win, root, frame, rendered: prepared.rendered, nonce: prepared.nonce, sink, ports })
  }

  hide(): void {
    const active = this.active
    if (!active) return
    this.active = null
    active.watchdog.cancel()
    for (const undo of active.cleanups) undo()
    if (active.a11y) active.a11y.detach()
    if (active.restoreScroll) active.restoreScroll()
    this.remove(active.root)
  }

  /** The message goes out softly, or at once when the person asked for no motion (or the browser cannot say) (IAM-15.4). */
  private remove(root: HTMLElement): void {
    if (!root.parentNode) return
    if (this.reducedMotion()) {
      root.parentNode.removeChild(root)
      return
    }
    root.style.transition = 'opacity ' + EXIT_MS + 'ms ease-out'
    root.style.pointerEvents = 'none'
    root.style.opacity = '0'
    this.options.ports.setTimer(() => {
      if (root.parentNode) root.parentNode.removeChild(root)
    }, EXIT_MS)
  }

  destroy(): void {
    this.hide()
  }

  // ---- private ----

  /** True unless the browser says the person is fine with motion: a browser that cannot say gets none. */
  private reducedMotion(): boolean {
    const match = (this.win as unknown as { matchMedia?: (q: string) => { matches: boolean } }).matchMedia
    try {
      return !(typeof match === 'function' && match.call(this.win, '(prefers-reduced-motion: reduce)').matches === false)
    } catch {
      return true
    }
  }

  private lockScroll(): () => void {
    const html = this.win.document.documentElement
    const previous = html.style.overflow
    html.style.overflow = 'hidden'
    return () => {
      if (html.style.overflow === 'hidden') html.style.overflow = previous
    }
  }

  private applyLayout(root: HTMLElement, frame: HTMLIFrameElement, prepared: PreparedFrame): void {
    const { rendered } = prepared
    const width = 'min(' + rendered.maxWidth + 'px,100%)'
    const backdrop = 'background:rgba(0,0,0,' + rendered.backdropOpacity + ');'
    const fixed = 'position:fixed;z-index:' + Z_INDEX + ';'
    switch (rendered.format) {
      case 'modal':
        root.style.cssText = fixed + 'top:0;right:0;bottom:0;left:0;display:flex;align-items:center;justify-content:center;box-sizing:border-box;padding:16px;' + backdrop
        frame.style.cssText = FRAME_BASE + 'visibility:hidden;width:' + width + ';height:0;'
        break
      case 'bottom_sheet':
        root.style.cssText = fixed + 'top:0;right:0;bottom:0;left:0;display:flex;align-items:flex-end;justify-content:center;box-sizing:border-box;' + backdrop
        frame.style.cssText = FRAME_BASE + 'visibility:hidden;width:' + width + ';height:0;'
        break
      case 'fullscreen':
        root.style.cssText = fixed + 'top:0;right:0;bottom:0;left:0;'
        frame.style.cssText = FRAME_BASE + 'visibility:hidden;width:100%;height:100%;'
        break
      case 'banner_top':
        root.style.cssText = fixed + 'top:0;right:0;left:0;'
        frame.style.cssText = FRAME_BASE + 'visibility:hidden;width:100%;height:0;'
        break
      case 'banner_bottom':
        root.style.cssText = fixed + 'bottom:0;right:0;left:0;'
        frame.style.cssText = FRAME_BASE + 'visibility:hidden;width:100%;height:0;'
        break
    }
  }

  private applyHeight(active: Active): void {
    if (active.prepared.rendered.format === 'fullscreen' || this.active !== active) return
    active.frame.style.height = cappedHeight(active.contentHeight, viewportHeight(this.win)) + 'px'
  }

  private onNoReady(): void {
    const active = this.active
    if (!active) return
    this.hide()
    this.options.sink.reportRenderFailed('render_timeout')
  }

  private onLoad(active: Active): void {
    active.loads += 1
    if (active.loads < 2 || this.active !== active) return
    // The frame loaded a second page: it navigated, which a card with no link and no form cannot do by itself. Take it down.
    const wasReady = active.ready
    this.hide()
    if (wasReady) {
      this.options.sink.reportError('frame_navigated')
      this.options.sink.dismiss('programmatic')
    } else {
      this.options.sink.reportRenderFailed('frame_navigated')
    }
  }

  private onMessage(active: Active, event: MessageEvent): void {
    if (this.active !== active) return
    // Only the window of the frame this host created: not the page, not another frame, not an extension.
    if (!isFromFrame(event.source, active.frame.contentWindow)) return
    const message = parseFrameMessage(event.data, active.prepared.nonce)
    if (!message) return
    switch (message.t) {
      case 'ready':
        if (!active.watchdog.ready()) return
        active.ready = true
        active.frame.style.visibility = 'visible'
        this.applyHeight(active)
        this.options.sink.reportDisplayed()
        if (active.a11y) active.a11y.onReady()
        return
      case 'size':
        active.contentHeight = message.height
        this.applyHeight(active)
        return
      case 'action':
      case 'dismiss':
        if (active.ready) routeFrameMessage(message, active.prepared.rendered, this.options.sink)
        return
      case 'focus_edge':
        if (active.ready && active.a11y) active.a11y.onEdge(message.edge)
        return
      default:
        return
    }
  }
}
