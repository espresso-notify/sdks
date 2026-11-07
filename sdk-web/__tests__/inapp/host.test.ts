/**
 * @jest-environment jsdom
 */
// feature: inapp.host
//
// The web host: a sandboxed iframe, a closed bridge, no network, the page left alone (IAM-14.2, IAM-14.4, IAM-14.5, IAM-14.6, IAM-14.7, IAM-15.3, IAM-15.5).
// jsdom does not load a `srcdoc`, so what the frame says is posted by hand as a browser would deliver it, from the window of the frame.
import { InAppWebHost, framedByOtherSite } from '../../src/inapp/host'
import { FakeTimers, NONCE_RE, fromFrame, message, nonceOf, recordingSink, showRequest } from '../helpers/inapp'

function setup(options: { renderer?: () => any } = {}) {
  const timers = new FakeTimers()
  const sink = recordingSink()
  const host = new InAppWebHost({ ports: timers.ports(), sink, ...options })
  return { timers, sink, host }
}
function post(event: MessageEvent): void {
  window.dispatchEvent(event)
}
function frameOf(host: InAppWebHost): HTMLIFrameElement {
  const frame = host.frameElement()
  if (!frame) throw new Error('no frame')
  return frame
}
function ready(host: InAppWebHost, height = 300): void {
  const frame = frameOf(host)
  post(fromFrame(frame, { t: 'size', height }))
  post(fromFrame(frame, { t: 'ready' }))
}

beforeEach(() => {
  document.body.innerHTML = '<main id="app"><button id="page-button">page</button></main>'
  document.documentElement.removeAttribute('style')
  Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true })
})

describe('the frame (IAM-14.2)', () => {
  it('has the sandbox attribute exactly allow-scripts and carries the policy in its page', () => {
    const { host } = setup()
    host.show(showRequest())
    const frame = frameOf(host)
    expect(frame.getAttribute('sandbox')).toBe('allow-scripts')
    expect((frame.getAttribute('sandbox') || '').split(/\s+/)).toEqual(['allow-scripts'])
    for (const forbidden of ['allow-same-origin', 'allow-popups', 'allow-top-navigation', 'allow-forms', 'allow-modals', 'allow-downloads', 'allow-presentation', 'allow-pointer-lock', 'allow-orientation-lock']) {
      expect(frame.getAttribute('sandbox')).not.toContain(forbidden)
    }
    expect(frame.getAttribute('srcdoc')).toContain("default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'nonce-")
    expect(frame.hasAttribute('src')).toBe(false)
    expect(frame.getAttribute('referrerpolicy')).toBe('no-referrer')
    expect(frame.getAttribute('title')).toBe('Welcome tour')
  })

  it('makes a nonce for every frame', () => {
    const { host } = setup()
    const nonces = new Set<string>()
    for (let i = 0; i < 4; i++) {
      host.show(showRequest())
      const nonce = nonceOf(frameOf(host).srcdoc)
      expect(nonce).toMatch(NONCE_RE)
      nonces.add(nonce)
      host.hide()
    }
    expect(nonces.size).toBe(4)
  })

  it('shows one message at a time and puts the frame in the page', () => {
    const { host } = setup()
    host.show(showRequest())
    const first = frameOf(host)
    host.show(showRequest())
    expect(document.querySelectorAll('iframe').length).toBe(1)
    expect(frameOf(host)).not.toBe(first)
    expect(host.isShowing()).toBe(true)
    host.hide()
    expect(document.querySelectorAll('iframe').length).toBe(0)
    expect(host.isShowing()).toBe(false)
    expect(document.getElementById('page-button')).not.toBeNull()
  })
})

describe('what the frame says (IAM-14.4)', () => {
  it('ignores a message from the page, from another frame or from nowhere', () => {
    const { host, sink } = setup()
    host.show(showRequest())
    const frame = frameOf(host)
    const other = document.createElement('iframe')
    document.body.appendChild(other)
    const body = { v: 1, n: nonceOf(frame.srcdoc), t: 'ready' }
    post(new MessageEvent('message', { data: body, source: window }))
    post(new MessageEvent('message', { data: body, source: other.contentWindow as Window }))
    post(new MessageEvent('message', { data: body }))
    post(new MessageEvent('message', { data: { ...body, t: 'action', button_id: 'b1' }, source: window }))
    expect(sink.calls).toEqual([])
    expect(frame.style.visibility).toBe('hidden')
    post(fromFrame(frame, { t: 'ready' }))
    expect(sink.calls).toEqual([['displayed']])
  })

  it('ignores an unknown message, an extra field, a wrong nonce and a wrong version from the frame itself', () => {
    const { host, sink } = setup()
    host.show(showRequest())
    const frame = frameOf(host)
    post(fromFrame(frame, { t: 'navigate', url: 'https://evil.example' }))
    post(fromFrame(frame, { t: 'ready', extra: 1 }))
    post(fromFrame(frame, { t: 'ready' }, 'ZZZZZZZZZZZZZZZZZZZZZZZZ'))
    post(fromFrame(frame, { t: 'ready', v: 2 }))
    post(new MessageEvent('message', { data: 'ready', source: frame.contentWindow as Window }))
    post(fromFrame(frame, { t: 'action', button_id: 'b'.repeat(33) }))
    expect(sink.calls).toEqual([])
  })

  it('runs the button the frame names, in the same turn as the message, and ignores a button the card does not have', () => {
    const { host, sink } = setup()
    host.show(showRequest())
    ready(host)
    sink.calls.length = 0
    // The permission request needs the user activation of the click that reached the host: the sink is called before the dispatch returns.
    post(fromFrame(frameOf(host), { t: 'action', button_id: 'b2' }))
    expect(sink.calls).toEqual([['button', 'b2']])
    post(fromFrame(frameOf(host), { t: 'action', button_id: 'nope' }))
    expect(sink.calls).toEqual([['button', 'b2']])
  })

  it('does not act before the frame said ready', () => {
    const { host, sink } = setup()
    host.show(showRequest())
    post(fromFrame(frameOf(host), { t: 'action', button_id: 'b1' }))
    post(fromFrame(frameOf(host), { t: 'dismiss', reason: 'close_button' }))
    expect(sink.calls).toEqual([])
  })

  it('reports the dismissals the message allows and refuses the others', () => {
    const { host, sink } = setup()
    host.show(showRequest({ content: message('modal', { dismiss: { mode: 'dismissible', escape: false } }) }))
    ready(host)
    sink.calls.length = 0
    post(fromFrame(frameOf(host), { t: 'dismiss', reason: 'escape' }))
    post(fromFrame(frameOf(host), { t: 'dismiss', reason: 'swipe' }))
    expect(sink.calls).toEqual([])
    post(fromFrame(frameOf(host), { t: 'dismiss', reason: 'close_button' }))
    expect(sink.calls).toEqual([['dismiss', 'close_button']])
  })

  it('records the impression once, when the frame says ready', () => {
    const { host, sink } = setup()
    host.show(showRequest())
    expect(sink.calls).toEqual([])
    ready(host)
    ready(host)
    expect(sink.calls).toEqual([['displayed']])
  })
})

describe('a frame that does not answer, or an image that is missing (IAM-14.5)', () => {
  it('is removed after 2 seconds with render_timeout and no impression', () => {
    const { host, sink, timers } = setup()
    host.show(showRequest())
    timers.advance(1999)
    expect(host.isShowing()).toBe(true)
    timers.advance(1)
    expect(host.isShowing()).toBe(false)
    expect(document.querySelectorAll('iframe').length).toBe(0)
    expect(sink.calls).toEqual([['renderFailed', 'render_timeout']])
  })

  it('is not removed when ready comes in time', () => {
    const { host, sink, timers } = setup()
    host.show(showRequest())
    timers.advance(1500)
    ready(host)
    timers.advance(10000)
    expect(host.isShowing()).toBe(true)
    expect(sink.calls).toEqual([['displayed']])
  })

  it('does not draw a message whose image is not in the cache, and says render_timeout', () => {
    const { host, sink } = setup()
    host.show(showRequest({ content: message('modal', {}, [{ id: 'close1', type: 'close' }, { id: 'i', type: 'image', asset_id: 'a1', alt: 'x' }]) }))
    expect(document.querySelectorAll('iframe').length).toBe(0)
    expect(sink.calls).toEqual([['renderFailed', 'render_timeout']])
  })

  it('does not draw a document the renderer refuses', () => {
    const { host, sink } = setup()
    host.show(showRequest({ content: message('modal', {}, [{ id: 't', type: 'title', text: 'Hi {{name}}' }]) }))
    expect(sink.calls).toEqual([['renderFailed', 'render_invalid']])
    expect(document.querySelectorAll('iframe').length).toBe(0)
  })
})

describe('nothing leaves the frame and the frame stays where it is (IAM-14.7)', () => {
  it('makes no request of its own and writes no address into the page it builds', () => {
    const fetchSpy = jest.fn()
    const xhrOpen = jest.spyOn(XMLHttpRequest.prototype, 'open')
    const beacon = jest.fn()
    ;(window as any).fetch = fetchSpy
    ;(navigator as any).sendBeacon = beacon
    const socket = jest.fn()
    ;(window as any).WebSocket = socket
    const { host } = setup()
    host.show(showRequest({ content: message('modal', {}, [{ id: 'close1', type: 'close' }, { id: 'i', type: 'image', asset_id: 'a1', alt: 'x' }, { id: 'b', type: 'button', label: 'Go', action: { type: 'open_url', url: 'https://example.com/x' } }]), images: { a1: 'data:image/png;base64,AAAA' } }))
    ready(host)
    post(fromFrame(frameOf(host), { t: 'action', button_id: 'b' }))
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(xhrOpen).not.toHaveBeenCalled()
    expect(beacon).not.toHaveBeenCalled()
    expect(socket).not.toHaveBeenCalled()
    const srcdoc = frameOf(host).srcdoc
    expect(srcdoc).not.toMatch(/(https?:)?\/\/[a-z0-9.-]+\//i)
    expect(srcdoc).not.toMatch(/\b(src|href|action|poster|srcset)=["'](?!data:image)/i)
    const parsed = new DOMParser().parseFromString(srcdoc, 'text/html')
    expect(parsed.querySelectorAll('link,iframe,object,embed,form,a,base,video,audio,source').length).toBe(0)
    expect(document.querySelectorAll('link,script,img').length).toBe(0)
    xhrOpen.mockRestore()
  })

  it('takes the frame down when it loads a second page (the navigation of the frame is blocked)', () => {
    const { host, sink } = setup()
    host.show(showRequest())
    ready(host)
    sink.calls.length = 0
    frameOf(host).dispatchEvent(new Event('load'))
    expect(host.isShowing()).toBe(true)
    frameOf(host).dispatchEvent(new Event('load'))
    expect(host.isShowing()).toBe(false)
    expect(sink.calls).toEqual([['error', 'frame_navigated'], ['dismiss', 'programmatic']])
  })

  it('reports a navigation before ready as a render failure with no impression', () => {
    const { host, sink } = setup()
    host.show(showRequest())
    frameOf(host).dispatchEvent(new Event('load'))
    frameOf(host).dispatchEvent(new Event('load'))
    expect(sink.calls).toEqual([['renderFailed', 'frame_navigated']])
  })

  it('shows a title with a <script> as text and runs nothing', () => {
    const { host } = setup()
    ;(window as any).__pwned = 0
    host.show(showRequest({ content: message('modal', {}, [{ id: 'close1', type: 'close' }, { id: 't1', type: 'title', text: '<script>window.__pwned = 1</script>' }]) }))
    const parsed = new DOMParser().parseFromString(frameOf(host).srcdoc, 'text/html')
    expect(parsed.querySelector('h2')!.textContent).toBe('<script>window.__pwned = 1</script>')
    expect(parsed.querySelectorAll('script').length).toBe(1)
    expect(parsed.querySelector('script')!.hasAttribute('nonce')).toBe(true)
    expect((window as any).__pwned).toBe(0)
    expect(document.body.textContent).not.toContain('pwned')
  })

  it('draws nothing when the page itself is in a frame of another site', () => {
    expect(framedByOtherSite(window)).toBe(false)
    const self: any = {}
    self.top = self
    expect(framedByOtherSite(self)).toBe(false)
    const sameSite: any = { top: { location: { href: 'https://app.example/' } } }
    expect(framedByOtherSite(sameSite)).toBe(false)
    const otherSite: any = { top: {} }
    Object.defineProperty(otherSite.top, 'location', { get: () => { throw new Error('SecurityError') } })
    expect(framedByOtherSite(otherSite)).toBe(true)
  })

  it('refuses to show inside a frame of another site, with no frame and no impression', () => {
    const timers = new FakeTimers()
    const sink = recordingSink()
    const otherSite: any = Object.create(window)
    Object.defineProperty(otherSite, 'top', { value: { get location(): never { throw new Error('SecurityError') } } })
    const host = new InAppWebHost({ ports: timers.ports(), sink, window: otherSite })
    host.show(showRequest())
    expect(sink.calls).toEqual([['renderFailed', 'embedded_frame']])
    expect(document.querySelectorAll('iframe').length).toBe(0)
  })
})

describe('the page under the message (IAM-15.3, IAM-15.5)', () => {
  it('does not block the page for a banner: no scroll lock, no overlay, the frame is first or last in the reading order', () => {
    for (const [format, place] of [['banner_top', 'first'], ['banner_bottom', 'last']] as const) {
      const { host } = setup()
      host.show(showRequest({ content: message(format) }))
      ready(host)
      expect(document.documentElement.style.overflow).toBe('')
      const root = document.querySelector('[data-espresso-inapp]') as HTMLElement
      expect(root.getAttribute('data-espresso-inapp')).toBe(format)
      expect(root.style.cssText).not.toContain('top:0;right:0;bottom:0;left:0')
      expect(root.style.backgroundColor).toBe('')
      expect(place === 'first' ? document.body.firstElementChild : document.body.lastElementChild).toBe(root)
      host.hide()
    }
  })

  it('blocks the scroll for a modal and gives back what the page had', () => {
    const { host } = setup()
    document.documentElement.style.overflow = 'auto'
    host.show(showRequest())
    expect(document.documentElement.style.overflow).toBe('hidden')
    host.hide()
    expect(document.documentElement.style.overflow).toBe('auto')
    document.documentElement.style.overflow = ''
    for (const format of ['modal', 'bottom_sheet', 'fullscreen'] as const) {
      host.show(showRequest({ content: message(format) }))
      expect(document.documentElement.style.overflow).toBe('hidden')
      host.hide()
      expect(document.documentElement.style.overflow).toBe('')
    }
  })

  it('does not undo a scroll lock the page set after the message', () => {
    const { host } = setup()
    host.show(showRequest())
    document.documentElement.style.overflow = 'clip'
    host.hide()
    expect(document.documentElement.style.overflow).toBe('clip')
  })

  it('sizes the frame to the content up to 90% of the window, and fullscreen to the window', () => {
    const { host } = setup()
    host.show(showRequest())
    const frame = frameOf(host)
    ready(host, 300)
    expect(frame.style.height).toBe('300px')
    post(fromFrame(frame, { t: 'size', height: 720 }))
    expect(frame.style.height).toBe('720px')
    post(fromFrame(frame, { t: 'size', height: 721 }))
    expect(frame.style.height).toBe('720px')
    post(fromFrame(frame, { t: 'size', height: 9000 }))
    expect(frame.style.height).toBe('720px')
    Object.defineProperty(window, 'innerHeight', { value: 500, configurable: true })
    window.dispatchEvent(new Event('resize'))
    expect(frame.style.height).toBe('450px')
    host.hide()
    host.show(showRequest({ content: message('fullscreen') }))
    ready(host, 100)
    expect(frameOf(host).style.height).toBe('100%')
  })

  it('uses the visual viewport when the browser has one', () => {
    const listeners: Record<string, Array<() => void>> = {}
    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      value: { height: 400, addEventListener: (n: string, f: () => void) => (listeners[n] = (listeners[n] || []).concat(f)), removeEventListener: () => undefined },
    })
    const { host } = setup()
    host.show(showRequest())
    ready(host, 2000)
    expect(frameOf(host).style.height).toBe('360px')
    expect(listeners.resize).toHaveLength(1)
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: undefined })
  })

  it('dismisses with backdrop on a tap on the backdrop of a modal or a sheet that allows it', () => {
    for (const format of ['modal', 'bottom_sheet'] as const) {
      const { host, sink } = setup()
      host.show(showRequest({ content: message(format) }))
      ready(host)
      sink.calls.length = 0
      ;(document.querySelector('[data-espresso-inapp]') as HTMLElement).dispatchEvent(new MouseEvent('click', { bubbles: true }))
      expect(sink.calls).toEqual([['dismiss', 'backdrop']])
      host.hide()
    }
  })

  it('ignores a tap on the backdrop when the message does not allow it, and a tap on the frame itself', () => {
    const { host, sink } = setup()
    host.show(showRequest({ content: message('modal', { dismiss: { mode: 'dismissible', backdrop: false } }) }))
    ready(host)
    sink.calls.length = 0
    const root = document.querySelector('[data-espresso-inapp]') as HTMLElement
    root.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(sink.calls).toEqual([])
    host.hide()
    host.show(showRequest())
    ready(host)
    sink.calls.length = 0
    frameOf(host).dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(sink.calls).toEqual([])
  })

  it('stops listening once hidden', () => {
    const { host, sink } = setup()
    host.show(showRequest())
    const frame = frameOf(host)
    ready(host)
    host.hide()
    sink.calls.length = 0
    post(fromFrame(frame, { t: 'action', button_id: 'b1' }))
    post(fromFrame(frame, { t: 'dismiss', reason: 'close_button' }))
    expect(sink.calls).toEqual([])
    host.hide()
  })
})

describe('a renderer registered by the app (IAM-14.8)', () => {
  it('takes the message and the host creates no frame', () => {
    const renderer = jest.fn()
    const { host, sink } = setup({ renderer: () => renderer })
    host.show(showRequest())
    expect(renderer).toHaveBeenCalledTimes(1)
    expect(document.querySelectorAll('iframe,[data-espresso-inapp]').length).toBe(0)
    expect(host.isShowing()).toBe(false)
    expect(sink.calls).toEqual([])
    expect(renderer.mock.calls[0][0].document.blocks[1].text).toBe('Hello')
  })

  it('draws its own frame again once the renderer is removed', () => {
    let renderer: any = jest.fn()
    const { host } = setup({ renderer: () => renderer })
    renderer = null
    host.show(showRequest())
    expect(document.querySelectorAll('iframe').length).toBe(1)
  })
})
