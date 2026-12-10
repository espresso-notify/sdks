import { jsx as _jsx } from "react/jsx-runtime";
import { createContext, useContext, useMemo } from 'react';
import { I18nManager, View, useColorScheme } from 'react-native';
import { createTranslator } from './i18n';
import { useInsets } from './safeArea';
import { COLOR_MODES, DEFAULT_THEMES, resolveScheme, resolveTheme } from './theme';
const DEFAULT_UI = {
    colorMode: 'system',
    scheme: 'light',
    theme: DEFAULT_THEMES.light,
    translator: createTranslator({ language: 'en-US' }),
    direction: 'ltr',
    insets: { top: 0, bottom: 0, left: 0, right: 0 },
};
const UiContext = createContext(DEFAULT_UI);
/** The language of the device, or undefined when the engine does not say. */
export function deviceLanguage() {
    try {
        return Intl.DateTimeFormat().resolvedOptions().locale;
    }
    catch {
        return undefined;
    }
}
/**
 * The direction of the screens: the `dir` of the app, else the one of the language. With the language following the device (`auto`) and nothing
 * saying otherwise, the app's own `I18nManager` decides (an app already mirrored for Arabic mirrors the inbox, too).
 */
export function resolveDirection(options) {
    if (options.dir)
        return options.dir;
    if (options.language === 'auto' && options.translatorDir === 'ltr' && options.mirrored)
        return 'rtl';
    return options.translatorDir;
}
/** Builds the look-and-words context. */
export function useUiValue(props) {
    const { colorMode = 'system', language = 'auto', messages, dir, onAction, theme } = props;
    const insets = useInsets(props.safeAreaInsets);
    const system = useColorScheme();
    const mirrored = I18nManager.isRTL;
    // The content decides, not the identity of the object: an inline `messages` or `theme` does not rebuild anything at each render.
    const messagesKey = JSON.stringify(messages || {});
    const themeKey = JSON.stringify(theme || {});
    return useMemo(() => {
        const tag = language === 'auto' ? deviceLanguage() : language;
        const translator = createTranslator({ language: tag, messages: JSON.parse(messagesKey) });
        const mode = COLOR_MODES.indexOf(colorMode) >= 0 ? colorMode : 'system';
        const scheme = resolveScheme(mode, system === 'dark' ? 'dark' : 'light');
        const direction = resolveDirection({ dir, language, translatorDir: translator.dir, mirrored });
        return { colorMode: mode, scheme, theme: resolveTheme(scheme, JSON.parse(themeKey)), translator: { ...translator, dir: direction }, direction, onAction, insets };
    }, [language, messagesKey, themeKey, dir, colorMode, system, mirrored, onAction, insets.top, insets.bottom, insets.left, insets.right]);
}
export const InboxUiProvider = UiContext.Provider;
/** The words, numbers and theme the screens use. Works without a provider (English, light theme), so a part can be used on its own. */
export function useInboxUi() {
    return useContext(UiContext);
}
/** The view that carries the theme and the direction. Every screen of the package renders inside one. */
export function InboxRoot(props) {
    const { style, children, ...rest } = props;
    const ui = useInboxUi();
    return (_jsx(View, { ...rest, style: [{ backgroundColor: ui.theme.bg, direction: ui.direction }, style], children: children }));
}
