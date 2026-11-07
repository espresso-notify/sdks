import type { BundleKit, DeviceFacts, DismissReason, InAppDocument } from '../inapp/types'
import type { FrameDismissReason, FrameMessage } from './bridge'
import { buildFrameDocument } from './frame'
import { INAPP_MAX_HEIGHT_RATIO, pickLocale, renderMessage } from './render'
import type { RenderedMessage } from './render'
import { RenderInvalid, assertNonce, newNonce, parseVariables, substituteVariables } from './safety'
import { readKitTokens } from './tokens'

/**
 * What the two hosts (web iframe, React Native WebView) share: the request to show a message, the sink the host reports to, the preparation of the
 * frame, the rules for what a frame may ask for, and the object handed to a custom renderer (IAM-14.8). The hosts only draw and wire events.
 */

/** Everything a host needs to show one message. The wiring builds it from the request of the scheduler and the cache. */
export interface ShowRequest {
  /** The document of the message (named `content` as in the request of the scheduler: the import guard of the core reserves the word `document`). */
  content: InAppDocument
  kit?: BundleKit
  campaignName?: string
  /** The images of the document as `data:` addresses, by asset id; a missing one is `render_timeout` (IAM-14.5). */
  images: Record<string, string>
  variables?: Record<string, unknown>
  event?: Record<string, unknown>
  device: DeviceFacts
  /** The theme the app forces (`colorScheme`); the system's otherwise. */
  colorScheme?: 'light' | 'dark'
  /** Seconds until the message closes by itself, or 0; the scheduler runs the timer. */
  autoDismissSeconds?: number
}

/** What a host tells the engine. The scheduler implements all of it, `runButton` is the action executor. */
export interface HostSink {
  reportDisplayed(): void
  reportRenderFailed(code: string): void
  reportError(code: string): void
  dismiss(reason: DismissReason): void
  setInteraction(active: boolean): void
  setScreenReader(on: boolean): void
  runButton(buttonId: string): void
}

/** The host cannot show the message; `code` is what the `error` event carries. */
export class HostRefusal extends Error {
  readonly code: string
  constructor(code: string, detail = '') {
    super('host refused: ' + code + (detail ? ' (' + detail + ')' : ''))
    this.code = code
    Object.setPrototypeOf(this, HostRefusal.prototype)
  }
}

export interface PreparedFrame {
  rendered: RenderedMessage
  nonce: string
  html: string
}

/**
 * Renders the message and builds the page of its frame with a nonce made for this frame. An image that is not in the cache is `render_timeout` (the
 * message is never shown half-drawn, IAM-14.5); a document the renderer refuses is `render_invalid`.
 */
export function prepareFrame(request: ShowRequest, random: () => number, options: { reducedMotion?: boolean } = {}): PreparedFrame {
  const nonce = newNonce(random)
  assertNonce(nonce)
  try {
    const rendered = renderMessage(request.content, request.kit, {
      locale: request.device.locale,
      theme: request.colorScheme || 'auto',
      reducedMotion: options.reducedMotion === true,
      campaignName: request.campaignName,
      device: request.device,
      images: request.images,
      variables: request.variables,
      event: request.event,
    })
    return { rendered, nonce, html: buildFrameDocument(rendered, nonce) }
  } catch (e) {
    if (e instanceof RenderInvalid) throw new HostRefusal(e.reason === 'image_missing' ? 'render_timeout' : 'render_invalid', e.reason)
    throw e
  }
}

/** Whether the message allows this dismissal: the close control always, Escape and the swipe only when the document says so. */
export function frameDismissAllowed(reason: FrameDismissReason, rendered: RenderedMessage): boolean {
  if (reason === 'close_button') return rendered.dismiss.mode !== 'blocking'
  if (reason === 'escape') return rendered.dismiss.escape
  return rendered.dismiss.swipe && rendered.format === 'bottom_sheet'
}

/**
 * The messages that act on the engine: a button the card drew is run, a dismissal the message allows is reported. `ready`, `size` and `focus_edge`
 * belong to the host. Returns whether the engine was told.
 */
export function routeFrameMessage(message: FrameMessage, rendered: RenderedMessage, sink: HostSink): boolean {
  if (message.t === 'action') {
    if (rendered.buttons.indexOf(message.button_id) < 0) return false
    sink.runButton(message.button_id)
    return true
  }
  if (message.t === 'dismiss') {
    if (!frameDismissAllowed(message.reason, rendered)) return false
    sink.dismiss(message.reason)
    return true
  }
  return false
}

/** The height of the frame: the content, but never more than 90% of the window (the card scrolls inside itself beyond it, IAM-15.5). */
export function cappedHeight(contentHeight: number, viewportHeight: number): number {
  return Math.max(0, Math.min(Math.floor(contentHeight), Math.floor(viewportHeight * INAPP_MAX_HEIGHT_RATIO)))
}

// ---- A custom renderer (IAM-14.8) ----

export interface CustomRenderPayload {
  /** The document with the language chosen and the variables filled in (plain text, not escaped: the renderer of the app draws it). */
  'document': InAppDocument
  /** The value each variable took, by `name` or `event.name`. */
  variables: Record<string, string>
  /** The tokens of the kit, `{light, dark}` by name, with the product default for what the kit does not carry. */
  kit: { tokens: Record<string, { light: string; dark: string }>; radius?: number; font_stack?: string; theme_mode?: string }
  /** The `data` of the document. */
  data: Record<string, unknown> | null
}

/** What the renderer of the app calls to tell the engine what happened on its screen. */
export interface CustomRenderControls {
  /** The message is on the screen: the impression is recorded. */
  displayed(): void
  /** A button was activated: its action runs. */
  action(buttonId: string): void
  /** The message is gone (default reason: `programmatic`). */
  dismiss(reason?: DismissReason): void
}

export type CustomRenderer = (payload: CustomRenderPayload, controls: CustomRenderControls) => void

/**
 * Hands the message to the renderer of the app instead of a frame. Returns false when no renderer is registered (the host draws its own), true when
 * the renderer took it; a renderer that throws, or a document that cannot be resolved, is `render_invalid` and the message is not shown.
 */
export function runCustomRenderer(renderer: CustomRenderer | null | undefined, request: ShowRequest, sink: HostSink): boolean {
  if (!renderer) return false
  try {
    renderer(customRenderPayload(request), {
      displayed: () => sink.reportDisplayed(),
      action: (buttonId) => sink.runButton(buttonId),
      dismiss: (reason) => sink.dismiss(reason || 'programmatic'),
    })
  } catch {
    sink.reportRenderFailed('render_invalid')
  }
  return true
}

/** The object a renderer registered with `registerRenderer(fn)` receives instead of a frame. Throws `RenderInvalid` like the renderer does. */
export function customRenderPayload(request: ShowRequest): CustomRenderPayload {
  const tokens = readKitTokens(request.kit)
  if (!tokens) throw new RenderInvalid('kit_invalid', 'kit.tokens')
  const doc = request.content
  const matched = pickLocale(doc.locales, request.device.locale)
  const texts = (matched ? (doc.locales as Record<string, Record<string, Record<string, unknown>>>)[matched] : {}) || {}
  const source = { values: request.variables, event: request.event }
  const used: Record<string, string> = {}
  const fill = (text: string, path: string): string => {
    for (const v of parseVariables(text).variables) {
      const key = v.event ? 'event.' + v.name : v.name
      used[key] = substituteVariables(v.raw, source, path)
    }
    return substituteVariables(text, source, path)
  }
  const walk = (blocks: any[]): any[] =>
    blocks.map((block) => {
      const copy = { ...block }
      for (const field of ['text', 'label', 'alt', 'label_denied']) {
        const replaced = texts[block.id] && texts[block.id][field] !== undefined ? texts[block.id][field] : block[field]
        if (typeof replaced === 'string') copy[field] = fill(replaced, block.id)
      }
      if (block.columns) copy.columns = block.columns.map((column: any[]) => walk(column))
      if (block.buttons) copy.buttons = walk(block.buttons)
      return copy
    })
  const resolved = { ...doc, blocks: walk(doc.blocks) } as InAppDocument
  delete (resolved as Record<string, unknown>).locales
  const kit = request.kit || {}
  return {
    'document': resolved,
    variables: used,
    kit: { tokens: tokens as unknown as Record<string, { light: string; dark: string }>, radius: kit.radius, font_stack: kit.font_stack, theme_mode: kit.theme_mode },
    data: (doc.data as Record<string, unknown> | undefined) || null,
  }
}
