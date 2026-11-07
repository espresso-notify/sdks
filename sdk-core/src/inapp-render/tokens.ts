import type { BundleKit } from '../inapp/types'

/**
 * The colour tokens of the brand kit (IAM-01.4) and the kit that applies when a project has none (IAM-03.2). The default values are the ones the
 * server serves (`inAppDefaultTokens` in the backend), so a preview with no kit and a bundle with no kit draw the same message.
 */
export const COLOR_TOKENS = [
  'brand.primary',
  'brand.on_primary',
  'brand.background',
  'brand.surface',
  'brand.text',
  'brand.text_muted',
  'brand.border',
  'brand.danger',
  'brand.on_danger',
] as const
export type ColorToken = (typeof COLOR_TOKENS)[number]

export interface ColorPair {
  light: string
  dark: string
}
export type TokenSet = Record<ColorToken, ColorPair>

export const DEFAULT_TOKENS: TokenSet = {
  'brand.primary': { light: '#2f4bb8', dark: '#8ea6ff' },
  'brand.on_primary': { light: '#ffffff', dark: '#0e1530' },
  'brand.background': { light: '#f7f7f8', dark: '#0f0f12' },
  'brand.surface': { light: '#ffffff', dark: '#1b1b20' },
  'brand.text': { light: '#18181b', dark: '#f4f4f5' },
  'brand.text_muted': { light: '#5b5b66', dark: '#a9a9b3' },
  'brand.border': { light: '#e4e4e7', dark: '#2e2e35' },
  'brand.danger': { light: '#b91c1c', dark: '#f87171' },
  'brand.on_danger': { light: '#ffffff', dark: '#2a0b0b' },
}

export const DEFAULT_RADIUS = 9

const HEX = /^#[0-9a-fA-F]{6}$/

export function isColorToken(value: unknown): value is ColorToken {
  return typeof value === 'string' && (COLOR_TOKENS as readonly string[]).indexOf(value) >= 0
}

/** The tokens of a kit, every one present: a token the kit does not carry falls back to the product default. `null` when a value is not `#rrggbb`. */
export function readKitTokens(kit: BundleKit | undefined): TokenSet | null {
  const out = {} as TokenSet
  const given = (kit && kit.tokens) || {}
  for (const token of COLOR_TOKENS) {
    const value = (given as Record<string, unknown>)[token]
    if (value === undefined || value === null) {
      out[token] = DEFAULT_TOKENS[token]
      continue
    }
    const pair = value as { light?: unknown; dark?: unknown }
    if (typeof value !== 'object' || typeof pair.light !== 'string' || typeof pair.dark !== 'string' || !HEX.test(pair.light) || !HEX.test(pair.dark)) {
      return null
    }
    out[token] = { light: pair.light.toLowerCase(), dark: pair.dark.toLowerCase() }
  }
  return out
}

/** The WCAG contrast ratio of two `#rrggbb` colours: the same formula as `inappschema.Contrast` in the backend. */
export function contrastRatio(foreground: string, background: string): number {
  const luminance = (color: string): number => {
    const value = parseInt(color.slice(1), 16)
    const linear = (channel: number): number => {
      const s = channel / 255
      return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
    }
    return 0.2126 * linear((value >> 16) & 255) + 0.7152 * linear((value >> 8) & 255) + 0.0722 * linear(value & 255)
  }
  const a = luminance(foreground)
  const b = luminance(background)
  const hi = a < b ? b : a
  const lo = a < b ? a : b
  return (hi + 0.05) / (lo + 0.05)
}
