/**
 * @jest-environment jsdom
 */
// feature: inapp.host
//
// Focus, keyboard, motion, theme and the pause of the countdown for the web host (IAM-15.1 to IAM-15.9, IAM-08.10). The frame is not loaded by jsdom, so
// the commands the host sends it are read from a spy on its window, and the page of the frame is checked apart, in a window of its own, with axe.
import { TextDecoder, TextEncoder } from 'util'
Object.assign(globalThis, { TextEncoder, TextDecoder })
import { InAppWebHost } from '../../src/inapp/host'
import { prepareFrame } from '../../src/core/inapp-render'
import { FakeTimers, fromFrame, message, nonceOf, recordingSink, showRequest } from '../helpers/inapp'

const { JSDOM, VirtualConsole } = require('jsdom')
// eslint-disable-next-line @typescript-eslint/no-require-imports
const axeSource: string = require('axe-core').source

const FORMATS = ['modal', 'fullscreen', 'banner_top', 'banner_bottom', 'bottom_sheet'] as const
const DIALOGS = ['modal', 'fullscreen', 'bottom_sheet'] as const

const hosts: InAppWebHost[] = []
function setup() {
  const timers = new FakeTimers()
  const sink = recordingSink()
  const host = new InAppWebHost({ ports: timers.ports(), sink })
  hosts.push(host)
  return { timers, sink, host }
}
afterEach(() => {
  // A host left open keeps its listeners on the document, which every later test shares.
  for (const host of hosts.splice(0)) host.destroy()
})
const post = (event: MessageEvent): void => {
  window.dispatchEvent(event)
}
function frameOf(host: InAppWebHost): HTMLIFrameElement {
  const frame = host.frameElement()
  if (!frame) throw new Error('no frame')
  return frame
}
/** The commands the host sent to the frame, in order. */
function commands(frame: HTMLIFrameElement): jest.SpyInstance {
  return jest.spyOn(frame.contentWindow as Window, 'postMessage')
}
function wheres(spy: jest.SpyInstance): string[] {
  return spy.mock.calls.map((call) => call[0].where)
}
function open(host: InAppWebHost, format: (typeof FORMATS)[number] = 'modal', over: Record<string, unknown> = {}) {
  host.show(showRequest({ content: message(format, over.document as Record<string, unknown> | undefined), ...(over.request as Record<string, unknown> | undefined) }))
  const frame = frameOf(host)
  const spy = commands(frame)
  post(fromFrame(frame, { t: 'ready' }))
  return { frame, spy }
}
function mediaQuery(reduce: boolean | undefined): void {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: reduce === undefined ? undefined : (query: string) => ({ matches: query.includes('reduce') ? reduce : false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }),
  })
}

beforeEach(() => {
  document.body.innerHTML = '<main id="app"><button id="page-button">page</button><a id="page-link" href="#x">link</a></main>'
  document.documentElement.removeAttribute('style')
  mediaQuery(undefined)
  delete (HTMLElement.prototype as any).inert
})

describe('Tab and Shift+Tab stay inside the dialog (IAM-15.1)', () => {
  it.each(DIALOGS)('%s: the focus goes to the title of the frame when it is ready, with the version and the nonce', (format) => {
    const { host } = setup()
    const { frame, spy } = open(host, format)
    expect(document.activeElement).toBe(frame)
    expect(spy).toHaveBeenCalledTimes(1)
    expect(spy.mock.calls[0][0]).toEqual({ v: 1, n: nonceOf(frame.srcdoc), t: 'focus', where: 'initial' })
    expect(spy.mock.calls[0][1]).toBe('*')
  })

  it('brings the focus around at the edges of the frame', () => {
    const { host } = setup()
    const { frame, spy } = open(host)
    spy.mockClear()
    post(fromFrame(frame, { t: 'focus_edge', edge: 'end' }))
    post(fromFrame(frame, { t: 'focus_edge', edge: 'start' }))
    expect(wheres(spy)).toEqual(['first', 'last'])
  })

  it('has a sentinel on each side of the frame that sends the focus back in', () => {
    const { host } = setup()
    const { frame, spy } = open(host)
    const root = frame.parentElement as HTMLElement
    const sentinels = Array.from(root.querySelectorAll('[data-espresso-sentinel]')) as HTMLElement[]
    expect(sentinels).toHaveLength(2)
    expect(Array.from(root.children)).toEqual([sentinels[0], frame, sentinels[1]])
    for (const sentinel of sentinels) expect(sentinel.getAttribute('tabindex')).toBe('0')
    spy.mockClear()
    sentinels[1].dispatchEvent(new FocusEvent('focus'))
    sentinels[0].dispatchEvent(new FocusEvent('focus'))
    expect(wheres(spy)).toEqual(['first', 'last'])
  })

  it('takes the focus back when something on the page gets it', () => {
    const { host } = setup()
    const { spy } = open(host)
    spy.mockClear()
    ;(document.getElementById('page-button') as HTMLElement).focus()
    expect(wheres(spy)).toEqual(['first'])
  })

  it('makes the page inert where the browser knows inert, and gives it back', () => {
    Object.defineProperty(HTMLElement.prototype, 'inert', { configurable: true, value: false, writable: true })
    const app = document.getElementById('app') as HTMLElement
    const { host } = setup()
    const { frame } = open(host)
    expect(app.hasAttribute('inert')).toBe(true)
    expect((frame.parentElement as HTMLElement).hasAttribute('inert')).toBe(false)
    host.hide()
    expect(app.hasAttribute('inert')).toBe(false)
  })

  it('leaves an inert the page already had', () => {
    Object.defineProperty(HTMLElement.prototype, 'inert', { configurable: true, value: false, writable: true })
    const app = document.getElementById('app') as HTMLElement
    app.setAttribute('inert', '')
    const { host } = setup()
    open(host)
    host.hide()
    expect(app.hasAttribute('inert')).toBe(true)
  })

  it('does not touch the page when the browser does not know inert', () => {
    const { host } = setup()
    open(host)
    expect(document.getElementById('app')!.hasAttribute('inert')).toBe(false)
  })
})

describe('Escape (IAM-15.2)', () => {
  const escape = (): KeyboardEvent => {
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    document.dispatchEvent(event)
    return event
  }

  it.each(DIALOGS)('%s: closes a dismissible message with the reason escape and gives the focus back', (format) => {
    const page = document.getElementById('page-button') as HTMLElement
    page.focus()
    const { host, sink } = setup()
    open(host, format)
    sink.calls.length = 0
    const event = escape()
    expect(event.defaultPrevented).toBe(true)
    expect(sink.calls).toEqual([['dismiss', 'escape']])
    host.hide()
    expect(document.activeElement).toBe(page)
  })

  it('does nothing on a blocking message and on one that turns Escape off', () => {
    for (const dismiss of [{ mode: 'blocking', backdrop: false, escape: false, swipe: false }, { mode: 'dismissible', escape: false }]) {
      const { host, sink } = setup()
      open(host, 'fullscreen', { document: { dismiss } })
      sink.calls.length = 0
      const event = escape()
      expect(event.defaultPrevented).toBe(false)
      expect(sink.calls).toEqual([])
      host.hide()
    }
  })

  it('does not take the focus back to a page element that is gone', () => {
    const page = document.getElementById('page-button') as HTMLElement
    page.focus()
    const { host } = setup()
    open(host)
    page.remove()
    expect(() => host.hide()).not.toThrow()
  })
})

describe('a banner does not move or trap the focus (IAM-15.3)', () => {
  it.each(['banner_top', 'banner_bottom'] as const)('%s: no focus command, no sentinel, no inert, no Escape, the focus stays on the page', (format) => {
    Object.defineProperty(HTMLElement.prototype, 'inert', { configurable: true, value: false, writable: true })
    const page = document.getElementById('page-button') as HTMLElement
    page.focus()
    const { host, sink } = setup()
    const { frame, spy } = open(host, format)
    expect(spy).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(page)
    expect(document.querySelectorAll('[data-espresso-sentinel]').length).toBe(0)
    expect(document.getElementById('app')!.hasAttribute('inert')).toBe(false)
    post(fromFrame(frame, { t: 'focus_edge', edge: 'end' }))
    ;(document.getElementById('page-link') as HTMLElement).focus()
    expect(spy).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(document.getElementById('page-link'))
    sink.calls.length = 0
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    document.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(false)
    expect(sink.calls).toEqual([])
  })
})

describe('reduced motion (IAM-15.4)', () => {
  it('draws no entrance animation and removes the message at once when the person prefers reduced motion', () => {
    mediaQuery(true)
    const { host } = setup()
    open(host)
    expect(frameOf(host).srcdoc).not.toContain('@keyframes')
    host.hide()
    expect(document.querySelectorAll('iframe,[data-espresso-inapp]').length).toBe(0)
  })

  it('animates in and fades out when motion is fine, and the fade does not catch a click', () => {
    mediaQuery(false)
    const { host, timers } = setup()
    open(host)
    expect(frameOf(host).srcdoc).toContain('@keyframes esp-in')
    expect(frameOf(host).srcdoc).toContain('@media (prefers-reduced-motion:reduce){.esp-root{animation:none}}')
    const root = document.querySelector('[data-espresso-inapp]') as HTMLElement
    host.hide()
    expect(root.isConnected).toBe(true)
    expect(root.style.opacity).toBe('0')
    expect(root.style.pointerEvents).toBe('none')
    expect(root.style.transition).toContain('150ms')
    timers.advance(149)
    expect(root.isConnected).toBe(true)
    timers.advance(1)
    expect(root.isConnected).toBe(false)
  })

  it('gives no motion to a browser that cannot say what the person prefers', () => {
    mediaQuery(undefined)
    const { host } = setup()
    open(host)
    expect(frameOf(host).srcdoc).not.toContain('@keyframes')
    host.hide()
    expect(document.querySelectorAll('[data-espresso-inapp]').length).toBe(0)
  })
})

describe('the theme (IAM-15.7, IAM-03.9)', () => {
  const cssOf = (srcdoc: string): string => new DOMParser().parseFromString(srcdoc, 'text/html').querySelector('style')!.textContent as string

  it('follows the system by default: both sets, the dark one under prefers-color-scheme', () => {
    const { host } = setup()
    open(host)
    const css = cssOf(frameOf(host).srcdoc)
    expect(css).toContain('--esp-surface:#ffffff;')
    expect(css).toContain('@media (prefers-color-scheme:dark){:root{')
    expect(css).toContain('--esp-surface:#1b1b20;')
  })

  it('draws only the set the app forces with colorScheme', () => {
    for (const [scheme, surface, other] of [['dark', '#1b1b20', '#ffffff'], ['light', '#ffffff', '#1b1b20']] as const) {
      const { host } = setup()
      open(host, 'modal', { request: { colorScheme: scheme } })
      const css = cssOf(frameOf(host).srcdoc)
      expect(css).toContain('--esp-surface:' + surface + ';')
      expect(css).not.toContain('--esp-surface:' + other + ';')
      expect(css).not.toContain('prefers-color-scheme')
      host.hide()
    }
  })

  it('lets the kit theme_mode win over the app', () => {
    const { host } = setup()
    open(host, 'modal', { request: { colorScheme: 'dark', kit: { theme_mode: 'light' } } })
    const css = cssOf(frameOf(host).srcdoc)
    expect(css).toContain('--esp-surface:#ffffff;')
    expect(css).not.toContain('#1b1b20')
  })
})

describe('the backdrop (IAM-15.8)', () => {
  it('is inert when dismiss.backdrop is false: a tap on it neither closes nor reaches the page', () => {
    const { host, sink } = setup()
    const page = jest.fn()
    document.getElementById('page-button')!.addEventListener('click', page)
    open(host, 'modal', { document: { dismiss: { mode: 'dismissible', backdrop: false } } })
    sink.calls.length = 0
    const root = document.querySelector('[data-espresso-inapp]') as HTMLElement
    root.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(sink.calls).toEqual([])
    expect(page).not.toHaveBeenCalled()
  })
})

describe('the countdown waits for the pointer and the focus (IAM-08.10)', () => {
  it('pauses while the pointer is on the message and goes on when it leaves', () => {
    const { host, sink } = setup()
    const { frame } = open(host, 'banner_top')
    sink.calls.length = 0
    frame.dispatchEvent(new Event('pointerenter'))
    frame.dispatchEvent(new Event('pointerleave'))
    expect(sink.calls).toEqual([['interaction', true], ['interaction', false]])
  })

  it('keeps pausing while either the pointer or the focus is on it', () => {
    const { host, sink } = setup()
    const { frame } = open(host, 'banner_top')
    sink.calls.length = 0
    frame.dispatchEvent(new Event('pointerenter'))
    Object.defineProperty(document, 'activeElement', { configurable: true, get: () => frame })
    frame.dispatchEvent(new Event('focus'))
    frame.dispatchEvent(new Event('pointerleave'))
    expect(sink.calls).toEqual([['interaction', true], ['interaction', true], ['interaction', true]])
    delete (document as any).activeElement
    frame.dispatchEvent(new Event('blur'))
    expect(sink.calls[sink.calls.length - 1]).toEqual(['interaction', false])
  })

  it('does not count the focus the host itself puts into a dialog', () => {
    const { host, sink } = setup()
    open(host)
    expect(sink.calls.filter((c) => c[0] === 'interaction')).toEqual([])
  })
})

describe('the page of the frame: axe and the keyboard, in the five formats, light and dark (IAM-15.9)', () => {
  async function audit(html: string) {
    const dom = new JSDOM(html, { runScripts: 'outside-only', virtualConsole: new VirtualConsole() })
    dom.window.eval(axeSource)
    const result = await dom.window.axe.run(dom.window.document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } })
    return { dom, result }
  }
  const rich = (format: (typeof FORMATS)[number]): any[] => [
    { id: 'close1', type: 'close' },
    { id: 'img1', type: 'image', asset_id: 'a1', alt: 'A cup of coffee' },
    { id: 't1', type: 'title', text: 'Never miss an offer' },
    { id: 'p1', type: 'text', text: 'Turn on notifications to hear about new roasts first.', color: 'brand.text_muted' },
    { id: 'c1', type: 'columns', ratio: '1:1', columns: [[{ id: 'p2', type: 'text', text: 'Left' }], [{ id: 'p3', type: 'text', text: 'Right' }]] },
    { id: 'd1', type: 'divider' },
    { id: 'g1', type: 'button_group', direction: format.startsWith('banner') ? 'row' : 'column', buttons: [
      { id: 'b1', type: 'button', label: 'Turn on', style: 'primary', action: { type: 'request_push_permission' } },
      { id: 'b2', type: 'button', label: 'Not now', style: 'text', action: { type: 'dismiss' } },
    ] },
  ]

  for (const format of FORMATS) {
    for (const scheme of ['light', 'dark'] as const) {
      it(format + ' ' + scheme + ': no axe violation, every control a named button in tab order, nothing with a positive tabindex', async () => {
        const frame = prepareFrame(showRequest({ content: message(format, {}, rich(format)), images: { a1: 'data:image/png;base64,AAAA' }, colorScheme: scheme }), () => 0.42)
        const { dom, result } = await audit(frame.html)
        expect(result.violations.map((v: any) => v.id + ' ' + v.nodes.length)).toEqual([])
        expect(result.passes.length).toBeGreaterThan(10)
        const d = dom.window.document as Document
        const controls = Array.from(d.querySelectorAll('button,a,input,select,textarea,[tabindex]')) as HTMLElement[]
        const tabbable = controls.filter((el) => el.getAttribute('tabindex') === null || Number(el.getAttribute('tabindex')) >= 0)
        expect(tabbable.map((el) => el.getAttribute('data-esp-button') || (el.hasAttribute('data-esp-close') ? 'close' : '?'))).toEqual(['close', 'b1', 'b2'])
        for (const el of tabbable) {
          expect(el.tagName).toBe('BUTTON')
          expect(el.getAttribute('type')).toBe('button')
          expect((el.getAttribute('aria-label') || el.textContent || '').trim().length).toBeGreaterThan(0)
        }
        for (const el of controls) expect(Number(el.getAttribute('tabindex') || 0)).toBeLessThanOrEqual(0)
        const dialog = DIALOGS.includes(format as any)
        expect(!!d.querySelector('[data-esp-initial]')).toBe(true)
        expect(d.querySelector('.esp-root')!.getAttribute('role')).toBe(dialog ? 'dialog' : 'region')
        expect(d.querySelector('.esp-root')!.hasAttribute('data-esp-escape')).toBe(true)
      })
    }
  }

  it('discriminates: axe does flag a button with no name (the audit of the editor blocks it before it gets here)', async () => {
    const frame = prepareFrame(showRequest({ content: message('modal', {}, [{ id: 'close1', type: 'close' }, { id: 'b1', type: 'button', label: '', action: { type: 'dismiss' } }]) }), () => 0.42)
    const { result } = await audit(frame.html)
    expect(result.violations.map((v: any) => v.id)).toEqual(['button-name'])
  })

  it('audits the elements the host adds to the page as well', async () => {
    const { host } = setup()
    open(host)
    const dom = new JSDOM(document.documentElement.outerHTML, { runScripts: 'outside-only', virtualConsole: new VirtualConsole() })
    dom.window.eval(axeSource)
    const result = await dom.window.axe.run(dom.window.document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] } })
    const ours = result.violations.filter((v: any) => v.nodes.some((n: any) => String(n.html).includes('espresso')))
    expect(ours.map((v: any) => v.id)).toEqual([])
    expect(result.passes.some((p: any) => p.id === 'frame-title')).toBe(true)
  })
})
