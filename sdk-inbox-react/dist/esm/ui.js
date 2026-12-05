import { createContext, createElement, useContext, useEffect, useMemo, useState } from 'react';
import { createTranslator } from './i18n';
import { COLOR_MODES } from './tokens';
const DEFAULT_UI = { colorMode: 'system', translator: createTranslator({ language: 'en-US' }) };
const UiContext = createContext(DEFAULT_UI);
/** Builds the look-and-words context. `auto` reads the browser language only after mount, so a server render and the first client render agree. */
export function useUiValue(props) {
    const { colorMode = 'system', language = 'auto', messages, dir, onAction, navigate } = props;
    const [browser, setBrowser] = useState(undefined);
    useEffect(() => {
        if (language === 'auto' && typeof navigator !== 'undefined')
            setBrowser(navigator.language);
    }, [language]);
    const tag = language === 'auto' ? browser : language;
    // The content decides, not the identity of the object: an inline `messages` does not rebuild the translator at each render.
    const messagesKey = JSON.stringify(messages || {});
    return useMemo(() => {
        const base = createTranslator({ language: tag, messages: JSON.parse(messagesKey) });
        const translator = dir ? { ...base, dir } : base;
        return { colorMode: COLOR_MODES.indexOf(colorMode) >= 0 ? colorMode : 'system', translator, onAction, navigate };
    }, [tag, messagesKey, dir, colorMode, onAction, navigate]);
}
export const InboxUiProvider = UiContext.Provider;
/** The words, numbers and theme the screens use. Works without a provider (English, system theme), so a part can be used on its own. */
export function useInboxUi() {
    return useContext(UiContext);
}
/** The element that carries the theme: the class the stylesheet scopes to, the color mode, the language and the direction. */
export function InboxRoot(props) {
    const { as = 'div', className, children, ...rest } = props;
    const ui = useInboxUi();
    return createElement(as, { ...rest, className: ['esp-inbox-root', className].filter(Boolean).join(' '), 'data-esp-color-mode': ui.colorMode, dir: ui.translator.dir, lang: ui.translator.language }, children);
}
