// feature: inapp.render
//
// The audit of a document (IAM-05.9, IAM-05.10, IAM-05.11, IAM-15). The contrast samples and the publish samples are the ones the backend reads
// (backend/internal/pkg/inappschema/testdata/contrast.json and cases.json), so the editor and the server give the same verdict on the same document.
import * as fs from 'fs'
import * as path from 'path'
import { auditDocument, blockContrastProblems, contrastRatio, publishProblems, suggestPassingColor } from '../src/inapp-render'
import type { BundleKit, InAppDocument } from '../src/inapp/types'

const TESTDATA = path.join(__dirname, '..', '..', 'backend', 'internal', 'pkg', 'inappschema', 'testdata')
const CONTRAST = JSON.parse(fs.readFileSync(path.join(TESTDATA, 'contrast.json'), 'utf8'))
const CASES = JSON.parse(fs.readFileSync(path.join(TESTDATA, 'cases.json'), 'utf8'))

function doc(blocks: any[], extra: Record<string, unknown> = {}): InAppDocument {
  return { schema: 1, format: 'modal', blocks, ...extra } as InAppDocument
}
const close = { id: 'close1', type: 'close' }

describe('the contrast ratio is the one of the backend', () => {
  it('has the 20 samples', () => {
    expect(CONTRAST.ratios).toHaveLength(20)
  })
  for (const sample of CONTRAST.ratios as any[]) {
    it(sample.foreground + ' on ' + sample.background + ' is ' + sample.ratio, () => {
      expect(contrastRatio(sample.foreground, sample.background)).toBeCloseTo(sample.ratio, 8)
      expect(contrastRatio(sample.background, sample.foreground)).toBeCloseTo(sample.ratio, 8)
      expect(contrastRatio(sample.foreground, sample.background) >= 4.5).toBe(sample.passes)
    })
  }
  it('refuses 4.49 and accepts 4.5 at the boundary', () => {
    expect(contrastRatio('#333333', '#9a9a9a')).toBeLessThan(4.5)
    expect(contrastRatio('#282828', '#8e8e8e')).toBeGreaterThanOrEqual(4.5)
  })
})

describe('block_contrast uses the same formula and the same documents as the server (IAM-05.10)', () => {
  for (const sample of CONTRAST.blocks as any[]) {
    it(sample.name, () => {
      const kit: BundleKit = { tokens: sample.tokens }
      expect(blockContrastProblems(sample.document, kit).map((p) => ({ code: p.code, block_id: p.block_id }))).toEqual(sample.problems.map((id: string) => ({ code: 'block_contrast', block_id: id })))
      expect(auditDocument(sample.document, kit, { hasAppVersionMax: false }).blocking.filter((p) => p.code === 'block_contrast').map((p) => p.block_id)).toEqual(sample.problems)
    })
  }
})

describe('the publish problems are the ones of the server (IAM-05.9)', () => {
  for (const sample of CASES.publish as any[]) {
    it(sample.name, () => {
      expect(publishProblems(sample.document, { hasAppVersionMax: sample.has_app_version_max })).toEqual(sample.problems)
    })
  }
})

describe('what blocks and what only warns (IAM-05.9)', () => {
  it('blocks an image with no alt text and not decorative', () => {
    const r = auditDocument(doc([close, { id: 'img1', type: 'image', asset_id: 'a' }]), undefined)
    expect(r.blocking).toEqual([{ code: 'image_alt_required', block_id: 'img1' }])
    expect(r.warnings).toEqual([])
  })
  it('blocks a message with no way to close, and a blocking one that is not a forced update', () => {
    expect(auditDocument(doc([{ id: 't', type: 'title', text: 'Hi' }], { dismiss: { backdrop: false } }), undefined).blocking).toEqual([{ code: 'no_way_to_close' }])
    expect(auditDocument(doc([{ id: 't', type: 'title', text: 'Hi' }], { dismiss: { mode: 'blocking' } }), undefined).blocking).toEqual([{ code: 'blocking_requires_fullscreen_store_and_version' }])
  })
  it('does not count the backdrop of a fullscreen or a banner as a way to close', () => {
    for (const format of ['fullscreen', 'banner_top', 'banner_bottom']) {
      expect(auditDocument(doc([{ id: 't', type: 'title', text: 'Hi' }], { format, dismiss: { backdrop: true } }), undefined).blocking).toEqual([{ code: 'no_way_to_close' }])
    }
    for (const format of ['modal', 'bottom_sheet']) {
      expect(auditDocument(doc([{ id: 't', type: 'title', text: 'Hi' }], { format, dismiss: { backdrop: true } }), undefined).blocking).toEqual([])
    }
  })
  it('blocks a variable with no fallback, a malformed one, and the one in a language or in data', () => {
    const r = auditDocument(
      doc([close, { id: 't', type: 'title', text: 'Hi {{name}}' }, { id: 'p', type: 'text', text: 'Open {{ here' }, { id: 'u', type: 'text', text: 'plain' }], { locales: { pt: { u: { text: 'Oi {{nome}}' } } }, data: { k: '{{x}}' } }),
      undefined,
    )
    expect(r.blocking.map((p) => p.code)).toEqual(['variable_fallback_required', 'variable_malformed', 'variable_fallback_required', 'variable_fallback_required'])
    expect(r.blocking.map((p) => p.block_id)).toEqual(['t', 'p', 'u', undefined])
  })
  it('blocks the required fields of a draft', () => {
    const r = auditDocument(doc([close, { id: 't', type: 'title', text: '  ' }, { id: 'i', type: 'image', asset_id: '', decorative: true }, { id: 'b', type: 'button', label: '', action: { type: 'open_url', url: '' } }]), undefined)
    expect(r.blocking.map((p) => p.code)).toEqual(['text_required', 'image_asset_required', 'button_label_required', 'action_target_required'])
  })
  it('blocks the contrast of a block with the id of the block', () => {
    const kit: BundleKit = { tokens: { 'brand.text': { light: '#333333', dark: '#f4f4f5' }, 'brand.surface': { light: '#9a9a9a', dark: '#1b1b20' } } }
    const r = auditDocument(doc([close, { id: 't', type: 'title', text: 'Hi' }]), kit)
    expect(r.blocking).toEqual([{ code: 'block_contrast', block_id: 't' }])
    expect(r.warnings).toEqual([])
  })
  it('lets a clean document through with nothing to say', () => {
    expect(auditDocument(doc([close, { id: 't', type: 'title', text: 'Hi' }, { id: 'b', type: 'button', label: 'Go', action: { type: 'dismiss' } }]), undefined)).toEqual({ blocking: [], warnings: [] })
  })
  it('warns of a button label of one character and does not block', () => {
    const r = auditDocument(doc([close, { id: 'b', type: 'button', label: ' X ', action: { type: 'dismiss' } }, { id: 'c', type: 'button', label: 'OK', action: { type: 'dismiss' } }, { id: 'd', type: 'button', label: '😀', action: { type: 'dismiss' } }]), undefined)
    expect(r.blocking).toEqual([])
    expect(r.warnings).toEqual([
      { code: 'button_label_single_character', block_id: 'b' },
      { code: 'button_label_single_character', block_id: 'd' },
    ])
  })
  it('warns of a banner with more than one button, and not of a modal or a banner with one', () => {
    const buttons = [{ id: 'a', type: 'button', label: 'One', action: { type: 'dismiss' } }, { id: 'b', type: 'button', label: 'Two', action: { type: 'dismiss' } }]
    for (const format of ['banner_top', 'banner_bottom']) {
      const r = auditDocument(doc([close, ...buttons], { format }), undefined)
      expect(r.blocking).toEqual([])
      expect(r.warnings).toEqual([{ code: 'banner_multiple_buttons' }])
    }
    expect(auditDocument(doc([close, ...buttons], { format: 'modal' }), undefined).warnings).toEqual([])
    expect(auditDocument(doc([close, buttons[0]], { format: 'banner_top' }), undefined).warnings).toEqual([])
    expect(auditDocument(doc([close, { id: 'g', type: 'button_group', buttons }], { format: 'banner_top' }), undefined).warnings).toEqual([{ code: 'banner_multiple_buttons' }])
  })
})

describe('suggestPassingColor (IAM-05.11)', () => {
  const grey = (light: string, dark: string = light) => ({ light, dark })
  const allGrey = (surface: string, text: { light: string; dark: string }): BundleKit => {
    const tokens: Record<string, { light: string; dark: string }> = {}
    for (const t of ['primary', 'on_primary', 'background', 'surface', 'text_muted', 'border', 'danger', 'on_danger']) tokens['brand.' + t] = grey(surface)
    tokens['brand.text'] = text
    return { tokens }
  }

  it.each([
    ['the nearest color of the kit that passes in both themes', undefined, 'brand.border', 'brand.surface', 'brand.text_muted'],
    ['the foreground itself when it already passes', undefined, 'brand.text', 'brand.surface', 'brand.text'],
    ['the label color over the fill of a button', undefined, 'brand.on_primary', 'brand.primary', 'brand.on_primary'],
    ['the label over a danger fill', undefined, 'brand.on_danger', 'brand.danger', 'brand.on_danger'],
    ['a color that passes in the light set only is not enough', { tokens: { 'brand.text': { light: '#18181b', dark: '#555555' } } }, 'brand.border', 'brand.surface', 'brand.text_muted'],
  ] as any[])('%s', (_name, kit, foreground, surface, expected) => {
    expect(suggestPassingColor({ foreground, surface }, kit)).toBe(expected)
  })

  it('answers no color when the kit has none, and decides at 4.49 and 4.5', () => {
    const at449 = allGrey('#9a9a9a', grey('#333333'))
    const at450 = allGrey('#8e8e8e', grey('#282828'))
    expect(suggestPassingColor({ foreground: 'brand.border', surface: 'brand.surface' }, at449)).toBeNull()
    expect(suggestPassingColor({ foreground: 'brand.border', surface: 'brand.surface' }, at450)).toBe('brand.text')
  })

  it('needs the pass in both themes at the boundary', () => {
    const lightOnly = allGrey('#8e8e8e', { light: '#282828', dark: '#333333' })
    expect(suggestPassingColor({ foreground: 'brand.border', surface: 'brand.surface' }, lightOnly)).toBeNull()
  })

  it('answers no color for a kit with a value that is not #rrggbb', () => {
    expect(suggestPassingColor({ foreground: 'brand.text', surface: 'brand.surface' }, { tokens: { 'brand.text': { light: 'red', dark: '#000000' } } })).toBeNull()
  })
})
