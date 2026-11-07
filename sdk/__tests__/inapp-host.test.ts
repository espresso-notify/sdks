/**
 * @jest-environment jsdom
 */
// feature: inapp.host
//
// The React Native host: a locked-down WebView inside a Modal or an absolute View (IAM-14.3, IAM-14.5, IAM-14.8, IAM-14.9, IAM-15.1, IAM-15.8, IAM-08.10,
// IAM-27.2). react-native and react-native-webview are replaced by fakes that keep the props they receive, so what the spec fixes can be read exactly.
import * as React from 'react'
import { act, render } from '@testing-library/react'
import { InAppNativeHost, WEBVIEW_LOCKDOWN } from '../src/inapp/Host'
import type { NativeModules } from '../src/inapp/Host'
// The engine is not part of the copy of the core in the SDK yet (it joins with the public API); the test reaches it in the source of the core.
import { createScheduler } from '../../sdk-core/src/inapp/scheduler'
import { createMemoryStorage } from '../../sdk-core/src/storage'
import type { HostSink, ShowRequest } from '../src/core/inapp-render'
import type { Ports } from '../src/core/ports'
import type { Bundle, BundleItem, DeviceFacts, InAppDocument } from '../src/core/inapp/types'

const device: DeviceFacts = { platform: 'ios', locale: 'en-US', permission: 'default', appVersion: '2.0.0' }

interface Fakes {
  webview: any
  webRef: { postMessage: jest.Mock }
  modal: any
  views: any[]
  pressable: any
  native: NativeModules
  accessibility: { reduceMotion: boolean; screenReader: boolean; focused: number[]; listeners: Array<(on: boolean) => void>; removed: number }
  WebView: React.ComponentType<any>
}

function fakes(): Fakes {
  const state = { reduceMotion: false, screenReader: false, focused: [] as number[], listeners: [] as Array<(on: boolean) => void>, removed: 0 }
  const f: Fakes = { webview: null, webRef: { postMessage: jest.fn() }, modal: null, views: [], pressable: null, accessibility: state, native: null as any, WebView: null as any }
  f.WebView = React.forwardRef((props: any, ref: any) => {
    f.webview = props
    React.useImperativeHandle(ref, () => f.webRef)
    return React.createElement('div', { 'data-testid': 'webview' })
  })
  const Modal = (props: any) => {
    f.modal = props
    return props.visible ? React.createElement('div', { 'data-testid': 'modal' }, props.children) : null
  }
  const View = React.forwardRef((props: any, ref: any) => {
    f.views.push(props)
    return React.createElement('div', { ref, 'data-testid': props.testID, onTouchStart: props.onTouchStart, onTouchEnd: props.onTouchEnd, onTouchCancel: props.onTouchCancel }, props.children)
  })
  const Pressable = (props: any) => {
    f.pressable = props
    return React.createElement('div', { 'data-testid': 'backdrop', onClick: props.onPress })
  }
  f.native = {
    Modal,
    View,
    Pressable,
    AccessibilityInfo: {
      isReduceMotionEnabled: async () => state.reduceMotion,
      isScreenReaderEnabled: async () => state.screenReader,
      addEventListener: (_name: string, handler: (on: boolean) => void) => {
        state.listeners.push(handler)
        return { remove: () => void (state.removed += 1) }
      },
      setAccessibilityFocus: (tag: number) => void state.focused.push(tag),
    },
    useWindowDimensions: () => ({ width: 390, height: 800 }),
    findNodeHandle: () => 77,
  } as unknown as NativeModules
  return f
}

class Timers {
  nowMs = 5_000_000
  private seq = 1
  list: Array<{ id: number; at: number; fn: () => void }> = []
  ports(): Ports {
    return {
      now: () => this.nowMs,
      setTimer: (fn, ms) => {
        const id = this.seq++
        this.list.push({ id, at: this.nowMs + ms, fn })
        return id
      },
      clearTimer: (h) => void (this.list = this.list.filter((t) => t.id !== h)),
      random: () => 0.25,
      uuid: () => '00000000-0000-4000-8000-000000000000',
      fetch: async () => {
        throw new Error('no network')
      },
    }
  }
  advance(ms: number): void {
    const target = this.nowMs + ms
    for (;;) {
      const due = this.list.filter((t) => t.at <= target).sort((a, b) => a.at - b.at)[0]
      if (!due) break
      this.list = this.list.filter((t) => t.id !== due.id)
      this.nowMs = Math.max(this.nowMs, due.at)
      due.fn()
    }
    this.nowMs = target
  }
}

function sinkSpy(): HostSink & { calls: Array<[string, ...unknown[]]> } {
  const calls: Array<[string, ...unknown[]]> = []
  return {
    calls,
    reportDisplayed: () => void calls.push(['displayed']),
    reportRenderFailed: (c) => void calls.push(['renderFailed', c]),
    reportError: (c) => void calls.push(['error', c]),
    dismiss: (r) => void calls.push(['dismiss', r]),
    setInteraction: (a) => void calls.push(['interaction', a]),
    setScreenReader: (a) => void calls.push(['screenReader', a]),
    runButton: (id) => void calls.push(['button', id]),
  }
}

function message(format: InAppDocument['format'] = 'modal', extra: Record<string, unknown> = {}, blocks?: any[]): InAppDocument {
  return {
    schema: 1,
    format,
    dismiss: { mode: 'dismissible', backdrop: true, escape: true, swipe: true },
    blocks: blocks || [
      { id: 'close1', type: 'close' },
      { id: 't1', type: 'title', text: 'Hello' },
      { id: 'b1', type: 'button', label: 'One', action: { type: 'dismiss' } },
      { id: 'b2', type: 'button', label: 'Two', action: { type: 'request_push_permission' } },
    ],
    ...extra,
  } as InAppDocument
}
const req = (over: Partial<ShowRequest> = {}): ShowRequest => ({ content: message(), images: {}, device, campaignName: 'Welcome tour', ...over })
const nonceOf = (html: string): string => /<script nonce="([^"]+)">/.exec(html)![1]
const wire = (f: Fakes, body: Record<string, unknown>, nonce?: string) => ({ nativeEvent: { data: JSON.stringify({ v: 1, n: nonce || nonceOf(f.webview.source.html), ...body }) } })

async function mount(f: Fakes, sink: HostSink, timers: Timers, request: ShowRequest | null, extra: Record<string, unknown> = {}) {
  const element = (r: ShowRequest | null) => React.createElement(InAppNativeHost, { request: r, sink, ports: timers.ports(), native: f.native, loadWebView: () => f.WebView, ...extra })
  let view: ReturnType<typeof render>
  await act(async () => {
    view = render(element(request))
  })
  return {
    view: view!,
    update: async (r: ShowRequest | null) => {
      await act(async () => {
        view.rerender(element(r))
      })
    },
  }
}
async function send(f: Fakes, body: Record<string, unknown>, nonce?: string): Promise<void> {
  await act(async () => {
    f.webview.onMessage(wire(f, body, nonce))
  })
}
const ready = async (f: Fakes, height = 300): Promise<void> => {
  await send(f, { t: 'size', height })
  await send(f, { t: 'ready' })
}

describe('the WebView is locked down (IAM-14.3)', () => {
  it('receives exactly the properties of the spec and no injected script', async () => {
    const f = fakes()
    await mount(f, sinkSpy(), new Timers(), req())
    const p = f.webview
    expect(p.originWhitelist).toEqual(['about:blank'])
    expect(p.allowFileAccess).toBe(false)
    expect(p.allowFileAccessFromFileURLs).toBe(false)
    expect(p.allowUniversalAccessFromFileURLs).toBe(false)
    expect(p.mixedContentMode).toBe('never')
    expect(p.incognito).toBe(true)
    expect(p.setSupportMultipleWindows).toBe(false)
    expect(p.domStorageEnabled).toBe(false)
    expect(p.cacheEnabled).toBe(false)
    expect(p.sharedCookiesEnabled).toBe(false)
    expect(p.thirdPartyCookiesEnabled).toBe(false)
    expect(p.javaScriptEnabled).toBe(true)
    expect(p.geolocationEnabled).toBe(false)
    expect(p.allowsLinkPreview).toBe(false)
    for (const key of Object.keys(WEBVIEW_LOCKDOWN)) expect(p).toHaveProperty(key, (WEBVIEW_LOCKDOWN as Record<string, unknown>)[key])
    for (const forbidden of ['injectedJavaScript', 'injectedJavaScriptBeforeContentLoaded', 'injectedJavaScriptForMainFrameOnly', 'injectedJavaScriptBeforeContentLoadedForMainFrameOnly', 'userAgent', 'applicationNameForUserAgent', 'allowingReadAccessToURL']) {
      expect(p).not.toHaveProperty(forbidden)
    }
    expect(Object.keys(p.source)).toEqual(['html'])
    expect(p.source.html).toContain("default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'nonce-")
    expect(typeof p.onMessage).toBe('function')
    expect(typeof p.onShouldStartLoadWithRequest).toBe('function')
  })

  it('refuses every navigation after the first load, and a first load that is not the page', async () => {
    const f = fakes()
    await mount(f, sinkSpy(), new Timers(), req())
    const should = f.webview.onShouldStartLoadWithRequest
    expect(should({ url: 'about:blank' })).toBe(true)
    expect(should({ url: 'about:blank' })).toBe(false)
    expect(should({ url: 'https://example.com/phish' })).toBe(false)
    expect(should({ url: 'javascript:alert(1)' })).toBe(false)
    expect(should({})).toBe(false)
    const other = fakes()
    await mount(other, sinkSpy(), new Timers(), req())
    expect(other.webview.onShouldStartLoadWithRequest({ url: 'https://example.com' })).toBe(false)
    expect(other.webview.onShouldStartLoadWithRequest({ url: 'about:blank' })).toBe(false)
  })

  it('reads only messages the bridge accepts', async () => {
    const f = fakes()
    const sink = sinkSpy()
    await mount(f, sink, new Timers(), req())
    const post = async (data: unknown) => act(async () => f.webview.onMessage({ nativeEvent: { data } }))
    const n = nonceOf(f.webview.source.html)
    await post('not json')
    await post(JSON.stringify([1, 2]))
    await post(JSON.stringify({ v: 1, n, t: 'ready', extra: 1 }))
    await post(JSON.stringify({ v: 1, n: 'ZZZZZZZZZZZZZZZZZZZZZZZZ', t: 'ready' }))
    await post(JSON.stringify({ v: 2, n, t: 'ready' }))
    await post(JSON.stringify({ v: 1, n, t: 'navigate', url: 'https://x' }))
    await post({ v: 1, n, t: 'ready' })
    await post(undefined)
    await act(async () => f.webview.onMessage(undefined))
    expect(sink.calls).toEqual([])
    await send(f, { t: 'ready' })
    expect(sink.calls).toEqual([['displayed']])
  })
})

describe('what the card can ask for', () => {
  it('runs the button the card drew, only after ready, and reports the dismissals the message allows', async () => {
    const f = fakes()
    const sink = sinkSpy()
    await mount(f, sink, new Timers(), req({ content: message('modal', { dismiss: { mode: 'dismissible', escape: false } }) }))
    await send(f, { t: 'action', button_id: 'b1' })
    await send(f, { t: 'dismiss', reason: 'close_button' })
    expect(sink.calls).toEqual([])
    await ready(f)
    sink.calls.length = 0
    await send(f, { t: 'action', button_id: 'b2' })
    await send(f, { t: 'action', button_id: 'nope' })
    await send(f, { t: 'dismiss', reason: 'escape' })
    await send(f, { t: 'dismiss', reason: 'swipe' })
    await send(f, { t: 'dismiss', reason: 'close_button' })
    expect(sink.calls).toEqual([['button', 'b2'], ['dismiss', 'close_button']])
  })

  it('accepts the swipe of a bottom sheet that allows it', async () => {
    const f = fakes()
    const sink = sinkSpy()
    await mount(f, sink, new Timers(), req({ content: message('bottom_sheet') }))
    await ready(f)
    sink.calls.length = 0
    await send(f, { t: 'dismiss', reason: 'swipe' })
    expect(sink.calls).toEqual([['dismiss', 'swipe']])
  })

  it('records the impression once, when the page says ready, and is not shown before', async () => {
    const f = fakes()
    const sink = sinkSpy()
    await mount(f, sink, new Timers(), req())
    expect(f.views.find((v) => v.accessibilityViewIsModal).style.opacity).toBe(0)
    await ready(f)
    await send(f, { t: 'ready' })
    expect(sink.calls).toEqual([['displayed']])
    expect(f.views[f.views.length - 1].style.opacity).toBe(1)
  })

  it('sizes the card to the content up to 90% of the window', async () => {
    const f = fakes()
    await mount(f, sinkSpy(), new Timers(), req())
    await ready(f, 300)
    const card = () => f.views.filter((v) => v.accessibilityViewIsModal).pop()
    expect(card().style.height).toBe(300)
    await send(f, { t: 'size', height: 5000 })
    expect(card().style.height).toBe(720)
    expect(card().style.width).toBe(358)
  })
})

describe('a page that does not answer, an image that is missing, a document that is refused (IAM-14.5)', () => {
  it('is taken down after 2 seconds with render_timeout and no impression', async () => {
    const f = fakes()
    const sink = sinkSpy()
    const timers = new Timers()
    const { view } = await mount(f, sink, timers, req())
    expect(view.queryByTestId('webview')).not.toBeNull()
    await act(async () => timers.advance(1999))
    expect(sink.calls).toEqual([])
    await act(async () => timers.advance(1))
    expect(sink.calls).toEqual([['renderFailed', 'render_timeout']])
    expect(view.queryByTestId('webview')).toBeNull()
  })

  it('does not time out once ready came, and a late ready after the timeout is ignored', async () => {
    const f = fakes()
    const sink = sinkSpy()
    const timers = new Timers()
    await mount(f, sink, timers, req())
    await act(async () => timers.advance(1000))
    await send(f, { t: 'ready' })
    await act(async () => timers.advance(5000))
    expect(sink.calls).toEqual([['displayed']])
  })

  it('does not draw a message whose image is missing, or a document the renderer refuses', async () => {
    const f = fakes()
    const sink = sinkSpy()
    const missing = await mount(f, sink, new Timers(), req({ content: message('modal', {}, [{ id: 'i', type: 'image', asset_id: 'a1', alt: 'x' }]) }))
    expect(sink.calls).toEqual([['renderFailed', 'render_timeout']])
    expect(missing.view.queryByTestId('webview')).toBeNull()
    sink.calls.length = 0
    await missing.update(req({ content: message('modal', {}, [{ id: 't', type: 'title', text: 'Hi {{name}}' }]) }))
    expect(sink.calls).toEqual([['renderFailed', 'render_invalid']])
  })
})

describe('without react-native-webview, or with a renderer of the app (IAM-14.8, IAM-14.9)', () => {
  it('turns the in-app off with webview_missing once and keeps going quietly', async () => {
    const f = fakes()
    const sink = sinkSpy()
    const timers = new Timers()
    const { update } = await mount(f, sink, timers, req(), { loadWebView: () => null })
    expect(sink.calls).toEqual([['renderFailed', 'webview_missing']])
    await update(null)
    await update(req({ campaignName: 'Second' }))
    expect(sink.calls).toEqual([['renderFailed', 'webview_missing'], ['dismiss', 'programmatic']])
    expect(f.webview).toBeNull()
  })

  it('creates no WebView when the app registered a renderer, and does not even look for the package', async () => {
    const f = fakes()
    const sink = sinkSpy()
    const renderer = jest.fn()
    const loadWebView = jest.fn(() => f.WebView)
    const { view } = await mount(f, sink, new Timers(), req(), { renderer: () => renderer, loadWebView })
    expect(renderer).toHaveBeenCalledTimes(1)
    expect(renderer.mock.calls[0][0].document.blocks[1].text).toBe('Hello')
    expect(loadWebView).not.toHaveBeenCalled()
    expect(f.webview).toBeNull()
    expect(view.queryByTestId('webview')).toBeNull()
    expect(sink.calls).toEqual([])
  })

  it('uses the WebView again once the renderer is gone', async () => {
    const f = fakes()
    let renderer: any = jest.fn()
    const { update } = await mount(f, sinkSpy(), new Timers(), null, { renderer: () => renderer })
    renderer = null
    await update(req())
    expect(f.webview).not.toBeNull()
  })
})

describe('the Modal, the back button and the backdrop (IAM-15.8, IAM-27.2)', () => {
  it.each(['modal', 'fullscreen', 'bottom_sheet'] as const)('%s lives in a Modal; the Android back button dismisses with back', async (format) => {
    const f = fakes()
    const sink = sinkSpy()
    const { view } = await mount(f, sink, new Timers(), req({ content: message(format) }))
    expect(view.queryByTestId('modal')).not.toBeNull()
    expect(f.modal.transparent).toBe(true)
    f.modal.onRequestClose()
    expect(sink.calls).toEqual([['dismiss', 'back']])
  })

  it('ignores the back button on a blocking message', async () => {
    const f = fakes()
    const sink = sinkSpy()
    await mount(f, sink, new Timers(), req({ content: message('fullscreen', { dismiss: { mode: 'blocking', backdrop: false, escape: false, swipe: false } }) }))
    f.modal.onRequestClose()
    expect(sink.calls).toEqual([])
  })

  it('dismisses with backdrop on a tap on the backdrop that the message allows, and not otherwise; fullscreen has none', async () => {
    const f = fakes()
    const sink = sinkSpy()
    const { view, update } = await mount(f, sink, new Timers(), req())
    view.getByTestId('backdrop').click()
    expect(sink.calls).toEqual([['dismiss', 'backdrop']])
    sink.calls.length = 0
    await update(null)
    await update(req({ content: message('modal', { dismiss: { mode: 'dismissible', backdrop: false } }) }))
    view.getByTestId('backdrop').click()
    expect(sink.calls).toEqual([])
    await update(null)
    await update(req({ content: message('fullscreen') }))
    expect(view.queryByTestId('backdrop')).toBeNull()
  })

  it('draws a banner in an absolute View, with no Modal and no back button', async () => {
    for (const [format, edge] of [['banner_top', 'top'], ['banner_bottom', 'bottom']] as const) {
      const f = fakes()
      const sink = sinkSpy()
      const { view } = await mount(f, sink, new Timers(), req({ content: message(format) }))
      expect(f.modal).toBeNull()
      expect(view.queryByTestId('modal')).toBeNull()
      const wrapper = f.views.find((v) => v.testID === 'espresso-inapp-banner')
      expect(wrapper.pointerEvents).toBe('box-none')
      expect(wrapper.style.position).toBe('absolute')
      expect(wrapper.style[edge]).toBe(0)
      expect(wrapper.style.left).toBe(0)
      expect(wrapper.style.right).toBe(0)
    }
  })

  it('fades in unless the person asked to reduce motion, and draws no animation in the page then', async () => {
    const on = fakes()
    on.accessibility.reduceMotion = true
    await mount(on, sinkSpy(), new Timers(), req())
    expect(on.modal.animationType).toBe('none')
    expect(on.webview.source.html).not.toContain('@keyframes')
    const off = fakes()
    await mount(off, sinkSpy(), new Timers(), req())
    expect(off.modal.animationType).toBe('fade')
    expect(off.webview.source.html).toContain('@keyframes esp-in')
  })
})

describe('accessibility and the countdown (IAM-15.1, IAM-08.10)', () => {
  it('puts the accessibility focus on the card and asks the page to focus its title, when ready', async () => {
    const f = fakes()
    await mount(f, sinkSpy(), new Timers(), req())
    await send(f, { t: 'ready' })
    expect(f.accessibility.focused).toEqual([77])
    expect(f.webRef.postMessage).toHaveBeenCalledTimes(1)
    const sent = JSON.parse(f.webRef.postMessage.mock.calls[0][0])
    expect(sent).toEqual({ v: 1, n: nonceOf(f.webview.source.html), t: 'focus', where: 'initial' })
  })

  it('moves no focus for a banner', async () => {
    const f = fakes()
    await mount(f, sinkSpy(), new Timers(), req({ content: message('banner_top') }))
    await send(f, { t: 'ready' })
    expect(f.accessibility.focused).toEqual([])
    expect(f.webRef.postMessage).not.toHaveBeenCalled()
  })

  it('tells the engine about the screen reader, now and when it changes, and stops listening', async () => {
    const f = fakes()
    f.accessibility.screenReader = true
    const sink = sinkSpy()
    const { view } = await mount(f, sink, new Timers(), req())
    expect(sink.calls).toEqual([['screenReader', true]])
    await act(async () => f.accessibility.listeners[0](false))
    expect(sink.calls[sink.calls.length - 1]).toEqual(['screenReader', false])
    view.unmount()
    expect(f.accessibility.removed).toBe(1)
  })

  it('pauses the countdown while a finger is on the message', async () => {
    const f = fakes()
    const sink = sinkSpy()
    const { view } = await mount(f, sink, new Timers(), req())
    await ready(f)
    sink.calls.length = 0
    const card = view.getAllByTestId('webview')[0].parentElement as HTMLElement
    card.dispatchEvent(new Event('touchstart', { bubbles: true }))
    card.dispatchEvent(new Event('touchend', { bubbles: true }))
    card.dispatchEvent(new Event('touchstart', { bubbles: true }))
    card.dispatchEvent(new Event('touchcancel', { bubbles: true }))
    expect(sink.calls).toEqual([['interaction', true], ['interaction', false], ['interaction', true], ['interaction', false]])
  })
})

describe('with the engine behind it', () => {
  it('emits didDisplay with timing_ms once the page is ready, and click and didDismiss for a button', async () => {
    const f = fakes()
    const timers = new Timers()
    const ports = timers.ports()
    const emitted: Array<[string, any]> = []
    const doc = message('modal')
    let setRequest: (r: ShowRequest | null) => Promise<void> = async () => undefined
    const item: BundleItem = {
      id: 'camp-1', version: 1, content_hash: 'h', content_url: 'https://cdn.example/h.json', asset_urls: [], assets: {}, kit: {}, triggers: [{ type: 'session_start' }],
      targeting: {}, controls: {}, priority: 'normal', variant: '', control: false, state: null, conversion: null,
    }
    const scheduler = createScheduler({
      ports,
      store: { getDocument: async () => doc, isReady: async () => true },
      facts: () => device,
      serverNow: () => ports.now(),
      state: createMemoryStorage(),
      record: () => undefined,
      emit: (name, payload) => void emitted.push([String(name), payload]),
      display: (request) => void setRequest({ content: request.content, images: {}, device, campaignName: 'Welcome tour' }),
      hide: () => void setRequest(null),
    })
    const host = await mount(f, { ...sinkSpy(), reportDisplayed: () => scheduler.reportDisplayed(), reportRenderFailed: (c) => scheduler.reportRenderFailed(c), reportError: (c) => scheduler.reportError(c), dismiss: (r) => scheduler.dismiss(r), setInteraction: (a) => scheduler.setInteraction(a), setScreenReader: (a) => scheduler.setScreenReader(a), runButton: (id) => scheduler.reportClick(id, 'dismiss') }, timers, null)
    setRequest = host.update
    const bundle: Bundle = { version: 'v1', server_time: new Date(ports.now()).toISOString(), settings: { paused: false, min_interval_seconds: 30, daily_cap: null }, campaigns: [item], grants: [] }
    await act(async () => {
      await scheduler.setBundle(bundle)
      scheduler.markReady()
      scheduler.trigger({ type: 'session_start' })
      for (let i = 0; i < 40; i++) await Promise.resolve()
    })
    expect(emitted.map((e) => e[0])).toContain('willDisplay')
    expect(emitted.map((e) => e[0])).not.toContain('didDisplay')
    timers.nowMs += 120
    await ready(f)
    const displayed = emitted.find((e) => e[0] === 'didDisplay')!
    expect(displayed[1].campaignId).toBe('camp-1')
    expect(typeof displayed[1].timing_ms).toBe('number')
    expect(displayed[1].timing_ms).toBeGreaterThanOrEqual(120)
    await send(f, { t: 'action', button_id: 'b1' })
    await send(f, { t: 'dismiss', reason: 'close_button' })
    expect(emitted.map((e) => e[0])).toEqual(expect.arrayContaining(['click', 'didDismiss']))
    expect(emitted.find((e) => e[0] === 'didDismiss')![1].reason).toBe('close_button')
  })
})
