// feature: inapp.render
//
// The pure renderer (IAM-14.1, IAM-15, IAM-26, IAM-03.9). The golden fixtures are shared with the dashboard preview (IAM-05.5): they live in
// sdk-parity/fixtures/inapp-render and are compared byte for byte. Set UPDATE_GOLDEN=1 to rewrite them after a deliberate change.
import * as fs from 'fs'
import * as path from 'path'
import { INAPP_MAX_HEIGHT_RATIO, RenderInvalid, pickLocale, renderMessage, renderToString } from '../src/inapp-render'
import type { RenderEnv } from '../src/inapp-render'
import type { BundleKit, InAppDocument } from '../src/inapp/types'

const FIXTURES = path.join(__dirname, '..', '..', 'sdk-parity', 'fixtures', 'inapp-render')

interface Case {
  name: string
  document: InAppDocument
  kit?: BundleKit
  env?: RenderEnv
}
const cases: Case[] = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'cases.json'), 'utf8'))

function render(c: Case) {
  return renderMessage(c.document, c.kit, c.env)
}
function byName(name: string): Case {
  const found = cases.find((c) => c.name === name)
  if (!found) throw new Error('no fixture ' + name)
  return found
}
function doc(format: InAppDocument['format'], blocks: any[], extra: Record<string, unknown> = {}): InAppDocument {
  return { schema: 1, format, dismiss: { mode: 'dismissible', backdrop: true, escape: true, swipe: true }, blocks, ...extra } as InAppDocument
}
function css(d: InAppDocument, kit?: BundleKit, env?: RenderEnv): string {
  return renderMessage(d, kit, env).css
}

describe('golden fixtures (IAM-05.5)', () => {
  it('has at least 12 documents and the five formats in light and dark', () => {
    expect(cases.length).toBeGreaterThanOrEqual(12)
    for (const format of ['modal', 'fullscreen', 'banner_top', 'banner_bottom', 'bottom_sheet']) {
      for (const theme of ['light', 'dark']) {
        expect(cases.some((c) => c.document.format === format && c.env && c.env.theme === theme)).toBe(true)
      }
    }
  })

  for (const c of cases) {
    it('renders ' + c.name + ' byte for byte', () => {
      const file = path.join(FIXTURES, 'golden', c.name + '.html')
      const actual = renderToString(render(c))
      if (process.env.UPDATE_GOLDEN === '1') fs.writeFileSync(file, actual)
      expect(actual).toBe(fs.readFileSync(file, 'utf8'))
    })
  }

  it('gives the same bytes when called twice (deterministic)', () => {
    for (const c of cases) expect(renderToString(render(c))).toBe(renderToString(render(c)))
  })
})

describe('roles and names (IAM-15.1, IAM-15.3)', () => {
  it.each(['modal', 'fullscreen', 'bottom_sheet'] as const)('%s is a modal dialog named by its first title', (format) => {
    const r = renderMessage(doc(format, [{ id: 'p0', type: 'text', text: 'Before' }, { id: 'ttl', type: 'title', text: 'Hello' }, { id: 't2', type: 'title', text: 'Second' }]), undefined, {})
    expect(r.body).toContain('role="dialog"')
    expect(r.body).toContain('aria-modal="true"')
    expect(r.body).toContain('aria-labelledby="esp-b-ttl"')
    expect(r.body).toContain('<h2 id="esp-b-ttl"')
    expect(r.labelledBy).toBe('esp-b-ttl')
    expect(r.body).not.toContain('role="region"')
  })

  it('names a dialog without a title by the campaign name', () => {
    const r = renderMessage(doc('modal', [{ id: 'p1', type: 'text', text: 'Hi' }]), undefined, { campaignName: 'Welcome tour' })
    expect(r.body).toContain('aria-label="Welcome tour"')
    expect(r.body).not.toContain('aria-labelledby')
    expect(r.labelledBy).toBeNull()
  })

  it.each(['banner_top', 'banner_bottom'] as const)('%s is a region with an accessible name and no modal role', (format) => {
    const r = renderMessage(doc(format, [{ id: 't1', type: 'title', text: 'Sale' }]), undefined, {})
    expect(r.body).toContain('role="region"')
    expect(r.body).toContain('aria-labelledby="esp-b-t1"')
    expect(r.body).not.toContain('role="dialog"')
    expect(r.body).not.toContain('aria-modal')
    const named = renderMessage(doc(format, [{ id: 'p1', type: 'text', text: 'Sale' }]), undefined, { campaignName: 'Banner' })
    expect(named.body).toContain('role="region"')
    expect(named.body).toContain('aria-label="Banner"')
  })

  it('makes the first title focusable by script only', () => {
    const r = renderMessage(doc('modal', [{ id: 'a', type: 'title', text: 'One' }, { id: 'b', type: 'title', text: 'Two' }]), undefined, {})
    expect(r.body).toContain('<h2 id="esp-b-a" class="esp-title esp-s-lg esp-a-start esp-c-text" tabindex="-1" data-esp-initial>')
    expect(r.body.match(/tabindex="-1" data-esp-initial/g)).toHaveLength(1)
  })

  it('tells the host what the message allows', () => {
    expect(renderMessage(doc('modal', [{ id: 't', type: 'title', text: 'x' }]), undefined, {}).dismiss).toEqual({ mode: 'dismissible', backdrop: true, escape: true, swipe: true })
    const blocking = renderMessage(doc('fullscreen', [{ id: 't', type: 'title', text: 'x' }], { dismiss: { mode: 'blocking', backdrop: true, escape: true, swipe: true } }), undefined, {})
    expect(blocking.dismiss).toEqual({ mode: 'blocking', backdrop: false, escape: false, swipe: false })
    expect(blocking.body).not.toContain('data-esp-escape')
    expect(renderMessage(doc('modal', [{ id: 't', type: 'title', text: 'x' }], { dismiss: { mode: 'dismissible', backdrop: false, escape: false, swipe: true } }), undefined, {}).dismiss.backdrop).toBe(false)
  })
})

describe('size, target and scrolling (IAM-15.5, IAM-15.6)', () => {
  const sample = doc('modal', [{ id: 'close1', type: 'close' }, { id: 't1', type: 'title', text: 'Hi' }, { id: 'b1', type: 'button', label: 'Go', action: { type: 'dismiss' } }])

  it('gives buttons and the close control at least 44 by 44 CSS pixels', () => {
    const sheet = css(sample)
    expect(sheet).toMatch(/\.esp-btn\{[^}]*min-width:44px;min-height:44px/)
    expect(sheet).toMatch(/\.esp-close\{[^}]*min-width:44px;min-height:44px/)
  })

  it('sizes text in relative units only', () => {
    const sheet = css(sample)
    const sizes = [...sheet.matchAll(/font-size:([^;}]+)/g)].map((m) => m[1])
    expect(sizes.length).toBeGreaterThan(3)
    for (const size of sizes) expect(size).toMatch(/^[\d.]+(rem|em|%)$/)
  })

  it('scrolls inside the card and leaves the 90% cap to the host', () => {
    expect(INAPP_MAX_HEIGHT_RATIO).toBe(0.9)
    expect(css(sample)).toMatch(/\.esp-root\{[^}]*max-height:100%;overflow-x:hidden;overflow-y:auto/)
  })

  it('applies the safe-area insets to banners, fullscreen and the sheet, and not to the modal', () => {
    const blocks = [{ id: 't1', type: 'title', text: 'Hi' }]
    expect(css(doc('banner_top', blocks))).toContain('env(safe-area-inset-top,0px)')
    expect(css(doc('banner_top', blocks))).not.toContain('env(safe-area-inset-bottom')
    expect(css(doc('banner_bottom', blocks))).toContain('env(safe-area-inset-bottom,0px)')
    expect(css(doc('banner_bottom', blocks))).not.toContain('env(safe-area-inset-top')
    const full = css(doc('fullscreen', blocks))
    for (const side of ['top', 'bottom', 'left', 'right']) expect(full).toContain('env(safe-area-inset-' + side + ',0px)')
    expect(css(doc('bottom_sheet', blocks))).toContain('env(safe-area-inset-bottom,0px)')
    expect(css(doc('modal', blocks))).not.toContain('env(')
  })

  it('stacks the two columns below 420 px of container width', () => {
    const sheet = css(doc('modal', [{ id: 'c', type: 'columns', ratio: '1:1', columns: [[{ id: 'a', type: 'text', text: 'A' }], [{ id: 'b', type: 'text', text: 'B' }]] }]))
    expect(sheet).toContain('@container esp (max-width:419.98px){.esp-cols{grid-template-columns:1fr}}')
    expect(sheet).toContain('@supports not (container-type:inline-size){@media (max-width:419.98px)')
  })

  it('draws no entrance animation with reduced motion and guards it otherwise', () => {
    const blocks = [{ id: 't1', type: 'title', text: 'Hi' }]
    expect(css(doc('modal', blocks), undefined, { reducedMotion: true })).not.toContain('animation')
    const normal = css(doc('modal', blocks))
    expect(normal).toContain('@keyframes esp-in')
    expect(normal).toContain('@media (prefers-reduced-motion:reduce){.esp-root{animation:none}}')
  })
})

describe('language (IAM-26.2, IAM-15.10)', () => {
  const locales = { 'pt-BR': { t1: { text: 'Oi' } }, pt: { t1: { text: 'Ola' } }, 'es-MX': { t1: { text: 'Hola' } }, 'ar-EG': { t1: { text: 'مرحبا' } } }
  const d = doc('modal', [{ id: 't1', type: 'title', text: 'Hi' }], { default_locale: 'en-US', locales })

  it('picks the exact tag, then the language prefix, then the default texts', () => {
    expect(pickLocale(locales as any, 'pt-BR')).toBe('pt-BR')
    expect(pickLocale(locales as any, 'pt_br')).toBe('pt-BR')
    expect(pickLocale(locales as any, 'pt')).toBe('pt')
    expect(pickLocale(locales as any, 'es-AR')).toBe('es-MX')
    expect(pickLocale(locales as any, 'fr')).toBeNull()
    expect(pickLocale(undefined, 'pt')).toBeNull()
    const exact = renderMessage(d, undefined, { locale: 'pt-BR' })
    expect(exact.body).toContain('>Oi</h2>')
    expect(exact.lang).toBe('pt-BR')
    expect(renderMessage(d, undefined, { locale: 'es-AR' }).body).toContain('>Hola</h2>')
    const fallback = renderMessage(d, undefined, { locale: 'fr-FR' })
    expect(fallback.body).toContain('>Hi</h2>')
    expect(fallback.lang).toBe('en-US')
  })

  it.each(['ar-EG', 'ur'])('draws %s with lang, dir="rtl" and logical CSS only', (tag) => {
    const r = renderMessage(doc('modal', [{ id: 'close1', type: 'close' }, { id: 't1', type: 'title', text: 'Order 12345', align: 'start' }, { id: 'c', type: 'columns', columns: [[{ id: 'a', type: 'text', text: 'A' }], [{ id: 'b', type: 'text', text: 'B' }]] }], { default_locale: 'en-US', locales: { [tag]: { t1: { text: 'طلب 12345' } } } }), undefined, { locale: tag })
    expect(r.dir).toBe('rtl')
    expect(r.lang).toBe(tag)
    expect(r.body).toContain('lang="' + tag + '" dir="rtl"')
    expect(r.body).toContain('12345')
    expect(r.body).not.toMatch(/[٠-٩۰-۹]/)
    const physical = r.css.replace(/env\([^)]*\)/g, '')
    expect(physical).not.toMatch(/\b(left|right)\b/)
  })

  it('scans the CSS of every format in both directions for physical properties', () => {
    for (const format of ['modal', 'fullscreen', 'banner_top', 'banner_bottom', 'bottom_sheet'] as const) {
      for (const locale of ['en', 'ar']) {
        const sheet = css(doc(format, [{ id: 'close1', type: 'close' }, { id: 't1', type: 'title', text: 'Hi' }]), undefined, { locale }).replace(/env\([^)]*\)/g, '')
        expect(sheet).not.toMatch(/\b(left|right)\b/)
        expect(sheet).not.toMatch(/\bfloat\b/)
      }
    }
  })

  it('maps the safe-area side of the start to the side the text starts on', () => {
    const blocks = [{ id: 't1', type: 'title', text: 'Hi' }]
    expect(css(doc('fullscreen', blocks), undefined, { locale: 'en' })).toContain('padding-inline-start:max(var(--esp-pad),env(safe-area-inset-left,0px))')
    expect(css(doc('fullscreen', blocks), undefined, { locale: 'ar' })).toContain('padding-inline-start:max(var(--esp-pad),env(safe-area-inset-right,0px))')
  })

  it('keeps ltr for other languages', () => {
    expect(renderMessage(doc('modal', [{ id: 't1', type: 'title', text: 'Hi' }]), undefined, { locale: 'he' }).dir).toBe('ltr')
    expect(renderMessage(doc('modal', [{ id: 't1', type: 'title', text: 'Hi' }]), undefined, {}).dir).toBe('ltr')
  })
})

describe('theme (IAM-03.9, IAM-15.7)', () => {
  const blocks = [{ id: 't1', type: 'title', text: 'Hi' }]
  const tokens = { 'brand.surface': { light: '#fafafa', dark: '#101010' } }

  it('follows the system by default through prefers-color-scheme', () => {
    const r = renderMessage(doc('modal', blocks), { tokens }, {})
    expect(r.theme).toBe('auto')
    expect(r.css).toContain('@media (prefers-color-scheme:dark){:root{')
    expect(r.css).toContain('--esp-surface:#fafafa;')
    expect(r.css).toContain('--esp-surface:#101010;')
  })

  it('forces the set the app asks for', () => {
    const dark = renderMessage(doc('modal', blocks), { tokens }, { theme: 'dark' })
    expect(dark.css).toContain('--esp-surface:#101010;')
    expect(dark.css).not.toContain('--esp-surface:#fafafa;')
    expect(dark.css).not.toContain('prefers-color-scheme')
    const light = renderMessage(doc('modal', blocks), { tokens }, { theme: 'light' })
    expect(light.css).toContain('--esp-surface:#fafafa;')
    expect(light.css).not.toContain('#101010')
  })

  it('lets the theme_mode of the kit win over the app and the system', () => {
    const forcedLight = renderMessage(doc('modal', blocks), { tokens, theme_mode: 'light' }, { theme: 'dark' })
    expect(forcedLight.theme).toBe('light')
    expect(forcedLight.css).toContain('--esp-surface:#fafafa;')
    expect(forcedLight.css).not.toContain('#101010')
    const forcedDark = renderMessage(doc('modal', blocks), { tokens, theme_mode: 'dark' }, { theme: 'light' })
    expect(forcedDark.css).toContain('--esp-surface:#101010;')
    expect(forcedDark.css).not.toContain('prefers-color-scheme')
    expect(renderMessage(doc('modal', blocks), { tokens, theme_mode: 'system' }, { theme: 'dark' }).theme).toBe('dark')
  })

  it('uses the product default kit for a token the kit does not carry', () => {
    expect(css(doc('modal', blocks), undefined, { theme: 'light' })).toContain('--esp-primary:#2f4bb8;')
    expect(css(doc('modal', blocks), { tokens: {} }, { theme: 'dark' })).toContain('--esp-primary:#8ea6ff;')
  })

  it('draws the radius and the font stack of the kit', () => {
    const r = renderMessage(doc('modal', blocks), { radius: 16, font_stack: 'mono' }, {})
    expect(r.css).toContain('--esp-radius:16px;')
    expect(r.css).toContain('ui-monospace')
    expect(css(doc('modal', blocks, { style: { radius: 'none' } }), { radius: 16 })).toContain('--esp-radius:0px;')
    expect(css(doc('modal', blocks), { font_stack: 'unknown' })).toContain('system-ui')
  })
})

describe('buttons follow the device (IAM-16)', () => {
  const d = doc('modal', [
    { id: 'b1', type: 'button', label: 'Turn on', action: { type: 'request_push_permission' } },
    { id: 'b2', type: 'button', label: 'Open store', action: { type: 'open_store' } },
    { id: 'g', type: 'button_group', buttons: [{ id: 'b3', type: 'button', label: 'Later', action: { type: 'dismiss' } }] },
  ])
  it('drops the permission button once granted and the store button on web', () => {
    const r = renderMessage(d, undefined, { device: { platform: 'web', permission: 'granted' } })
    expect(r.buttons).toEqual(['b3'])
    expect(r.body).not.toContain('data-esp-button="b1"')
  })
  it('relabels a denied permission on an app and keeps the store button with an address', () => {
    const r = renderMessage(d, { ios_store_url: 'https://apps.apple.com/app/id1' }, { device: { platform: 'ios', permission: 'denied', locale: 'pt-BR' } })
    expect(r.buttons).toEqual(['b1', 'b2', 'b3'])
    expect(r.body).toContain('>Abrir ajustes</button>')
  })
  it('omits an empty group', () => {
    const only = doc('modal', [{ id: 'g', type: 'button_group', buttons: [{ id: 'b1', type: 'button', label: 'Go', action: { type: 'request_push_permission' } }] }])
    expect(renderMessage(only, undefined, { device: { platform: 'ios', permission: 'granted' } }).body).not.toContain('esp-group')
  })
})

describe('images', () => {
  const d = doc('modal', [{ id: 'img1', type: 'image', asset_id: 'a1', alt: 'A photo', aspect: '4:3', fit: 'contain' }])
  it('draws the image the host embedded, with its alt text', () => {
    const r = renderMessage(d, undefined, { images: { a1: 'data:image/png;base64,AAAA' } })
    expect(r.body).toContain('<img id="esp-b-img1" class="esp-img esp-fit-contain esp-ar-4-3" src="data:image/png;base64,AAAA" alt="A photo">')
  })
  it('gives a decorative image an empty alt', () => {
    const decorative = doc('modal', [{ id: 'img1', type: 'image', asset_id: 'a1', alt: 'ignored', decorative: true }])
    const r = renderMessage(decorative, undefined, { images: { a1: 'data:image/png;base64,AAAA' } })
    expect(r.body).toContain('alt="" role="presentation"')
  })
  it('refuses a message whose image is missing, or draws a box in the preview', () => {
    expect(() => renderMessage(d, undefined, {})).toThrow(RenderInvalid)
    try {
      renderMessage(d, undefined, {})
    } catch (e) {
      expect((e as RenderInvalid).reason).toBe('image_missing')
      expect((e as RenderInvalid).code).toBe('render_invalid')
    }
    expect(renderMessage(d, undefined, { onMissingImage: 'placeholder' }).body).toContain('esp-img-missing')
  })
})

describe('refusals (IAM-14.1)', () => {
  const reason = (fn: () => unknown): string => {
    try {
      fn()
    } catch (e) {
      if (e instanceof RenderInvalid) return e.reason
      throw e
    }
    return ''
  }
  it('fails instead of emitting markup for a value that cannot be escaped', () => {
    expect(reason(() => renderMessage(doc('modal', [{ id: 't', type: 'title', text: 'bad \ud800 surrogate' }]), undefined, {}))).toBe('text_not_escapable')
    expect(reason(() => renderMessage(doc('modal', [{ id: 't', type: 'title', text: 'bell \u0007' }]), undefined, {}))).toBe('text_not_escapable')
    expect(reason(() => renderMessage(doc('modal', [{ id: 't', type: 'title', text: 42 as any }]), undefined, {}))).toBe('text_invalid')
  })
  it('refuses an id, a colour and an enum that would reach an attribute or a class', () => {
    expect(reason(() => renderMessage(doc('modal', [{ id: 'a" onclick="x', type: 'title', text: 'x' }]), undefined, {}))).toBe('invalid_block_id')
    expect(reason(() => renderMessage(doc('modal', [{ id: 'a', type: 'title', text: 'x', color: '#ff0000' }]), undefined, {}))).toBe('color_not_token')
    expect(reason(() => renderMessage(doc('modal', [{ id: 'a', type: 'title', text: 'x', size: 'lg esp-x' }]), undefined, {}))).toBe('field_invalid')
    expect(reason(() => renderMessage(doc('modal', [{ id: 'a', type: 'script' as any }]), undefined, {}))).toBe('block_type_not_allowed')
    expect(reason(() => renderMessage(doc('toast' as any, []), undefined, {}))).toBe('format_not_allowed')
  })
  it('refuses a kit colour that is not #rrggbb', () => {
    expect(reason(() => renderMessage(doc('modal', [{ id: 't', type: 'title', text: 'x' }]), { tokens: { 'brand.primary': { light: 'red', dark: '#000000' } } }, {}))).toBe('kit_invalid')
  })
  it('names the campaign safely when it holds markup', () => {
    const r = renderMessage(doc('modal', [{ id: 'p', type: 'text', text: 'x' }]), undefined, { campaignName: '"><script>' })
    expect(r.body).toContain('aria-label="&quot;&gt;&lt;script&gt;"')
  })
})
