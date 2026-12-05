import { createContext, createElement, useContext, useEffect, useMemo, useState } from 'react'
import type { HTMLAttributes, ReactElement, ReactNode } from 'react'
import type { InboxMessage } from '@espresso-notify/core/inbox'
import { createTranslator } from './i18n'
import type { Dictionary, Translator } from './i18n'
import { COLOR_MODES } from './tokens'
import type { ColorMode } from './tokens'

/** What the provider tells every screen about looks and words. */
export interface InboxUi {
  colorMode: ColorMode
  translator: Translator
  /** The app owns the navigation when a row is activated (see `onAction` of the provider). */
  onAction?: (message: InboxMessage) => void
  /** How a row opens its link; the page navigates in the same tab by default. A single-page app passes its router here. */
  navigate?: (url: string) => void
}

export interface InboxUiProps {
  /** `light`, `dark` or `system` (the default): the theme follows the preference of the system. */
  colorMode?: ColorMode
  /** A language tag (`pt-BR`, `es`), or `auto` (the default) to follow the browser after mount. English is the fallback. */
  language?: string
  /** Texts that replace the built-in ones, in the language in use. The content of a message is never translated. */
  messages?: Partial<Dictionary>
  /** Overrides the direction taken from the language. */
  dir?: 'ltr' | 'rtl'
  /** Called when a row is activated. The UI still sends `click`; with this set it opens no link and the app decides where to go. */
  onAction?: (message: InboxMessage) => void
  /** How a row opens its link; the page navigates in the same tab by default. A single-page app passes its router here. */
  navigate?: (url: string) => void
}

const DEFAULT_UI: InboxUi = { colorMode: 'system', translator: createTranslator({ language: 'en-US' }) }
const UiContext = createContext<InboxUi>(DEFAULT_UI)

/** Builds the look-and-words context. `auto` reads the browser language only after mount, so a server render and the first client render agree. */
export function useUiValue(props: InboxUiProps): InboxUi {
  const { colorMode = 'system', language = 'auto', messages, dir, onAction, navigate } = props
  const [browser, setBrowser] = useState<string | undefined>(undefined)
  useEffect(() => {
    if (language === 'auto' && typeof navigator !== 'undefined') setBrowser(navigator.language)
  }, [language])
  const tag = language === 'auto' ? browser : language
  // The content decides, not the identity of the object: an inline `messages` does not rebuild the translator at each render.
  const messagesKey = JSON.stringify(messages || {})
  return useMemo(() => {
    const base = createTranslator({ language: tag, messages: JSON.parse(messagesKey) as Partial<Dictionary> })
    const translator = dir ? { ...base, dir } : base
    return { colorMode: COLOR_MODES.indexOf(colorMode) >= 0 ? colorMode : 'system', translator, onAction, navigate }
  }, [tag, messagesKey, dir, colorMode, onAction, navigate])
}

export const InboxUiProvider = UiContext.Provider

/** The words, numbers and theme the screens use. Works without a provider (English, system theme), so a part can be used on its own. */
export function useInboxUi(): InboxUi {
  return useContext(UiContext)
}

/** The element that carries the theme: the class the stylesheet scopes to, the color mode, the language and the direction. */
export function InboxRoot(props: HTMLAttributes<HTMLDivElement> & { children?: ReactNode; as?: 'div' | 'section' | 'span' }): ReactElement {
  const { as = 'div', className, children, ...rest } = props
  const ui = useInboxUi()
  return createElement(
    as,
    { ...rest, className: ['esp-inbox-root', className].filter(Boolean).join(' '), 'data-esp-color-mode': ui.colorMode, dir: ui.translator.dir, lang: ui.translator.language },
    children,
  )
}
