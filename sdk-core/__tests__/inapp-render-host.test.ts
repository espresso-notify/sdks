// feature: inapp.host
//
// What the web and the React Native hosts share (IAM-14.4, IAM-14.5, IAM-14.8, IAM-15.5, IAM-15.8): the frame is prepared with a nonce of its own, a
// missing image is `render_timeout`, a frame can only ask for what the message allows, the height stops at 90% and a custom renderer gets the object.
import {
  HostRefusal,
  cappedHeight,
  customRenderPayload,
  frameDismissAllowed,
  prepareFrame,
  renderMessage,
  routeFrameMessage,
  runCustomRenderer,
} from '../src/inapp-render'
import type { HostSink, ShowRequest } from '../src/inapp-render'
import type { DeviceFacts, InAppDocument } from '../src/inapp/types'

const device: DeviceFacts = { platform: 'web', locale: 'pt-BR', permission: 'default' }
function doc(blocks: any[], extra: Record<string, unknown> = {}): InAppDocument {
  return { schema: 1, format: 'modal', dismiss: { mode: 'dismissible', backdrop: true, escape: true, swipe: true }, blocks, ...extra } as InAppDocument
}
function request(over: Partial<ShowRequest> = {}): ShowRequest {
  return { content: doc([{ id: 't1', type: 'title', text: 'Hi' }]), images: {}, device, ...over }
}
function sink(): HostSink & { calls: Array<[string, ...unknown[]]> } {
  const calls: Array<[string, ...unknown[]]> = []
  return {
    calls,
    reportDisplayed: () => calls.push(['displayed']),
    reportRenderFailed: (c) => calls.push(['renderFailed', c]),
    reportError: (c) => calls.push(['error', c]),
    dismiss: (r) => calls.push(['dismiss', r]),
    setInteraction: (a) => calls.push(['interaction', a]),
    setScreenReader: (a) => calls.push(['screenReader', a]),
    runButton: (id) => calls.push(['button', id]),
  }
}
function refusal(fn: () => unknown): string {
  try {
    fn()
  } catch (e) {
    if (e instanceof HostRefusal) return e.code
    throw e
  }
  return ''
}
const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}

describe('prepareFrame', () => {
  it('draws the message for the device and gives the frame a nonce that is in its policy and its script', () => {
    const frame = prepareFrame(request(), seeded(7))
    expect(frame.nonce).toMatch(/^[A-Za-z0-9_-]{24}$/)
    expect(frame.html).toContain("script-src 'nonce-" + frame.nonce + "'")
    expect(frame.html).toContain('<script nonce="' + frame.nonce + '">')
    expect(frame.rendered.format).toBe('modal')
  })

  it('makes a new nonce for every frame', () => {
    const random = seeded(7)
    const nonces = new Set([prepareFrame(request(), random).nonce, prepareFrame(request(), random).nonce, prepareFrame(request(), random).nonce])
    expect(nonces.size).toBe(3)
  })

  it('answers render_timeout for an image that is not in the cache, and render_invalid for a document the renderer refuses', () => {
    const withImage = request({ content: doc([{ id: 'i', type: 'image', asset_id: 'a1', alt: 'x' }]) })
    expect(refusal(() => prepareFrame(withImage, seeded(1)))).toBe('render_timeout')
    expect(prepareFrame({ ...withImage, images: { a1: 'data:image/png;base64,AAAA' } }, seeded(1)).html).toContain('data:image/png;base64,AAAA')
    expect(refusal(() => prepareFrame(request({ content: doc([{ id: 't', type: 'title', text: 'Hi {{name}}' }]) }), seeded(1)))).toBe('render_invalid')
    expect(refusal(() => prepareFrame(request({ content: doc([{ id: 't', type: 'title', text: 42 as any }]) }), seeded(1)))).toBe('render_invalid')
  })

  it('passes the forced theme, the locale, the variables and reduced motion on', () => {
    const frame = prepareFrame(
      request({ content: doc([{ id: 't', type: 'title', text: 'Hi {{n|"x"}}' }], { default_locale: 'en', locales: { pt: { t: { text: 'Oi {{n|"x"}}' } } } }), variables: { n: 'Ana' }, colorScheme: 'dark' }),
      seeded(3),
      { reducedMotion: true },
    )
    expect(frame.html).toContain('>Oi Ana</h2>')
    expect(frame.rendered.theme).toBe('dark')
    expect(frame.html).not.toContain('@keyframes')
  })

  it('lets a non-render error through', () => {
    expect(() => prepareFrame(request({ content: null as any }), seeded(1))).toThrow()
  })
})

describe('what a frame may ask for (IAM-15.8)', () => {
  const rendered = (extra: Record<string, unknown>, format = 'modal') => renderMessage(doc([{ id: 'b1', type: 'button', label: 'Go', action: { type: 'dismiss' } }], { format, ...extra }), undefined, {})

  it.each([
    ['close_button', {}, 'modal', true],
    ['close_button', { dismiss: { mode: 'blocking' } }, 'fullscreen', false],
    ['escape', {}, 'modal', true],
    ['escape', { dismiss: { escape: false } }, 'modal', false],
    ['escape', { dismiss: { mode: 'blocking' } }, 'fullscreen', false],
    ['swipe', {}, 'bottom_sheet', true],
    ['swipe', { dismiss: { swipe: false } }, 'bottom_sheet', false],
    ['swipe', {}, 'modal', false],
    ['swipe', {}, 'banner_top', false],
  ] as const)('%s on %j (%s) is %s', (reason, extra, format, allowed) => {
    expect(frameDismissAllowed(reason, rendered(extra, format))).toBe(allowed)
  })

  it('runs a button the card drew and ignores one it did not', () => {
    const r = rendered({})
    const s = sink()
    expect(routeFrameMessage({ t: 'action', button_id: 'b1' }, r, s)).toBe(true)
    expect(routeFrameMessage({ t: 'action', button_id: 'nope' }, r, s)).toBe(false)
    expect(s.calls).toEqual([['button', 'b1']])
  })

  it('does not run a button that was left out for this device', () => {
    const hidden = renderMessage(doc([{ id: 'b1', type: 'button', label: 'Turn on', action: { type: 'request_push_permission' } }]), undefined, { device: { platform: 'web', permission: 'granted' } })
    const s = sink()
    expect(routeFrameMessage({ t: 'action', button_id: 'b1' }, hidden, s)).toBe(false)
    expect(s.calls).toEqual([])
  })

  it('reports the dismissals the message allows and nothing else', () => {
    const r = rendered({ dismiss: { escape: false } })
    const s = sink()
    expect(routeFrameMessage({ t: 'dismiss', reason: 'close_button' }, r, s)).toBe(true)
    expect(routeFrameMessage({ t: 'dismiss', reason: 'escape' }, r, s)).toBe(false)
    expect(routeFrameMessage({ t: 'ready' }, r, s)).toBe(false)
    expect(routeFrameMessage({ t: 'size', height: 10 }, r, s)).toBe(false)
    expect(routeFrameMessage({ t: 'focus_edge', edge: 'end' }, r, s)).toBe(false)
    expect(s.calls).toEqual([['dismiss', 'close_button']])
  })
})

describe('the height of the frame (IAM-15.5)', () => {
  it('follows the content up to 90% of the window', () => {
    expect(cappedHeight(300, 800)).toBe(300)
    expect(cappedHeight(720, 800)).toBe(720)
    expect(cappedHeight(721, 800)).toBe(720)
    expect(cappedHeight(5000, 800)).toBe(720)
    expect(cappedHeight(5000, 667)).toBe(600)
    expect(cappedHeight(-3, 800)).toBe(0)
    expect(cappedHeight(100.9, 800)).toBe(100)
  })
})

describe('the object of a custom renderer (IAM-14.8)', () => {
  const d = doc(
    [
      { id: 't1', type: 'title', text: 'Hi {{first_name|"there"}}' },
      { id: 'c', type: 'columns', columns: [[{ id: 'p1', type: 'text', text: 'Order {{event.order_id|"x"}}' }], []] },
      { id: 'g', type: 'button_group', buttons: [{ id: 'b1', type: 'button', label: 'Open', action: { type: 'dismiss' } }] },
    ],
    { default_locale: 'en', locales: { pt: { b1: { label: 'Abrir' } } }, data: { campaign: 'welcome' } },
  )

  it('hands over the document with the language and the variables resolved, the values, the kit and the data', () => {
    const payload = customRenderPayload(request({ content: d, variables: { first_name: 'Ana' }, event: { order_id: 7 }, kit: { radius: 4, theme_mode: 'dark', tokens: { 'brand.primary': { light: '#112233', dark: '#445566' } } } }))
    expect((payload.document.blocks[0] as any).text).toBe('Hi Ana')
    expect((payload.document.blocks[1] as any).columns[0][0].text).toBe('Order 7')
    expect((payload.document.blocks[2] as any).buttons[0].label).toBe('Abrir')
    expect((payload.document as any).locales).toBeUndefined()
    expect(payload.variables).toEqual({ first_name: 'Ana', 'event.order_id': '7' })
    expect(payload.kit.tokens['brand.primary']).toEqual({ light: '#112233', dark: '#445566' })
    expect(payload.kit.tokens['brand.text']).toEqual({ light: '#18181b', dark: '#f4f4f5' })
    expect(payload.kit.radius).toBe(4)
    expect(payload.kit.theme_mode).toBe('dark')
    expect(payload.data).toEqual({ campaign: 'welcome' })
  })

  it('uses the fallback for a missing value and does not touch the document it was given', () => {
    const before = JSON.stringify(d)
    const payload = customRenderPayload(request({ content: d }))
    expect(payload.variables).toEqual({ first_name: 'there', 'event.order_id': 'x' })
    expect(JSON.stringify(d)).toBe(before)
    expect(customRenderPayload(request({ content: doc([{ id: 't', type: 'title', text: 'x' }]) })).data).toBeNull()
  })

  it('fails like the renderer for a variable with neither a value nor a fallback and for a kit colour that is not #rrggbb', () => {
    expect(() => customRenderPayload(request({ content: doc([{ id: 't', type: 'title', text: 'Hi {{n}}' }]) }))).toThrow()
    expect(() => customRenderPayload(request({ kit: { tokens: { 'brand.primary': { light: 'red', dark: '#000000' } } } }))).toThrow()
  })
})

describe('a registered renderer takes the message instead of a frame (IAM-14.8)', () => {
  it('is not used when none is registered', () => {
    const s = sink()
    expect(runCustomRenderer(null, request(), s)).toBe(false)
    expect(runCustomRenderer(undefined, request(), s)).toBe(false)
    expect(s.calls).toEqual([])
  })

  it('gets the payload and controls that act on the engine', () => {
    const s = sink()
    let received: any
    const used = runCustomRenderer(
      (payload, controls) => {
        received = payload
        controls.displayed()
        controls.action('b1')
        controls.dismiss()
        controls.dismiss('close_button')
      },
      request(),
      s,
    )
    expect(used).toBe(true)
    expect(received.document.blocks[0].text).toBe('Hi')
    expect(s.calls).toEqual([['displayed'], ['button', 'b1'], ['dismiss', 'programmatic'], ['dismiss', 'close_button']])
  })

  it('reports render_invalid when the renderer throws or the document cannot be resolved', () => {
    const thrown = sink()
    expect(runCustomRenderer(() => { throw new Error('boom') }, request(), thrown)).toBe(true)
    expect(thrown.calls).toEqual([['renderFailed', 'render_invalid']])
    const unresolved = sink()
    let called = false
    runCustomRenderer(() => { called = true }, request({ content: doc([{ id: 't', type: 'title', text: 'Hi {{n}}' }]) }), unresolved)
    expect(called).toBe(false)
    expect(unresolved.calls).toEqual([['renderFailed', 'render_invalid']])
  })
})
