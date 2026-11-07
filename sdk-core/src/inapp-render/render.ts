import { buttonLabelOverride } from '../inapp/actions'
import { buttonVisible } from '../inapp/usability'
import type { BundleKit, DeviceFacts, DocBlock, InAppDocument } from '../inapp/types'
import { COLOR_TOKENS, DEFAULT_RADIUS, isColorToken, readKitTokens } from './tokens'
import type { ColorToken, TokenSet } from './tokens'
import { RenderInvalid, assertImageDataUri, assertNoVariable, escapeText, substituteVariables } from './safety'

/**
 * The one pure function that turns a document into markup (IAM-14.1, IAM-15, IAM-26): `renderMessage(document, kit, env)`. The web host, the React
 * Native host and the preview of the dashboard all call it, so a message looks the same in the three (IAM-05.5). It reads no global, draws no random
 * value and reads no clock: the same arguments give the same bytes.
 *
 * What it produces is the card of the message, not the page that holds it: a fragment (`css` plus `body`). The page (the Content-Security-Policy,
 * the script that talks to the host) is built by `buildFrameDocument`. The backdrop, the position on the screen and the animation of the frame are
 * the host's.
 *
 * Every piece of text goes through `escapeText`; the only classes, ids and attributes written are made of constants, of a block id that matched
 * the id pattern and of a colour token that is one of the nine.
 */

/** The host never lets a message grow past this share of the window height; the card scrolls inside itself beyond it (IAM-15.5). */
export const INAPP_MAX_HEIGHT_RATIO = 0.9
/** Below this width of the container the two columns stack (IAM-15.6). */
export const INAPP_COLUMNS_STACK_PX = 420
/** The width of a card when the document does not say (the modal of the mockups, S-IAM-23). */
export const INAPP_DEFAULT_MAX_WIDTH = 480

export type ThemeChoice = 'light' | 'dark' | 'auto'

export interface RenderEnv {
  /** BCP-47 tag of the device, e.g. `pt-BR`. */
  locale?: string
  /**
   * The theme the app or the system asks for. `auto` (the default) lets the frame follow the system through `prefers-color-scheme`. The `theme_mode`
   * of the kit wins over it when it is `light` or `dark` (IAM-03.9).
   */
  theme?: ThemeChoice
  /** Reduce motion: no entrance animation is written at all (IAM-15.4). */
  reducedMotion?: boolean
  /** The name of the campaign: the accessible name of a message with no title (IAM-15.1). */
  campaignName?: string
  /** What the buttons depend on: a permission already granted hides its button, a denied one changes its label (IAM-16). */
  device?: DeviceFacts
  /** Image bytes by asset id, as `data:` addresses. */
  images?: Record<string, string>
  /** `fail` (default) refuses a message whose image is not in `images`; `placeholder` draws an empty box (the preview of an unsent image). */
  onMissingImage?: 'fail' | 'placeholder'
  /** Values of the `{{name|"fallback"}}` variables (IAM-05.3): a string, a number or a boolean; anything else counts as no value. */
  variables?: Record<string, unknown>
  /** Values of the `{{event.name|"fallback"}}` variables. */
  event?: Record<string, unknown>
}

export interface RenderedMessage {
  format: InAppDocument['format']
  /** The language of the texts that were drawn, and its direction. */
  lang: string
  dir: 'ltr' | 'rtl'
  css: string
  body: string
  /** The width of the card in CSS pixels (the host sizes the frame with it). */
  maxWidth: number
  /** 0 to 1: how dark the backdrop behind a modal or a sheet is. */
  backdropOpacity: number
  /** The id of the first title, or `null` when the card is named by the campaign. */
  labelledBy: string | null
  /** The theme that was resolved for the frame: a forced one or `auto`. */
  theme: ThemeChoice
  /** What the message allows, for the host to wire. */
  dismiss: { mode: 'dismissible' | 'blocking'; backdrop: boolean; escape: boolean; swipe: boolean }
  /** The ids of the buttons that were drawn, in reading order. */
  buttons: string[]
  /** The accessible name of the card when it has no title (already escaped), else empty. */
  label: string
  /** The text of the first title, or the name of the campaign (already escaped): the `<title>` of the page that holds the card. */
  title: string
}

const BLOCK_ID = /^[a-z0-9_-]{1,32}$/
const RTL_LANGUAGES = ['ar', 'ur']

const FONT_STACKS: Record<string, string> = {
  system: 'system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif',
  neo: '"Helvetica Neue",Helvetica,Arial,"Liberation Sans",sans-serif',
  humanista: 'Seravek,"Gill Sans Nova",Ubuntu,Calibri,"DejaVu Sans",sans-serif',
  arredondada: 'ui-rounded,"Hiragino Maru Gothic ProN",Quicksand,Comfortaa,"Arial Rounded MT Bold",Calibri,sans-serif',
  serifada: 'Charter,"Bitstream Charter","Sitka Text",Cambria,serif',
  mono: 'ui-monospace,"Cascadia Code","Source Code Pro",Menlo,Consolas,"DejaVu Sans Mono",monospace',
}

const CLOSE_LABELS: Record<string, string> = { en: 'Close', pt: 'Fechar', es: 'Cerrar' }

const PADDING: Record<string, string> = { compact: '1rem', comfortable: '1.25rem', spacious: '1.75rem' }

function tokenClass(token: ColorToken): string {
  return token.slice('brand.'.length).replace(/_/g, '-')
}

// ---- Language (IAM-26.2, IAM-15.10) ----

function normalizeTag(tag: string): string {
  return tag.replace(/_/g, '-').toLowerCase()
}

function languageOf(tag: string): string {
  return normalizeTag(tag).split('-')[0]
}

/** The tag of `locales` that fits the device: the exact tag first, then the first with the same language (in sorted order), else `null`. */
export function pickLocale(locales: InAppDocument['locales'] | undefined, deviceLocale: string | undefined): string | null {
  if (!locales || !deviceLocale) return null
  const tags = Object.keys(locales as Record<string, unknown>).sort()
  const wanted = normalizeTag(deviceLocale)
  for (const tag of tags) if (normalizeTag(tag) === wanted) return tag
  const language = languageOf(deviceLocale)
  for (const tag of tags) if (languageOf(tag) === language) return tag
  return null
}

type LocaleTexts = Record<string, Record<string, unknown>>

interface Ctx {
  doc: InAppDocument
  env: RenderEnv
  texts: LocaleTexts
  images: Record<string, string>
  tokens: TokenSet
  buttons: string[]
  firstTitle: string | null
  hasClose: boolean
  kit: BundleKit | undefined
  titleText: string
}

function field(ctx: Ctx, block: DocBlock, name: 'text' | 'label' | 'alt'): string {
  const replaced = ctx.texts[block.id] && ctx.texts[block.id][name]
  const value = replaced !== undefined && replaced !== null ? replaced : (block as Record<string, unknown>)[name]
  if (value === undefined || value === null) return ''
  if (typeof value !== 'string') throw new RenderInvalid('text_invalid', block.id)
  // The variables are filled first and the result is escaped as a whole, so a value from the device can never become markup.
  return escapeText(substituteVariables(value, { values: ctx.env.variables, event: ctx.env.event }, block.id), block.id)
}

function blockId(block: DocBlock): string {
  assertNoVariable(block.id, String(block.id))
  if (typeof block.id !== 'string' || !BLOCK_ID.test(block.id)) throw new RenderInvalid('invalid_block_id', String(block.id))
  return block.id
}

function enumValue(block: DocBlock, key: string, allowed: string[], fallback: string): string {
  const value = (block as Record<string, unknown>)[key]
  if (value === undefined || value === null) return fallback
  assertNoVariable(value, blockId(block) + '.' + key)
  if (typeof value !== 'string' || allowed.indexOf(value) < 0) throw new RenderInvalid('field_invalid', blockId(block) + '.' + key)
  return value
}

function colorClass(block: DocBlock, fallback: ColorToken): string {
  const value = (block as Record<string, unknown>).color
  if (value === undefined || value === null) return tokenClass(fallback)
  assertNoVariable(value, blockId(block) + '.color')
  if (!isColorToken(value)) throw new RenderInvalid('color_not_token', blockId(block) + '.color')
  return tokenClass(value)
}

// ---- Blocks ----

function renderBlocks(blocks: DocBlock[], ctx: Ctx): string {
  return blocks.map((block) => renderBlock(block, ctx)).join('')
}

function renderBlock(block: DocBlock, ctx: Ctx): string {
  const id = blockId(block)
  switch (block.type) {
    case 'title':
    case 'text': {
      const isTitle = block.type === 'title'
      const size = enumValue(block, 'size', isTitle ? ['md', 'lg', 'xl'] : ['sm', 'md', 'lg'], isTitle ? 'lg' : 'md')
      const align = enumValue(block, 'align', ['start', 'center', 'end'], 'start')
      const klass = (isTitle ? 'esp-title' : 'esp-text') + ' esp-s-' + size + ' esp-a-' + align + ' esp-c-' + colorClass(block, 'brand.text')
      const text = field(ctx, block, 'text')
      if (isTitle) {
        const first = ctx.firstTitle === null
        if (first) {
          ctx.firstTitle = 'esp-b-' + id
          ctx.titleText = text
        }
        // The first title is the name of a dialog and where the focus goes when it opens: focusable by script only (tabindex -1).
        return '<h2 id="esp-b-' + id + '" class="' + klass + '"' + (first ? ' tabindex="-1" data-esp-initial' : '') + '>' + text + '</h2>'
      }
      return '<p id="esp-b-' + id + '" class="' + klass + '">' + text + '</p>'
    }
    case 'image': {
      const aspect = enumValue(block, 'aspect', ['16:9', '4:3', '3:2', '1:1', 'auto'], '16:9')
      const fit = enumValue(block, 'fit', ['cover', 'contain'], 'cover')
      const klass = 'esp-img esp-fit-' + fit + ' esp-ar-' + aspect.replace(':', '-')
      assertNoVariable(block.asset_id, id + '.asset_id')
      const assetId = typeof block.asset_id === 'string' ? block.asset_id : ''
      const source = ctx.images[assetId]
      if (source === undefined) {
        if (ctx.env.onMissingImage === 'placeholder') return '<div id="esp-b-' + id + '" class="' + klass + ' esp-img-missing" role="img" aria-label="' + field(ctx, block, 'alt') + '"></div>'
        throw new RenderInvalid('image_missing', id)
      }
      const alt = block.decorative === true ? '' : field(ctx, block, 'alt')
      return '<img id="esp-b-' + id + '" class="' + klass + '" src="' + assertImageDataUri(source, id) + '" alt="' + alt + '"' + (block.decorative === true ? ' role="presentation"' : '') + '>'
    }
    case 'button': {
      const device = ctx.env.device
      if (device && !buttonVisible(block, device, ctx.kit)) return ''
      return renderButton(block, ctx)
    }
    case 'button_group': {
      const direction = enumValue(block, 'direction', ['row', 'column'], 'row')
      const inner = (block.buttons || []).map((b) => renderBlock(b, ctx)).join('')
      if (inner === '') return ''
      return '<div id="esp-b-' + id + '" class="esp-group esp-dir-' + direction + '" role="group">' + inner + '</div>'
    }
    case 'columns': {
      const ratio = enumValue(block, 'ratio', ['1:1', '1:2', '2:1'], '1:1')
      const columns = (block.columns || []).map((column) => '<div class="esp-col">' + renderBlocks(column, ctx) + '</div>').join('')
      return '<div id="esp-b-' + id + '" class="esp-cols esp-ratio-' + ratio.replace(':', '-') + '">' + columns + '</div>'
    }
    case 'divider':
      return '<hr id="esp-b-' + id + '" class="esp-divider esp-c-' + colorClass(block, 'brand.border') + '">'
    case 'spacer':
      return '<div id="esp-b-' + id + '" class="esp-spacer esp-sp-' + enumValue(block, 'size', ['sm', 'md', 'lg'], 'md') + '" aria-hidden="true"></div>'
    case 'close': {
      ctx.hasClose = true
      const position = enumValue(block, 'position', ['top_start', 'top_end'], 'top_end')
      const given = field(ctx, block, 'label')
      const label = given !== '' ? given : closeLabel(ctx)
      return (
        '<button id="esp-b-' + id + '" type="button" class="esp-close esp-pos-' + position.replace('_', '-') + '" data-esp-close aria-label="' + label + '">' +
        '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
        '</button>'
      )
    }
    default:
      throw new RenderInvalid('block_type_not_allowed', id)
  }
}

function closeLabel(ctx: Ctx): string {
  const language = languageOf(ctx.env.locale || (ctx.doc.default_locale as string) || 'en')
  return CLOSE_LABELS[language] || CLOSE_LABELS.en
}

function renderButton(block: DocBlock, ctx: Ctx): string {
  const id = blockId(block)
  const style = enumValue(block, 'style', ['primary', 'secondary', 'text', 'danger'], 'primary')
  const override = ctx.env.device ? buttonLabelOverride(block, ctx.env.device) : undefined
  const label = override !== undefined ? escapeText(override, id) : field(ctx, block, 'label')
  ctx.buttons.push(id)
  return (
    '<button id="esp-b-' + id + '" type="button" class="esp-btn esp-btn-' + style + (block.full_width === true ? ' esp-full' : '') + '" data-esp-button="' + id + '">' +
    label +
    '</button>'
  )
}

// ---- CSS ----

function declarations(tokens: TokenSet, side: 'light' | 'dark'): string {
  return COLOR_TOKENS.map((token) => '--esp-' + tokenClass(token) + ':' + tokens[token][side] + ';').join('')
}

// No `color-scheme` is declared: a frame whose color-scheme differs from the page that holds it gets an opaque canvas, and the rounded corners of the card would show it.
function themeCss(tokens: TokenSet, theme: ThemeChoice): string {
  if (theme === 'light') return ':root{' + declarations(tokens, 'light') + '}'
  if (theme === 'dark') return ':root{' + declarations(tokens, 'dark') + '}'
  return (
    ':root{' + declarations(tokens, 'light') + '}\n' +
    '@media (prefers-color-scheme:dark){:root{' + declarations(tokens, 'dark') + '}}'
  )
}

const STACK_BELOW = INAPP_COLUMNS_STACK_PX - 0.02

function formatCss(format: InAppDocument['format'], rtl: boolean): string {
  // The safe-area insets are physical by definition (the notch is on a side of the screen, not on the start side), so the side that is the start of
  // the text decides which one pads the start (IAM-15.6).
  const start = rtl ? 'right' : 'left'
  const end = rtl ? 'left' : 'right'
  const sides = (top: boolean, bottom: boolean): string =>
    '.esp-content{' +
    'padding-inline-start:max(var(--esp-pad),env(safe-area-inset-' + start + ',0px));' +
    'padding-inline-end:max(var(--esp-pad),env(safe-area-inset-' + end + ',0px));' +
    (top ? 'padding-block-start:calc(var(--esp-pad) + env(safe-area-inset-top,0px));' : '') +
    (bottom ? 'padding-block-end:calc(var(--esp-pad) + env(safe-area-inset-bottom,0px));' : '') +
    '}'
  switch (format) {
    case 'modal':
      return '.esp-root{border-radius:var(--esp-radius)}'
    case 'fullscreen':
      return '.esp-fullscreen .esp-content{min-height:100%;display:flex;flex-direction:column;justify-content:center}\n.esp-fullscreen .esp-blocks{width:100%;max-width:var(--esp-max-w);margin-inline:auto}\n' + sides(true, true)
    case 'banner_top':
      return sides(true, false)
    case 'banner_bottom':
      return sides(false, true)
    case 'bottom_sheet':
      return '.esp-bottom_sheet{border-start-start-radius:var(--esp-radius);border-start-end-radius:var(--esp-radius)}\n' + sides(false, true)
  }
}

function buildCss(doc: InAppDocument, tokens: TokenSet, theme: ThemeChoice, rtl: boolean, radius: number, font: string, maxWidth: number, reducedMotion: boolean, hasClose: boolean): string {
  const style = (doc.style || {}) as { background?: string; padding?: string; radius?: string }
  const background = isColorToken(style.background) ? tokenClass(style.background) : 'surface'
  const banner = doc.format === 'banner_top' || doc.format === 'banner_bottom'
  const padding = PADDING[style.padding || ''] || (banner ? PADDING.compact : PADDING.comfortable)
  const cardRadius = style.radius === 'none' ? 0 : radius
  const rules: string[] = []
  rules.push(themeCss(tokens, theme))
  rules.push(
    ':root{--esp-radius:' + cardRadius + 'px;--esp-pad:' + padding + ';--esp-max-w:' + maxWidth + 'px;--esp-font:' + font + ';--esp-bg:var(--esp-' + background + ')}',
  )
  rules.push(
    [
      '*,*::before,*::after{box-sizing:border-box}',
      'html,body{margin:0;padding:0;height:100%;background:transparent}',
      'body{font-family:var(--esp-font);font-size:1rem;line-height:1.45;color:var(--esp-text);font-variant-numeric:lining-nums;-webkit-text-size-adjust:100%;text-size-adjust:100%;overflow:hidden}',
      '.esp-root{container-type:inline-size;container-name:esp;position:relative;height:100%;max-height:100%;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;background:var(--esp-bg);color:var(--esp-text)}',
      '.esp-root:focus{outline:none}',
      '.esp-content{position:relative;display:flow-root;padding:var(--esp-pad)}',
      '.esp-blocks{display:flex;flex-direction:column;gap:.75rem}',
      '.esp-title{margin:0;font-weight:700;line-height:1.25;overflow-wrap:anywhere}',
      '.esp-text{margin:0;white-space:pre-line;overflow-wrap:anywhere}',
      '.esp-title:focus{outline:none}',
      '.esp-s-sm{font-size:.875rem}.esp-s-md{font-size:1rem}.esp-s-lg{font-size:1.375rem}.esp-s-xl{font-size:1.75rem}',
      '.esp-title.esp-s-md{font-size:1.125rem}.esp-text.esp-s-lg{font-size:1.125rem}',
      '.esp-a-start{text-align:start}.esp-a-center{text-align:center}.esp-a-end{text-align:end}',
      COLOR_TOKENS.map((token) => '.esp-c-' + tokenClass(token) + '{color:var(--esp-' + tokenClass(token) + ')}').join(''),
      '.esp-img{display:block;width:100%;height:auto;max-width:100%;border-radius:calc(var(--esp-radius) * .66)}',
      '.esp-img-missing{background:var(--esp-border)}',
      '.esp-fit-cover{object-fit:cover}.esp-fit-contain{object-fit:contain}',
      '.esp-ar-16-9{aspect-ratio:16/9}.esp-ar-4-3{aspect-ratio:4/3}.esp-ar-3-2{aspect-ratio:3/2}.esp-ar-1-1{aspect-ratio:1/1}.esp-ar-auto{aspect-ratio:auto}',
      '.esp-divider{margin:0;border:0;border-block-start:1px solid currentColor;height:0}',
      '.esp-sp-sm{height:.25rem}.esp-sp-md{height:.75rem}.esp-sp-lg{height:1.5rem}',
      '.esp-btn{appearance:none;-webkit-appearance:none;display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;padding:.625rem 1.25rem;border:1px solid transparent;border-radius:var(--esp-radius);font:inherit;font-weight:600;line-height:1.2;text-align:center;cursor:pointer;overflow-wrap:anywhere}',
      '.esp-btn-primary{background:var(--esp-primary);color:var(--esp-on-primary)}',
      '.esp-btn-secondary{background:transparent;color:var(--esp-text);border-color:var(--esp-border)}',
      '.esp-btn-text{background:transparent;color:var(--esp-text);text-decoration:underline}',
      '.esp-btn-danger{background:var(--esp-danger);color:var(--esp-on-danger)}',
      '.esp-full{width:100%}',
      '.esp-group{display:flex;flex-wrap:wrap;gap:.5rem}.esp-dir-column{flex-direction:column}.esp-dir-column .esp-btn{width:100%}',
      '.esp-btn:focus-visible,.esp-close:focus-visible{outline:2px solid var(--esp-primary);outline-offset:2px}',
      '.esp-cols{display:grid;grid-template-columns:1fr 1fr;gap:.75rem;align-items:start}',
      '.esp-ratio-1-2{grid-template-columns:1fr 2fr}.esp-ratio-2-1{grid-template-columns:2fr 1fr}',
      '.esp-col{display:flex;flex-direction:column;gap:.75rem;min-width:0}',
      '@container esp (max-width:' + STACK_BELOW + 'px){.esp-cols{grid-template-columns:1fr}}',
      '@supports not (container-type:inline-size){@media (max-width:' + STACK_BELOW + 'px){.esp-cols{grid-template-columns:1fr}}}',
      '.esp-close{position:absolute;inset-block-start:.25rem;display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--esp-text);cursor:pointer}',
      '.esp-pos-top-end{inset-inline-end:.25rem}.esp-pos-top-start{inset-inline-start:.25rem}',
      '.esp-handle{width:2.5rem;height:.25rem;margin-inline:auto;margin-block-end:.75rem;border-radius:999px;background:var(--esp-border)}',
      hasClose ? '.esp-has-close .esp-blocks{padding-block-start:1.75rem}' : '',
      formatCss(doc.format, rtl),
      reducedMotion
        ? ''
        : '@keyframes esp-in{from{opacity:0;transform:translateY(' + (doc.format === 'banner_top' ? '-12px' : '12px') + ')}to{opacity:1;transform:none}}\n.esp-root{animation:esp-in .2s ease-out both}\n@media (prefers-reduced-motion:reduce){.esp-root{animation:none}}',
    ]
      .filter((rule) => rule !== '')
      .join('\n'),
  )
  return rules.join('\n')
}

// ---- Entry point ----

function dismissOf(doc: InAppDocument): RenderedMessage['dismiss'] {
  const dismiss = (doc.dismiss || {}) as { mode?: string; backdrop?: boolean; escape?: boolean; swipe?: boolean }
  const blocking = dismiss.mode === 'blocking'
  return {
    mode: blocking ? 'blocking' : 'dismissible',
    backdrop: !blocking && dismiss.backdrop !== false,
    escape: !blocking && dismiss.escape !== false,
    swipe: !blocking && dismiss.swipe !== false,
  }
}

export function renderMessage(doc: InAppDocument, kit: BundleKit | undefined, env: RenderEnv = {}): RenderedMessage {
  const formats = ['modal', 'fullscreen', 'banner_top', 'banner_bottom', 'bottom_sheet']
  if (!doc || formats.indexOf(doc.format) < 0) throw new RenderInvalid('format_not_allowed', 'format')
  if (!Array.isArray(doc.blocks)) throw new RenderInvalid('field_invalid', 'blocks')
  const tokens = readKitTokens(kit)
  if (!tokens) throw new RenderInvalid('kit_invalid', 'kit.tokens')

  const matched = pickLocale(doc.locales, env.locale)
  const texts = (matched ? (doc.locales as Record<string, LocaleTexts>)[matched] : {}) || {}
  const lang = matched || (typeof doc.default_locale === 'string' && doc.default_locale !== '' ? doc.default_locale : env.locale || 'en')
  const dir: 'ltr' | 'rtl' = RTL_LANGUAGES.indexOf(languageOf(lang)) >= 0 ? 'rtl' : 'ltr'

  const mode = kit && kit.theme_mode
  const theme: ThemeChoice = mode === 'light' || mode === 'dark' ? mode : env.theme === 'light' || env.theme === 'dark' ? env.theme : 'auto'
  const radius = kit && typeof kit.radius === 'number' && kit.radius >= 0 && kit.radius <= 24 ? kit.radius : DEFAULT_RADIUS
  const font = FONT_STACKS[(kit && kit.font_stack) || 'system'] || FONT_STACKS.system

  const ctx: Ctx = { doc, env, texts, images: env.images || {}, tokens, buttons: [], firstTitle: null, hasClose: false, kit, titleText: '' }
  const blocks = renderBlocks(doc.blocks, ctx)

  const styleIn = (doc.style || {}) as { max_width?: unknown; backdrop_opacity?: unknown; background?: unknown }
  if (styleIn.max_width !== undefined && (typeof styleIn.max_width !== 'number' || !isFinite(styleIn.max_width) || styleIn.max_width < 200 || styleIn.max_width > 720 || Math.floor(styleIn.max_width) !== styleIn.max_width)) {
    throw new RenderInvalid('field_invalid', 'style.max_width')
  }
  if (styleIn.backdrop_opacity !== undefined && (typeof styleIn.backdrop_opacity !== 'number' || !(styleIn.backdrop_opacity >= 0 && styleIn.backdrop_opacity <= 1))) {
    throw new RenderInvalid('field_invalid', 'style.backdrop_opacity')
  }
  if (styleIn.background !== undefined && !isColorToken(styleIn.background)) throw new RenderInvalid('color_not_token', 'style.background')
  const maxWidth = typeof styleIn.max_width === 'number' ? styleIn.max_width : INAPP_DEFAULT_MAX_WIDTH

  const dismiss = dismissOf(doc)
  const dialog = doc.format === 'modal' || doc.format === 'fullscreen' || doc.format === 'bottom_sheet'
  const label = ctx.firstTitle === null ? escapeText(env.campaignName || 'Message', 'campaign') : ''
  const naming = ctx.firstTitle !== null ? ' aria-labelledby="' + ctx.firstTitle + '"' : ' aria-label="' + label + '"'
  const attrs =
    (dialog ? ' role="dialog" aria-modal="true" tabindex="-1"' : ' role="region"') +
    naming +
    ' lang="' + escapeText(lang, 'lang') + '" dir="' + dir + '"' +
    (dismiss.escape ? ' data-esp-escape' : '') +
    (doc.format === 'bottom_sheet' && dismiss.swipe ? ' data-esp-swipe' : '')
  const handle = doc.format === 'bottom_sheet' ? '<div class="esp-handle" aria-hidden="true"></div>' : ''
  const body =
    '<div class="esp-root esp-' + doc.format + (ctx.hasClose ? ' esp-has-close' : '') + '"' + attrs + '>' +
    '<div class="esp-content">' + handle + '<div class="esp-blocks">' + blocks + '</div></div></div>'

  return {
    format: doc.format,
    lang,
    dir,
    css: buildCss(doc, tokens, theme, dir === 'rtl', radius, font, maxWidth, env.reducedMotion === true, ctx.hasClose),
    body,
    maxWidth,
    backdropOpacity: typeof styleIn.backdrop_opacity === 'number' ? styleIn.backdrop_opacity : 0.5,
    labelledBy: ctx.firstTitle,
    theme,
    dismiss,
    buttons: ctx.buttons,
    label: ctx.firstTitle === null ? label : '',
    title: ctx.firstTitle === null ? label : ctx.titleText,
  }
}

/** The fragment as one string: the stylesheet and the card. What the golden fixtures compare and what the preview of the dashboard injects. */
export function renderToString(rendered: RenderedMessage): string {
  return '<style>' + rendered.css + '</style>\n' + rendered.body
}
