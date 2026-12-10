/**
 * The theme of the inbox screens. The names are the ones of the CSS variables of the web screens (`--esp-inbox-<name>`), so one brand sheet
 * fills both (INB-23.1); a test compares the two lists and the default colors. Sizes are numbers (dp) here and `px` strings on the web.
 */
export const TOKEN_NAMES = [
  'bg',
  'surface',
  'text',
  'text-muted',
  'primary',
  'counter-bg',
  'counter-text',
  'border',
  'unread-dot',
  'radius',
  'font-size',
  'severity-low',
  'severity-medium',
  'severity-high',
] as const

export type TokenName = (typeof TOKEN_NAMES)[number]

export interface InboxTheme {
  bg: string
  surface: string
  text: string
  'text-muted': string
  primary: string
  'counter-bg': string
  'counter-text': string
  border: string
  'unread-dot': string
  /** Corner radius of the cards and buttons, in dp. */
  radius: number
  /** Body text size, in dp; the system font scale multiplies it. */
  'font-size': number
  'severity-low': string
  'severity-medium': string
  'severity-high': string
}

export const DEFAULT_THEMES: { readonly light: InboxTheme; readonly dark: InboxTheme } = {
  light: {
    bg: '#ffffff',
    surface: '#f6f7f9',
    text: '#14161a',
    'text-muted': '#525a68',
    primary: '#2456cf',
    'counter-bg': '#c8261b',
    'counter-text': '#ffffff',
    border: '#d5d9e0',
    'unread-dot': '#2456cf',
    radius: 9,
    'font-size': 15,
    'severity-low': '#1b7a43',
    'severity-medium': '#8f5300',
    'severity-high': '#c0251b',
  },
  dark: {
    bg: '#111318',
    surface: '#1b1e26',
    text: '#eceef2',
    'text-muted': '#a6aebb',
    primary: '#8aacff',
    'counter-bg': '#ff7a6e',
    'counter-text': '#14161a',
    border: '#343a47',
    'unread-dot': '#8aacff',
    radius: 9,
    'font-size': 15,
    'severity-low': '#4cc38a',
    'severity-medium': '#f2b24d',
    'severity-high': '#ff8076',
  },
}

export type ColorMode = 'light' | 'dark' | 'system'
export const COLOR_MODES: readonly ColorMode[] = ['light', 'dark', 'system']

/** Overrides for the theme: one set for both schemes, or one for each. */
export type InboxThemeOverride = Partial<InboxTheme> | { light?: Partial<InboxTheme>; dark?: Partial<InboxTheme> }

/** `light` or `dark` for a color mode and the scheme the system reports (`null` counts as light). */
export function resolveScheme(mode: ColorMode, system: 'light' | 'dark' | null | undefined): 'light' | 'dark' {
  if (mode === 'light' || mode === 'dark') return mode
  return system === 'dark' ? 'dark' : 'light'
}

const isSplit = (o: InboxThemeOverride): o is { light?: Partial<InboxTheme>; dark?: Partial<InboxTheme> } => 'light' in o || 'dark' in o

/** The tokens in use: the default theme of the scheme, then the app's overrides. A value of the wrong type is ignored. */
export function resolveTheme(scheme: 'light' | 'dark', override?: InboxThemeOverride): InboxTheme {
  const base = DEFAULT_THEMES[scheme]
  if (!override) return base
  const own = isSplit(override) ? override[scheme] || {} : override
  const out: Record<string, string | number> = { ...base }
  for (const name of TOKEN_NAMES) {
    const value = (own as Record<string, unknown>)[name]
    if (typeof value === typeof base[name] && (typeof value !== 'number' || Number.isFinite(value))) out[name] = value as string | number
  }
  return out as unknown as InboxTheme
}
