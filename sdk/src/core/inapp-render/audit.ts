import type { BundleKit, DocBlock, InAppDocument } from '../inapp/types'
import { COLOR_TOKENS, contrastRatio, isColorToken, readKitTokens } from './tokens'
import type { ColorToken } from './tokens'
import { variableProblems } from './safety'

/**
 * The audit of a document (IAM-05.9 to IAM-05.11, IAM-15): what stops a publication and what is only worth a warning. One pure function, used by the
 * editor of the dashboard and by the tests. The blocking list is the publish check of the backend (`inappschema.PublishProblems`) plus the contrast of
 * each block (`block_contrast`), with the same rules; the shared samples (`inappschema/testdata/cases.json`, section `publish`, and `contrast.json`)
 * keep both sides together.
 *
 * Not audited here, on purpose: the size of the targets (the renderer gives every button and the close control 44 by 44 CSS pixels, so a document cannot
 * make one smaller) and text over an image (the nine blocks stack, none is drawn over an image; IAM-05.9 names the warning for a document that would).
 */

export interface AuditItem {
  code: string
  block_id?: string
}

export interface AuditResult {
  /** The publish is blocked while one is here. */
  blocking: AuditItem[]
  /** Worth a look; never blocks. */
  warnings: AuditItem[]
}

export interface AuditContext {
  /** True when the targeting of the campaign has an `app_version.max` rule (a forced update needs one, IAM-27.1). */
  hasAppVersionMax?: boolean
}

export const BLOCK_CONTRAST = 'block_contrast'
export const MIN_CONTRAST = 4.5

function walk(blocks: DocBlock[] | undefined, visit: (b: DocBlock) => void): void {
  for (const b of blocks || []) {
    visit(b)
    for (const column of b.columns || []) walk(column, visit)
    walk(b.buttons, visit)
  }
}

const str = (value: unknown): string => (typeof value === 'string' ? value : '')

function addVariableProblems(out: AuditItem[], blockId: string, texts: string[]): void {
  for (const text of texts) {
    for (const code of variableProblems(text)) {
      if (!out.some((p) => p.code === code && (p.block_id || '') === blockId)) out.push(blockId === '' ? { code } : { code, block_id: blockId })
    }
  }
}

function dataStrings(value: unknown, visit: (s: string) => void): void {
  if (typeof value === 'string') visit(value)
  else if (Array.isArray(value)) for (const item of value) dataStrings(item, visit)
  else if (value && typeof value === 'object') for (const key of Object.keys(value).sort()) dataStrings((value as Record<string, unknown>)[key], visit)
}

/** The publish problems of the backend (`inappschema.PublishProblems`), in the same order. */
export function publishProblems(doc: InAppDocument, ctx: AuditContext = {}): AuditItem[] {
  const out: AuditItem[] = []
  const dismissIn = (doc.dismiss || {}) as { mode?: string; backdrop?: boolean; auto_dismiss_seconds?: number }
  const blocking = dismissIn.mode === 'blocking'
  const backdrop = dismissIn.backdrop !== false
  const autoDismiss = typeof dismissIn.auto_dismiss_seconds === 'number' ? dismissIn.auto_dismiss_seconds : 0
  let hasClose = false
  let dismissesByButton = false
  let buttonCount = 0
  let onlyButtonIsStore = false

  walk(doc.blocks, (b) => {
    const action = (b.action || undefined) as { type?: string; url?: unknown; name?: unknown; key?: unknown; keep_open?: boolean; value?: unknown } | undefined
    const texts = [str(b.text), str(b.label), str(b.label_denied), str((b as Record<string, unknown>).alt)]
    if (action) {
      texts.push(str(action.url))
      if (typeof action.value === 'string') texts.push(action.value)
    }
    addVariableProblems(out, b.id, texts)
    switch (b.type) {
      case 'title':
      case 'text':
        if (str(b.text).trim() === '') out.push({ code: 'text_required', block_id: b.id })
        break
      case 'image':
        if (str((b as Record<string, unknown>).asset_id) === '') out.push({ code: 'image_asset_required', block_id: b.id })
        if ((b as Record<string, unknown>).decorative !== true && str((b as Record<string, unknown>).alt).trim() === '') out.push({ code: 'image_alt_required', block_id: b.id })
        break
      case 'close':
        hasClose = true
        break
      case 'button':
        if (str(b.label).trim() === '') out.push({ code: 'button_label_required', block_id: b.id })
        if (!action || !action.type) {
          out.push({ code: 'button_action_required', block_id: b.id })
        } else if (
          (action.type === 'open_url' && str(action.url).trim() === '') ||
          (action.type === 'custom' && str(action.name).trim() === '') ||
          (action.type === 'set_attribute' && str(action.key).trim() === '')
        ) {
          out.push({ code: 'action_target_required', block_id: b.id })
        }
        buttonCount++
        onlyButtonIsStore = !!action && action.type === 'open_store'
        if (action && action.type && (action.type === 'dismiss' || !action.keep_open)) dismissesByButton = true
        break
    }
  })

  const locales = (doc.locales || {}) as Record<string, Record<string, Record<string, unknown>>>
  for (const tag of Object.keys(locales).sort()) {
    for (const id of Object.keys(locales[tag]).sort()) {
      const fields = locales[tag][id]
      addVariableProblems(out, id, [str(fields.text), str(fields.label), str(fields.alt)])
    }
  }
  const texts: string[] = []
  dataStrings(doc.data, (s) => texts.push(s))
  addVariableProblems(out, '', texts)

  if (blocking) {
    // The one message that may have no way to close is a forced update: fullscreen, nothing that closes it, one open_store button, a version rule.
    const ok = doc.format === 'fullscreen' && !hasClose && autoDismiss === 0 && buttonCount === 1 && onlyButtonIsStore && ctx.hasAppVersionMax === true
    if (!ok) out.push({ code: 'blocking_requires_fullscreen_store_and_version' })
    return out
  }
  // The backdrop counts as a way to close only in a modal or a bottom sheet (IAM-15.8), the same deviation the backend documents.
  const backdropCloses = backdrop && (doc.format === 'modal' || doc.format === 'bottom_sheet')
  if (!hasClose && !dismissesByButton && autoDismiss === 0 && !backdropCloses) out.push({ code: 'no_way_to_close' })
  return out
}

interface Pair {
  foreground: ColorToken
  surface: ColorToken
}

/** The two tokens a block draws: its text over its surface, or a button label over its fill. `null` for a block with no text (IAM-05.10). */
export function blockPair(block: DocBlock, background: ColorToken): Pair | null {
  switch (block.type) {
    case 'title':
    case 'text':
      return { foreground: isColorToken(block.color) ? block.color : 'brand.text', surface: background }
    case 'button': {
      const style = typeof block.style === 'string' ? block.style : ''
      if (style === '' || style === 'primary') return { foreground: 'brand.on_primary', surface: 'brand.primary' }
      if (style === 'danger') return { foreground: 'brand.on_danger', surface: 'brand.danger' }
      if (style === 'secondary' || style === 'text') return { foreground: 'brand.text', surface: background }
      return null
    }
    default:
      return null
  }
}

/** The blocks whose text is below 4.5:1 in the light or the dark set of the kit. */
export function blockContrastProblems(doc: InAppDocument, kit: BundleKit | undefined): AuditItem[] {
  const tokens = readKitTokens(kit)
  if (!tokens) return []
  const background = isColorToken((doc.style as Record<string, unknown> | undefined)?.background) ? ((doc.style as Record<string, unknown>).background as ColorToken) : 'brand.surface'
  const out: AuditItem[] = []
  walk(doc.blocks, (b) => {
    const pair = blockPair(b, background)
    if (!pair) return
    const fg = tokens[pair.foreground]
    const bg = tokens[pair.surface]
    if (contrastRatio(fg.light, bg.light) < MIN_CONTRAST || contrastRatio(fg.dark, bg.dark) < MIN_CONTRAST) out.push({ code: BLOCK_CONTRAST, block_id: b.id })
  })
  return out
}

function warnings(doc: InAppDocument): AuditItem[] {
  const out: AuditItem[] = []
  let buttons = 0
  walk(doc.blocks, (b) => {
    if (b.type !== 'button') return
    buttons++
    if (Array.from(str(b.label).trim()).length === 1) out.push({ code: 'button_label_single_character', block_id: b.id })
  })
  if ((doc.format === 'banner_top' || doc.format === 'banner_bottom') && buttons > 1) out.push({ code: 'banner_multiple_buttons' })
  return out
}

export function auditDocument(doc: InAppDocument, kit: BundleKit | undefined, ctx: AuditContext = {}): AuditResult {
  return { blocking: [...publishProblems(doc, ctx), ...blockContrastProblems(doc, kit)], warnings: warnings(doc) }
}

const channels = (hex: string): number[] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]
const distance = (a: string, b: string): number => {
  const x = channels(a)
  const y = channels(b)
  return Math.sqrt((x[0] - y[0]) ** 2 + (x[1] - y[1]) ** 2 + (x[2] - y[2]) ** 2)
}

/**
 * The colour of the kit closest to the one a block draws now that reads at 4.5:1 or more over its surface in both sets (IAM-05.11), or `null` when the
 * kit has none. The foreground that already passes is its own answer. Ties go to the token that comes first in the list of the nine.
 */
export function suggestPassingColor(pair: Pair, kit: BundleKit | undefined): ColorToken | null {
  const tokens = readKitTokens(kit)
  if (!tokens) return null
  const surface = tokens[pair.surface]
  const current = tokens[pair.foreground]
  let best: ColorToken | null = null
  let bestDistance = Infinity
  for (const token of COLOR_TOKENS) {
    const candidate = tokens[token]
    if (contrastRatio(candidate.light, surface.light) < MIN_CONTRAST || contrastRatio(candidate.dark, surface.dark) < MIN_CONTRAST) continue
    const d = distance(candidate.light, current.light) + distance(candidate.dark, current.dark)
    if (d < bestDistance) {
      best = token
      bestDistance = d
    }
  }
  return best
}
