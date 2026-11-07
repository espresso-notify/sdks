/**
 * @jest-environment jsdom
 */
// feature: inapp.render
//
// Escape, variables and the policy of the sandbox (IAM-14.1, IAM-14.2, IAM-14.7, IAM-05.3, IAM-05.4). The variable samples are the ones the backend reads
// (backend/internal/pkg/inappschema/testdata/cases.json, section `variables`).
import * as fs from 'fs'
import * as path from 'path'
import {
  MAX_VARIABLE_VALUE_CHARS,
  RenderInvalid,
  assertImageDataUri,
  assertNonce,
  buildCsp,
  bytesToBase64,
  escapeText,
  imageDataUri,
  newNonce,
  parseVariables,
  renderMessage,
  substituteVariables,
  variableProblems,
} from '../src/inapp-render'
import type { InAppDocument } from '../src/inapp/types'

const SHARED = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'backend', 'internal', 'pkg', 'inappschema', 'testdata', 'cases.json'), 'utf8'))

function doc(blocks: any[], extra: Record<string, unknown> = {}): InAppDocument {
  return { schema: 1, format: 'modal', dismiss: { mode: 'dismissible' }, blocks, ...extra } as InAppDocument
}
function reason(fn: () => unknown): string {
  try {
    fn()
  } catch (e) {
    if (e instanceof RenderInvalid) return e.reason
    throw e
  }
  return ''
}

describe('variables: the samples shared with the backend', () => {
  it('has the samples', () => {
    expect(SHARED.variables.length).toBeGreaterThanOrEqual(17)
  })
  for (const sample of SHARED.variables as any[]) {
    it('reads ' + JSON.stringify(sample.text).slice(0, 60), () => {
      const parsed = parseVariables(sample.text)
      if (sample.error) {
        expect(parsed.error).toBe(sample.error)
      } else {
        expect(parsed.error).toBeNull()
        expect(parsed.variables.map((v) => ({ name: v.name, event: v.event, fallback: v.fallback, has_fallback: v.hasFallback }))).toEqual(sample.variables)
      }
      expect(variableProblems(sample.text)).toEqual(sample.problems)
    })
  }
})

describe('escape (IAM-14.1, IAM-14.7)', () => {
  it('escapes the characters that open markup, an attribute or a template', () => {
    expect(escapeText('<script>alert("x")</script> & \'y\' `z`')).toBe('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;y&#39; &#96;z&#96;')
    expect(escapeText('plain text 12345 çãõ 😀')).toBe('plain text 12345 çãõ 😀')
    expect(escapeText('a\nb\tc')).toBe('a\nb\tc')
  })
  it('refuses what has no faithful form', () => {
    expect(reason(() => escapeText('x\u0000y'))).toBe('text_not_escapable')
    expect(reason(() => escapeText('\udc00'))).toBe('text_not_escapable')
    expect(reason(() => escapeText('ok \ud83d'))).toBe('text_not_escapable')
    expect(reason(() => escapeText(7))).toBe('text_invalid')
    expect(reason(() => escapeText(null))).toBe('text_invalid')
  })
})

describe('texts with markup appear as text and nothing executes (IAM-14.7)', () => {
  const hostile = {
    title: '<script>window.__pwned = 1</script>',
    text: '<img src=x onerror="window.__pwned=2"> javascript:window.__pwned=3 </style><script>window.__pwned=4</script> "quote" & \'single\'',
    label: '" onclick="window.__pwned=5" x="',
    alt: '"><svg onload="window.__pwned=6">',
  }
  const hostileDoc = doc([
    { id: 'close1', type: 'close', label: hostile.label },
    { id: 'img1', type: 'image', asset_id: 'a', alt: hostile.alt },
    { id: 't1', type: 'title', text: hostile.title },
    { id: 'p1', type: 'text', text: hostile.text },
    { id: 'b1', type: 'button', label: hostile.label, action: { type: 'dismiss' } },
  ])
  const rendered = renderMessage(hostileDoc, undefined, { images: { a: 'data:image/png;base64,AAAA' }, campaignName: hostile.alt })

  it('leaves no tag, attribute or script the document did not write (string test)', () => {
    // Take out every well-formed tag; what is left is text and must hold no angle bracket, so nothing the document wrote became a tag.
    const tag = /<\/?([a-zA-Z][a-zA-Z0-9]*)((?:\s+[a-zA-Z][a-zA-Z0-9-]*(?:="[^"<>]*")?)*)\s*\/?>/g
    const names = new Set<string>()
    const attributes = new Set<string>()
    const leftover = rendered.body.replace(tag, (_all, name: string, attrs: string) => {
      names.add(name.toLowerCase())
      for (const m of attrs.matchAll(/\s+([a-zA-Z][a-zA-Z0-9-]*)(?:="[^"]*")?/g)) attributes.add(m[1].toLowerCase())
      return ''
    })
    expect(leftover).not.toMatch(/[<>]/)
    expect(names).toEqual(new Set(['div', 'button', 'svg', 'path', 'img', 'h2', 'p']))
    for (const name of attributes) expect(name).not.toMatch(/^on/)
    expect(attributes).toEqual(new Set(['class', 'role', 'aria-modal', 'tabindex', 'aria-labelledby', 'lang', 'dir', 'data-esp-escape', 'id', 'type', 'data-esp-close', 'aria-label', 'viewbox', 'width', 'height', 'aria-hidden', 'focusable', 'd', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'src', 'alt', 'data-esp-initial', 'data-esp-button']))
    expect(rendered.body).not.toContain('<script')
    expect(rendered.body).not.toContain('</style')
    expect(rendered.css).not.toContain('pwned')
    expect(rendered.css).not.toContain('<')
  })

  it('shows every hostile string as text in a real DOM and runs nothing (DOM test)', () => {
    ;(window as any).__pwned = 0
    document.body.innerHTML = rendered.body
    expect((window as any).__pwned).toBe(0)
    expect(document.querySelectorAll('script,iframe,object,embed,link,meta,form,a,base').length).toBe(0)
    for (const el of Array.from(document.body.querySelectorAll('*'))) {
      for (const attr of Array.from(el.attributes)) expect(attr.name.toLowerCase()).not.toMatch(/^on/)
    }
    expect(document.querySelector('h2')!.textContent).toBe(hostile.title)
    expect(document.querySelector('p')!.textContent).toBe(hostile.text)
    expect(document.querySelector('button.esp-btn')!.textContent).toBe(hostile.label)
    expect(document.querySelector('button.esp-close')!.getAttribute('aria-label')).toBe(hostile.label)
    expect(document.querySelector('img')!.getAttribute('alt')).toBe(hostile.alt)
    expect(document.querySelector('[role="dialog"]')!.getAttribute('aria-label')).toBeNull()
  })

  it('does not let the document reach the stylesheet either', () => {
    expect(reason(() => renderMessage(doc([{ id: 't', type: 'title', text: 'x' }], { style: { max_width: '1px}body{x' } }), undefined, {}))).toBe('field_invalid')
    expect(reason(() => renderMessage(doc([{ id: 't', type: 'title', text: 'x' }], { style: { max_width: 199 } }), undefined, {}))).toBe('field_invalid')
    expect(reason(() => renderMessage(doc([{ id: 't', type: 'title', text: 'x' }], { style: { background: 'red' } }), undefined, {}))).toBe('color_not_token')
    expect(reason(() => renderMessage(doc([{ id: 't', type: 'title', text: 'x' }], { style: { backdrop_opacity: 2 } }), undefined, {}))).toBe('field_invalid')
    expect(renderMessage(doc([{ id: 't', type: 'title', text: 'x' }], { style: { max_width: 720 } }), undefined, {}).css).toContain('--esp-max-w:720px;')
  })
})

describe('variable values (IAM-05.3)', () => {
  const titled = (text: string) => doc([{ id: 't1', type: 'title', text }])

  it('fills a name from the device, an event name from the event, and falls back otherwise', () => {
    const text = 'Hi {{first_name|"there"}}, order {{event.order_id|"your order"}}'
    expect(substituteVariables(text, { values: { first_name: 'Ana' }, event: { order_id: 4521 } })).toBe('Hi Ana, order 4521')
    expect(substituteVariables(text, {})).toBe('Hi there, order your order')
    expect(substituteVariables(text, { values: { order_id: 'x' }, event: { first_name: 'x' } })).toBe('Hi there, order your order')
  })

  it('never reads the prototype and treats an empty or unsupported value as no value', () => {
    expect(substituteVariables('{{constructor|"fb"}} {{__proto__|"fb2"}}', { values: {} })).toBe('fb fb2')
    expect(substituteVariables('{{a|"fb"}}', { values: { a: '' } })).toBe('fb')
    expect(substituteVariables('{{a|"fb"}}', { values: { a: { x: 1 } } })).toBe('fb')
    expect(substituteVariables('{{a|"fb"}}', { values: { a: NaN } })).toBe('fb')
    expect(substituteVariables('{{a|"fb"}} {{b|"fb"}}', { values: { a: true, b: 0 } })).toBe('true 0')
  })

  it('never turns a value into markup', () => {
    const r = renderMessage(titled('Hi {{name|"there"}}'), undefined, { variables: { name: '<b>Ana</b><script>x()</script>' } })
    expect(r.body).toContain('Hi &lt;b&gt;Ana&lt;/b&gt;&lt;script&gt;x()&lt;/script&gt;</h2>')
    expect(r.body).not.toContain('<b>')
    document.body.innerHTML = r.body
    expect(document.querySelector('h2')!.textContent).toBe('Hi <b>Ana</b><script>x()</script>')
    expect(document.querySelectorAll('b,script').length).toBe(0)
  })

  it('uses the fallback when there is no value, and fails the render when there is neither', () => {
    expect(renderMessage(titled('Hi {{name|"there"}}'), undefined, {}).body).toContain('>Hi there</h2>')
    expect(reason(() => renderMessage(titled('Hi {{name}}'), undefined, {}))).toBe('variable_unresolved')
    expect(reason(() => renderMessage(titled('Hi {{name|"  "}}'), undefined, {}))).toBe('variable_unresolved')
    expect(renderMessage(titled('Hi {{name}}'), undefined, { variables: { name: 'Ana' } }).body).toContain('>Hi Ana</h2>')
  })

  it('cuts a value of 10 KB', () => {
    const big = 'x'.repeat(10 * 1024)
    const r = renderMessage(titled('{{v|"fb"}}'), undefined, { variables: { v: big } })
    const drawn = r.body.match(/>(x+)<\/h2>/)![1]
    expect(drawn.length).toBe(MAX_VARIABLE_VALUE_CHARS)
    const emoji = Array.from({ length: 700 }, () => '😀').join('')
    expect(Array.from(substituteVariables('{{v|"fb"}}', { values: { v: emoji } })).length).toBe(MAX_VARIABLE_VALUE_CHARS)
    expect(substituteVariables('{{v|"fb"}}', { values: { v: 'x'.repeat(MAX_VARIABLE_VALUE_CHARS) } }).length).toBe(MAX_VARIABLE_VALUE_CHARS)
  })

  it('keeps a malformed opening as text and keeps Latin digits', () => {
    expect(substituteVariables('Open {{ here and {{Name|"x"}} and {{n|"0"}}', { values: { n: 12345 } })).toBe('Open {{ here and {{Name|"x"}} and 12345')
  })

  it('fills the variables of every place a text goes: label, alt, close label and the text of a language', () => {
    const d = doc(
      [
        { id: 'close1', type: 'close', label: 'Close {{n|"x"}}' },
        { id: 'img1', type: 'image', asset_id: 'a', alt: 'Photo of {{n|"x"}}' },
        { id: 't1', type: 'title', text: 'en {{n|"x"}}' },
        { id: 'b1', type: 'button', label: 'Go {{n|"x"}}', action: { type: 'dismiss' } },
      ],
      { default_locale: 'en', locales: { pt: { t1: { text: 'pt {{n|"y"}}' } } } },
    )
    const r = renderMessage(d, undefined, { variables: { n: 'Ana' }, images: { a: 'data:image/png;base64,AAAA' }, locale: 'pt-BR' })
    for (const expected of ['aria-label="Close Ana"', 'alt="Photo of Ana"', '>pt Ana</h2>', '>Go Ana</button>']) expect(r.body).toContain(expected)
  })

  it('refuses a variable where it can do harm', () => {
    const v = '{{x|"a"}}'
    expect(reason(() => renderMessage(doc([{ id: v, type: 'title', text: 'x' }]), undefined, {}))).toBe('variable_not_allowed')
    expect(reason(() => renderMessage(doc([{ id: 't', type: 'title', text: 'x', color: v }]), undefined, {}))).toBe('variable_not_allowed')
    expect(reason(() => renderMessage(doc([{ id: 't', type: 'title', text: 'x', size: v }]), undefined, {}))).toBe('variable_not_allowed')
    expect(reason(() => renderMessage(doc([{ id: 't', type: 'text', text: 'x', align: v }]), undefined, {}))).toBe('variable_not_allowed')
    expect(reason(() => renderMessage(doc([{ id: 'i', type: 'image', asset_id: v, alt: 'x' }]), undefined, { images: { [v]: 'data:image/png;base64,AAAA' } }))).toBe('variable_not_allowed')
    expect(reason(() => renderMessage(doc([{ id: 'b', type: 'button', label: 'x', style: v, action: { type: 'dismiss' } }]), undefined, {}))).toBe('variable_not_allowed')
  })
})

describe('the policy of the sandbox (IAM-14.2)', () => {
  it('is exactly the policy of the spec', () => {
    expect(buildCsp('AbCdEfGhIjKlMnOpQrStUv12')).toBe("default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'nonce-AbCdEfGhIjKlMnOpQrStUv12'")
  })
  it('changes with the nonce, and a new nonce is made for every frame', () => {
    let seed = 1
    const random = (): number => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    const a = newNonce(random)
    const b = newNonce(random)
    expect(a).not.toBe(b)
    expect(a).toMatch(/^[A-Za-z0-9_-]{24}$/)
    expect(buildCsp(a)).not.toBe(buildCsp(b))
    expect(buildCsp(a)).toContain("'nonce-" + a + "'")
    expect(newNonce(() => 0.999999999)).toMatch(/^[A-Za-z0-9_-]{24}$/)
  })
  it('refuses a nonce that could change the policy', () => {
    for (const bad of ["abc'; script-src *", 'short', 'a'.repeat(65), '', 'AbCdEfGhIjKlMnOp QrSt', 'AbCdEfGhIjKlMnOp;QrSt1234']) {
      expect(reason(() => buildCsp(bad))).toBe('nonce_invalid')
      expect(reason(() => assertNonce(bad))).toBe('nonce_invalid')
    }
  })
})

describe('images only as data: addresses', () => {
  it('encodes bytes exactly as base64 does', () => {
    for (let length = 0; length < 12; length++) {
      const bytes = Array.from({ length }, (_, i) => (i * 37 + 11) & 255)
      expect(bytesToBase64(bytes)).toBe(Buffer.from(bytes).toString('base64'))
    }
    const png = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 255, 128])
    expect(imageDataUri('image/png', png)).toBe('data:image/png;base64,' + Buffer.from(png).toString('base64'))
    expect(assertImageDataUri(imageDataUri('image/webp', png), 'i')).toMatch(/^data:image\/webp;base64,/)
  })
  it('refuses a type that can carry script and an empty image', () => {
    expect(reason(() => imageDataUri('image/svg+xml', [1, 2, 3]))).toBe('image_type_not_allowed')
    expect(reason(() => imageDataUri('text/html', [1, 2, 3]))).toBe('image_type_not_allowed')
    expect(reason(() => imageDataUri('image/png', []))).toBe('image_empty')
  })
  it('refuses any src that is not an image data: address', () => {
    for (const bad of ['https://example.com/a.png', '//example.com/a.png', 'javascript:alert(1)', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:text/html;base64,PHNjcmlwdD4=', 'data:image/png;base64,AAAA" onerror="x', 'data:image/png,abc', 'blob:https://x/1', '']) {
      expect(reason(() => assertImageDataUri(bad, 'i'))).toBe('image_not_data_uri')
      expect(reason(() => renderMessage(doc([{ id: 'i', type: 'image', asset_id: 'a', alt: 'x' }]), undefined, { images: { a: bad } }))).toBe('image_not_data_uri')
    }
    expect(reason(() => assertImageDataUri(42, 'i'))).toBe('image_not_data_uri')
  })
})
