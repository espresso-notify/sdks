/**
 * @jest-environment jsdom
 */
// feature: inapp.render
//
// The postMessage bridge and the page of the frame (IAM-14.2, IAM-14.4, IAM-14.5). The script of the frame is run for real in a separate jsdom window,
// where `window.parent` is the window itself, so what the script posts can be read and what the host posts back reaches it.
import {
  BRIDGE_VERSION,
  buildFrameDocument,
  createReadyWatchdog,
  focusCommand,
  frameScript,
  isFromFrame,
  parseFrameMessage,
  renderMessage,
} from '../src/inapp-render'
import type { InAppDocument } from '../src/inapp/types'
import { FakeClock } from './helpers/fakes'

// The jsdom environment of jest does not expose these two; the separate window below needs them to load.
import { TextDecoder, TextEncoder } from 'util'
Object.assign(globalThis, { TextEncoder, TextDecoder })
const { JSDOM, VirtualConsole } = require('jsdom')
const quiet = () => new VirtualConsole()

const NONCE = 'AbCdEfGhIjKlMnOpQrStUv12'
const base = { v: BRIDGE_VERSION, n: NONCE }

describe('the five messages of the frame (IAM-14.4)', () => {
  it.each([
    [{ ...base, t: 'ready' }, { t: 'ready' }],
    [{ ...base, t: 'action', button_id: 'b1' }, { t: 'action', button_id: 'b1' }],
    [{ ...base, t: 'dismiss', reason: 'close_button' }, { t: 'dismiss', reason: 'close_button' }],
    [{ ...base, t: 'dismiss', reason: 'escape' }, { t: 'dismiss', reason: 'escape' }],
    [{ ...base, t: 'dismiss', reason: 'swipe' }, { t: 'dismiss', reason: 'swipe' }],
    [{ ...base, t: 'size', height: 320 }, { t: 'size', height: 320 }],
    [{ ...base, t: 'size', height: 0 }, { t: 'size', height: 0 }],
    [{ ...base, t: 'focus_edge', edge: 'start' }, { t: 'focus_edge', edge: 'start' }],
    [{ ...base, t: 'focus_edge', edge: 'end' }, { t: 'focus_edge', edge: 'end' }],
  ])('accepts %j', (data, expected) => {
    expect(parseFrameMessage(data, NONCE)).toEqual(expected)
  })

  it('accepts a button id of 32 characters and refuses 33', () => {
    expect(parseFrameMessage({ ...base, t: 'action', button_id: 'a'.repeat(32) }, NONCE)).toEqual({ t: 'action', button_id: 'a'.repeat(32) })
    expect(parseFrameMessage({ ...base, t: 'action', button_id: 'a'.repeat(33) }, NONCE)).toBeNull()
  })

  it.each([
    ['an unknown type', { ...base, t: 'navigate', url: 'https://x' }],
    ['no type', { ...base }],
    ['a type that is not a string', { ...base, t: 7 }],
    ['a type from the prototype', { ...base, t: 'constructor' }],
    ['an extra field on ready', { ...base, t: 'ready', extra: 1 }],
    ['an extra field on action', { ...base, t: 'action', button_id: 'b1', url: 'https://x' }],
    ['an extra field on dismiss', { ...base, t: 'dismiss', reason: 'escape', x: 1 }],
    ['an extra field on size', { ...base, t: 'size', height: 10, width: 10 }],
    ['an extra field on focus_edge', { ...base, t: 'focus_edge', edge: 'end', x: 1 }],
    ['a missing field on action', { ...base, t: 'action' }],
    ['a button id of the wrong type', { ...base, t: 'action', button_id: 7 }],
    ['a button id with a character outside the pattern', { ...base, t: 'action', button_id: 'B1' }],
    ['an empty button id', { ...base, t: 'action', button_id: '' }],
    ['a dismiss reason of the host', { ...base, t: 'dismiss', reason: 'backdrop' }],
    ['an unknown dismiss reason', { ...base, t: 'dismiss', reason: 'timeout' }],
    ['a height with decimals', { ...base, t: 'size', height: 10.5 }],
    ['a negative height', { ...base, t: 'size', height: -1 }],
    ['a height over the limit', { ...base, t: 'size', height: 100001 }],
    ['a height that is not finite', { ...base, t: 'size', height: Infinity }],
    ['a height that is a string', { ...base, t: 'size', height: '10' }],
    ['an unknown edge', { ...base, t: 'focus_edge', edge: 'middle' }],
    ['the wrong nonce', { v: BRIDGE_VERSION, n: 'ZZZZZZZZZZZZZZZZZZZZZZZZ', t: 'ready' }],
    ['no nonce', { v: BRIDGE_VERSION, t: 'ready' }],
    ['a nonce that is not a string', { v: BRIDGE_VERSION, n: 1, t: 'ready' }],
    ['the wrong version', { v: 2, n: NONCE, t: 'ready' }],
    ['the version as a string', { v: '1', n: NONCE, t: 'ready' }],
    ['no version', { n: NONCE, t: 'ready' }],
  ])('ignores %s', (_label, data) => {
    expect(parseFrameMessage(data, NONCE)).toBeNull()
  })

  it('ignores what is not a plain data object', () => {
    class Box {
      v = BRIDGE_VERSION
      n = NONCE
      t = 'ready'
    }
    const accessor = { v: BRIDGE_VERSION, n: NONCE }
    Object.defineProperty(accessor, 't', { enumerable: true, get: () => 'ready' })
    const hidden = { v: BRIDGE_VERSION, n: NONCE, t: 'ready' }
    Object.defineProperty(hidden, 'extra', { enumerable: false, value: 1 })
    const symbol = { v: BRIDGE_VERSION, n: NONCE, t: 'ready', [Symbol('x')]: 1 }
    for (const data of [null, undefined, 'ready', 7, true, [], [base], new Box(), accessor, hidden, symbol, Object.create({ v: 1, n: NONCE, t: 'ready' })]) {
      expect(parseFrameMessage(data, NONCE)).toBeNull()
    }
    expect(parseFrameMessage(Object.assign(Object.create(null), { v: BRIDGE_VERSION, n: NONCE, t: 'ready' }), NONCE)).toEqual({ t: 'ready' })
  })

  it('ignores a message from a source other than the frame it created', () => {
    const frame = {}
    expect(isFromFrame(frame, frame)).toBe(true)
    expect(isFromFrame({}, frame)).toBe(false)
    expect(isFromFrame(null, frame)).toBe(false)
    expect(isFromFrame(undefined, frame)).toBe(false)
    expect(isFromFrame(frame, null)).toBe(false)
    expect(isFromFrame(null, null)).toBe(false)
  })

  it('builds the focus command the frame obeys', () => {
    expect(focusCommand(NONCE, 'first')).toEqual({ v: BRIDGE_VERSION, n: NONCE, t: 'focus', where: 'first' })
    expect(() => focusCommand("x'; script-src *", 'first')).toThrow()
  })
})

describe('the script of the frame (IAM-14.4, IAM-14.7)', () => {
  const script = frameScript(NONCE)

  it('holds no network, code-building or module API (scan)', () => {
    for (const word of ['fetch', 'XMLHttpRequest', 'WebSocket', 'eval', 'Function', 'import', 'EventSource', 'sendBeacon', 'Worker', 'importScripts', 'localStorage', 'cookie', 'location', 'open', 'document.write', 'innerHTML', 'outerHTML', 'insertAdjacentHTML', 'srcdoc', 'setTimeout', 'setInterval']) {
      expect(script).not.toMatch(new RegExp('(^|[^A-Za-z0-9_$])' + word.replace('.', '\\.') + '([^A-Za-z0-9_$]|$)'))
    }
    expect(script).not.toContain('=>')
    expect(script).not.toContain('`')
  })

  it('carries the nonce and the version, and refuses a nonce that is not safe', () => {
    expect(script).toContain('N="' + NONCE + '"')
    expect(script).toContain('V=' + BRIDGE_VERSION)
    expect(() => frameScript('"+alert(1)+"')).toThrow()
  })

  const document1: InAppDocument = {
    schema: 1,
    format: 'modal',
    dismiss: { mode: 'dismissible', backdrop: true, escape: true, swipe: true },
    blocks: [
      { id: 'close1', type: 'close' },
      { id: 't1', type: 'title', text: 'Hello' },
      { id: 'b1', type: 'button', label: 'One', action: { type: 'dismiss' } },
      { id: 'b2', type: 'button', label: 'Two', action: { type: 'dismiss' } },
    ],
  } as InAppDocument

  function open(doc: InAppDocument, env: Record<string, unknown> = {}) {
    const html = buildFrameDocument(renderMessage(doc, undefined, env), NONCE)
    const dom = new JSDOM(html, { runScripts: 'dangerously', url: 'https://app.example/', pretendToBeVisual: true, virtualConsole: quiet() })
    const got: any[] = []
    dom.window.addEventListener('message', (e: any) => {
      // A browser hands the host a structured clone made in its own realm; the same-window post of jsdom does not, so clone it.
      if (e.data && e.data.n === NONCE && e.data.t !== 'focus') got.push(JSON.parse(JSON.stringify(e.data)))
    })
    return { dom, got, win: dom.window as any, doc: dom.window.document as Document }
  }
  const tick = () => new Promise((resolve) => setTimeout(resolve, 5))

  it('says ready with the version and the nonce, and reports the height', async () => {
    const { got } = open(document1)
    // A cold run (no jest cache, as in CI) can take longer than one tick to deliver the first messages: wait for them, at most 1 s.
    for (let i = 0; i < 200 && !(got.some((m) => m.t === 'ready') && got.some((m) => m.t === 'size')); i++) await tick()
    expect(got.map((m) => m.t)).toEqual(expect.arrayContaining(['ready']))
    for (const m of got) {
      expect(m.v).toBe(BRIDGE_VERSION)
      expect(m.n).toBe(NONCE)
      expect(parseFrameMessage(m, NONCE)).not.toBeNull()
    }
    expect(got.some((m) => m.t === 'size' && Number.isInteger(m.height))).toBe(true)
  })

  it('sends the id of the button that was activated and a close_button dismissal for the close control', async () => {
    const { got, doc } = open(document1)
    await tick()
    ;(doc.querySelector('[data-esp-button="b2"]') as HTMLElement).click()
    ;(doc.querySelector('[data-esp-close]') as HTMLElement).click()
    ;(doc.querySelector('svg') as unknown as HTMLElement).dispatchEvent(new (doc.defaultView as any).MouseEvent('click', { bubbles: true }))
    await tick()
    const sent = got.filter((m) => m.t === 'action' || m.t === 'dismiss')
    expect(sent.map(({ v, n, ...rest }) => rest)).toEqual([
      { t: 'action', button_id: 'b2' },
      { t: 'dismiss', reason: 'close_button' },
      { t: 'dismiss', reason: 'close_button' },
    ])
  })

  it('sends escape only when the message allows it', async () => {
    const allowed = open(document1)
    const refused = open({ ...document1, dismiss: { mode: 'dismissible', escape: false } } as InAppDocument)
    const blocking = open({ ...document1, dismiss: { mode: 'blocking' } } as InAppDocument)
    await tick()
    for (const o of [allowed, refused, blocking]) o.doc.dispatchEvent(new o.win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await tick()
    expect(allowed.got.filter((m) => m.t === 'dismiss')).toEqual([{ v: 1, n: NONCE, t: 'dismiss', reason: 'escape' }])
    expect(refused.got.filter((m) => m.t === 'dismiss')).toEqual([])
    expect(blocking.got.filter((m) => m.t === 'dismiss')).toEqual([])
  })

  it('reports Tab at the last control and Shift+Tab at the first as the edges of the dialog', async () => {
    const { got, doc, win } = open(document1)
    await tick()
    const controls = Array.from(doc.querySelectorAll('button')) as HTMLElement[]
    const key = (shiftKey: boolean) => {
      const event = new win.KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true })
      doc.dispatchEvent(event)
      return event.defaultPrevented
    }
    controls[controls.length - 1].focus()
    expect(key(false)).toBe(true)
    controls[0].focus()
    expect(key(true)).toBe(true)
    controls[1].focus()
    expect(key(false)).toBe(false)
    expect(key(true)).toBe(false)
    ;(doc.querySelector('[data-esp-initial]') as HTMLElement).focus()
    expect(key(true)).toBe(true)
    await tick()
    expect(got.filter((m) => m.t === 'focus_edge').map((m) => m.edge)).toEqual(['end', 'start', 'start'])
  })

  it('does not trap the focus of a banner', async () => {
    const { got, doc, win } = open({ ...document1, format: 'banner_top' } as InAppDocument)
    await tick()
    const buttons = Array.from(doc.querySelectorAll('button')) as HTMLElement[]
    buttons[buttons.length - 1].focus()
    const event = new win.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    doc.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(false)
    expect(got.filter((m) => m.t === 'focus_edge')).toEqual([])
  })

  it('moves the focus when the host asks, and ignores a command with the wrong nonce', async () => {
    const { doc, win } = open(document1)
    await tick()
    const send = (data: unknown) => win.dispatchEvent(new win.MessageEvent('message', { data, source: win }))
    send(focusCommand(NONCE, 'last'))
    expect((doc.activeElement as HTMLElement).getAttribute('data-esp-button')).toBe('b2')
    send(focusCommand(NONCE, 'first'))
    expect((doc.activeElement as HTMLElement).hasAttribute('data-esp-close')).toBe(true)
    send(focusCommand(NONCE, 'initial'))
    expect((doc.activeElement as HTMLElement).hasAttribute('data-esp-initial')).toBe(true)
    send(focusCommand(NONCE, 'last'))
    send({ v: 1, n: 'ZZZZZZZZZZZZZZZZZZZZZZZZ', t: 'focus', where: 'first' })
    send({ v: 1, n: NONCE, t: 'focus', where: 'nowhere' })
    win.dispatchEvent(new win.MessageEvent('message', { data: focusCommand(NONCE, 'first'), source: null }))
    expect((doc.activeElement as HTMLElement).getAttribute('data-esp-button')).toBe('b2')
  })

  it('puts the initial focus on the first control when there is no title, and on the card when there is nothing to focus', async () => {
    const noTitle = open({ ...document1, blocks: [{ id: 'p1', type: 'text', text: 'Hi' }, { id: 'b1', type: 'button', label: 'One', action: { type: 'dismiss' } }] } as InAppDocument)
    const nothing = open({ ...document1, blocks: [{ id: 'p1', type: 'text', text: 'Hi' }] } as InAppDocument)
    await tick()
    for (const o of [noTitle, nothing]) o.win.dispatchEvent(new o.win.MessageEvent('message', { data: focusCommand(NONCE, 'initial'), source: o.win }))
    expect((noTitle.doc.activeElement as HTMLElement).getAttribute('data-esp-button')).toBe('b1')
    expect((nothing.doc.activeElement as HTMLElement).getAttribute('role')).toBe('dialog')
  })

  function openNative(doc: InAppDocument) {
    const html = buildFrameDocument(renderMessage(doc, undefined, {}), NONCE)
    const got: any[] = []
    const dom = new JSDOM(html, {
      runScripts: 'dangerously',
      url: 'https://app.example/',
      pretendToBeVisual: true,
      virtualConsole: quiet(),
      beforeParse(window: any) {
        window.ReactNativeWebView = { postMessage: (text: string) => got.push(JSON.parse(text)) }
      },
    })
    return { dom, got, win: dom.window as any, doc: dom.window.document as Document }
  }

  it('talks through ReactNativeWebView as JSON strings in a React Native WebView', async () => {
    const { got, doc, win } = openNative(document1)
    await tick()
    expect(got.map((m) => m.t)).toEqual(expect.arrayContaining(['size', 'ready']))
    for (const m of got) expect(parseFrameMessage(m, NONCE)).not.toBeNull()
    ;(doc.querySelector('[data-esp-button="b1"]') as HTMLElement).click()
    doc.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await tick()
    expect(got.filter((m) => m.t === 'action' || m.t === 'dismiss').map(({ v, n, ...rest }) => rest)).toEqual([{ t: 'action', button_id: 'b1' }, { t: 'dismiss', reason: 'escape' }])
    // the host sends a string; the document is where Android delivers it, the window where iOS does
    win.dispatchEvent(new win.MessageEvent('message', { data: JSON.stringify(focusCommand(NONCE, 'last')) }))
    expect((doc.activeElement as HTMLElement).getAttribute('data-esp-button')).toBe('b2')
    doc.dispatchEvent(new win.MessageEvent('message', { data: JSON.stringify(focusCommand(NONCE, 'initial')) }))
    expect((doc.activeElement as HTMLElement).hasAttribute('data-esp-initial')).toBe(true)
    win.dispatchEvent(new win.MessageEvent('message', { data: JSON.stringify({ v: 1, n: 'ZZZZZZZZZZZZZZZZZZZZZZZZ', t: 'focus', where: 'last' }) }))
    win.dispatchEvent(new win.MessageEvent('message', { data: 'not json' }))
    expect((doc.activeElement as HTMLElement).hasAttribute('data-esp-initial')).toBe(true)
  })

  it('does not read a string command on the web, where there is no ReactNativeWebView', async () => {
    const { doc, win } = open(document1)
    await tick()
    win.dispatchEvent(new win.MessageEvent('message', { data: JSON.stringify(focusCommand(NONCE, 'last')), source: win }))
    expect(doc.activeElement === doc.body || doc.activeElement === null).toBe(true)
  })

  it('reports a swipe down on a sheet that allows it and not on a modal', async () => {
    const sheet = { ...document1, format: 'bottom_sheet' } as InAppDocument
    const a = open(sheet)
    const b = open(document1)
    await tick()
    const touch = (o: ReturnType<typeof open>, y: number, type: string) => {
      const event: any = new o.win.Event(type, { bubbles: true })
      event.touches = [{ clientY: y }]
      o.doc.dispatchEvent(event)
    }
    for (const o of [a, b]) {
      touch(o, 100, 'touchstart')
      touch(o, 150, 'touchmove')
      touch(o, 190, 'touchmove')
      touch(o, 260, 'touchmove')
    }
    await tick()
    expect(a.got.filter((m) => m.t === 'dismiss').map((m) => m.reason)).toEqual(['swipe'])
    expect(b.got.filter((m) => m.t === 'dismiss')).toEqual([])
  })
})

describe('the page of the frame (IAM-14.2)', () => {
  const doc: InAppDocument = { schema: 1, format: 'modal', dismiss: { mode: 'dismissible' }, blocks: [{ id: 't1', type: 'title', text: 'A <b>title</b>' }] } as InAppDocument
  const rendered = renderMessage(doc, undefined, { campaignName: 'Welcome' })

  it('carries the policy before the card, one script with the nonce, and nothing that loads', () => {
    const html = buildFrameDocument(rendered, NONCE)
    expect(html.startsWith('<!doctype html><html lang="en" dir="ltr"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; script-src \'nonce-' + NONCE + '\'">')).toBe(true)
    expect(html.match(/<script/g)).toHaveLength(1)
    expect(html).toContain('<script nonce="' + NONCE + '">')
    expect(html).not.toMatch(/<(link|iframe|object|embed|base|form|a)[\s>]/)
    expect(html).not.toMatch(/(src|href|action|srcset)=["']?(https?:|\/\/|javascript:)/i)
    expect(html).toContain('<title>A &lt;b&gt;title&lt;/b&gt;</title>')
  })

  it('changes the policy and the script with the nonce of every frame', () => {
    const other = 'ZyXwVuTsRqPoNmLkJiHgFe98'
    const a = buildFrameDocument(rendered, NONCE)
    const b = buildFrameDocument(rendered, other)
    expect(a).not.toBe(b)
    expect(b).toContain("script-src 'nonce-" + other + "'")
    expect(b).toContain('<script nonce="' + other + '">')
    expect(b).not.toContain(NONCE)
    expect(() => buildFrameDocument(rendered, 'short')).toThrow()
  })

  it('is parsed as one dialog with the script last (DOM test)', () => {
    const dom = new JSDOM(buildFrameDocument(rendered, NONCE), { virtualConsole: quiet() })
    const d = dom.window.document
    expect(d.documentElement.getAttribute('lang')).toBe('en')
    expect(d.querySelector('meta[http-equiv="Content-Security-Policy"]')).not.toBeNull()
    expect(d.querySelectorAll('script')).toHaveLength(1)
    expect(d.body.lastElementChild!.tagName).toBe('SCRIPT')
    expect(d.querySelector('[role="dialog"] h2')!.textContent).toBe('A <b>title</b>')
    expect(d.title).toBe('A <b>title</b>')
  })

  it('names a card with no title by the campaign in the page title', () => {
    const r = renderMessage({ ...doc, blocks: [{ id: 'p1', type: 'text', text: 'x' }] } as InAppDocument, undefined, { campaignName: 'Welcome' })
    expect(buildFrameDocument(r, NONCE)).toContain('<title>Welcome</title>')
  })
})

describe('the frame must answer ready in 2 seconds (IAM-14.5)', () => {
  it('times out after exactly 2 seconds without ready', async () => {
    const clock = new FakeClock()
    const timedOut = jest.fn()
    createReadyWatchdog(clock.ports(), timedOut)
    await clock.advance(1999)
    expect(timedOut).not.toHaveBeenCalled()
    await clock.advance(1)
    expect(timedOut).toHaveBeenCalledTimes(1)
    await clock.advance(10000)
    expect(timedOut).toHaveBeenCalledTimes(1)
  })

  it('stays quiet when ready arrives in time and refuses a late ready', async () => {
    const clock = new FakeClock()
    const timedOut = jest.fn()
    const early = createReadyWatchdog(clock.ports(), timedOut)
    await clock.advance(1500)
    expect(early.ready()).toBe(true)
    await clock.advance(5000)
    expect(timedOut).not.toHaveBeenCalled()
    const late = createReadyWatchdog(clock.ports(), timedOut)
    await clock.advance(2000)
    expect(timedOut).toHaveBeenCalledTimes(1)
    expect(late.ready()).toBe(false)
  })

  it('does not fire after it was cancelled', async () => {
    const clock = new FakeClock()
    const timedOut = jest.fn()
    createReadyWatchdog(clock.ports(), timedOut).cancel()
    await clock.advance(10000)
    expect(timedOut).not.toHaveBeenCalled()
  })
})
