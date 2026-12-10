import { createContext, useContext, useMemo } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { I18nManager, View, useColorScheme } from 'react-native'
import type { StyleProp, ViewProps, ViewStyle } from 'react-native'
import type { InboxMessage } from '@espresso-notify/core/inbox'
import { createTranslator } from './i18n'
import { useInsets } from './safeArea'
import type { Insets } from './safeArea'
import type { Dictionary, Translator } from './i18n'
import { COLOR_MODES, DEFAULT_THEMES, resolveScheme, resolveTheme } from './theme'
import type { ColorMode, InboxTheme, InboxThemeOverride } from './theme'

/** What the provider tells every screen about looks and words. */
export interface InboxUi {
  colorMode: ColorMode
  /** The scheme in use after the color mode and the system are read. */
  scheme: 'light' | 'dark'
  theme: InboxTheme
  translator: Translator
  /** `rtl` mirrors the layout of the screens (rows, swipe and alignment). */
  direction: 'ltr' | 'rtl'
  /** The app owns the navigation when a row is activated (see `onAction` of the provider). */
  onAction?: (message: InboxMessage) => void
  /** The safe area the fixed bars and the sheet keep clear of. */
  insets: Insets
}

export interface InboxUiProps {
  /** `light`, `dark` or `system` (the default): the theme follows the setting of the device. */
  colorMode?: ColorMode
  /** Colors, radius and size of the screens, with the names of the web tokens. One set, or one for `light` and one for `dark`. */
  theme?: InboxThemeOverride
  /** A language tag (`pt-BR`, `es`), or `auto` (the default) to follow the device. English is the fallback. */
  language?: string
  /** Texts that replace the built-in ones, in the language in use. The content of a message is never translated. */
  messages?: Partial<Dictionary>
  /** Overrides the direction taken from the language. */
  dir?: 'ltr' | 'rtl'
  /** Called when a row is activated. The UI still sends `click`; with this set it opens no link and the app decides where to go. */
  onAction?: (message: InboxMessage) => void
  /** The safe area, when the app knows it better than `react-native-safe-area-context` (which is used when installed). Zero when neither. */
  safeAreaInsets?: Insets
}

const DEFAULT_UI: InboxUi = {
  colorMode: 'system',
  scheme: 'light',
  theme: DEFAULT_THEMES.light,
  translator: createTranslator({ language: 'en-US' }),
  direction: 'ltr',
  insets: { top: 0, bottom: 0, left: 0, right: 0 },
}
const UiContext = createContext<InboxUi>(DEFAULT_UI)

/** The language of the device, or undefined when the engine does not say. */
export function deviceLanguage(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale
  } catch {
    return undefined
  }
}

/**
 * The direction of the screens: the `dir` of the app, else the one of the language. With the language following the device (`auto`) and nothing
 * saying otherwise, the app's own `I18nManager` decides (an app already mirrored for Arabic mirrors the inbox, too).
 */
export function resolveDirection(options: { dir?: 'ltr' | 'rtl'; language: string; translatorDir: 'ltr' | 'rtl'; mirrored: boolean }): 'ltr' | 'rtl' {
  if (options.dir) return options.dir
  if (options.language === 'auto' && options.translatorDir === 'ltr' && options.mirrored) return 'rtl'
  return options.translatorDir
}

/** Builds the look-and-words context. */
export function useUiValue(props: InboxUiProps): InboxUi {
  const { colorMode = 'system', language = 'auto', messages, dir, onAction, theme } = props
  const insets = useInsets(props.safeAreaInsets)
  const system = useColorScheme()
  const mirrored = I18nManager.isRTL
  // The content decides, not the identity of the object: an inline `messages` or `theme` does not rebuild anything at each render.
  const messagesKey = JSON.stringify(messages || {})
  const themeKey = JSON.stringify(theme || {})
  return useMemo(() => {
    const tag = language === 'auto' ? deviceLanguage() : language
    const translator = createTranslator({ language: tag, messages: JSON.parse(messagesKey) as Partial<Dictionary> })
    const mode: ColorMode = COLOR_MODES.indexOf(colorMode) >= 0 ? colorMode : 'system'
    const scheme = resolveScheme(mode, system === 'dark' ? 'dark' : 'light')
    const direction = resolveDirection({ dir, language, translatorDir: translator.dir, mirrored })
    return { colorMode: mode, scheme, theme: resolveTheme(scheme, JSON.parse(themeKey) as InboxThemeOverride), translator: { ...translator, dir: direction }, direction, onAction, insets }
  }, [language, messagesKey, themeKey, dir, colorMode, system, mirrored, onAction, insets.top, insets.bottom, insets.left, insets.right])
}

export const InboxUiProvider = UiContext.Provider

/** The words, numbers and theme the screens use. Works without a provider (English, light theme), so a part can be used on its own. */
export function useInboxUi(): InboxUi {
  return useContext(UiContext)
}

/** The view that carries the theme and the direction. Every screen of the package renders inside one. */
export function InboxRoot(props: ViewProps & { children?: ReactNode; style?: StyleProp<ViewStyle> }): ReactElement {
  const { style, children, ...rest } = props
  const ui = useInboxUi()
  return (
    <View {...rest} style={[{ backgroundColor: ui.theme.bg, direction: ui.direction }, style]}>
      {children}
    </View>
  )
}
