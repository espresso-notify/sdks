"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InboxUiProvider = void 0;
exports.deviceLanguage = deviceLanguage;
exports.resolveDirection = resolveDirection;
exports.useUiValue = useUiValue;
exports.useInboxUi = useInboxUi;
exports.InboxRoot = InboxRoot;
const jsx_runtime_1 = require("react/jsx-runtime");
const react_1 = require("react");
const react_native_1 = require("react-native");
const i18n_1 = require("./i18n");
const safeArea_1 = require("./safeArea");
const theme_1 = require("./theme");
const DEFAULT_UI = {
    colorMode: 'system',
    scheme: 'light',
    theme: theme_1.DEFAULT_THEMES.light,
    translator: (0, i18n_1.createTranslator)({ language: 'en-US' }),
    direction: 'ltr',
    insets: { top: 0, bottom: 0, left: 0, right: 0 },
};
const UiContext = (0, react_1.createContext)(DEFAULT_UI);
/** The language of the device, or undefined when the engine does not say. */
function deviceLanguage() {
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
function resolveDirection(options) {
    if (options.dir)
        return options.dir;
    if (options.language === 'auto' && options.translatorDir === 'ltr' && options.mirrored)
        return 'rtl';
    return options.translatorDir;
}
/** Builds the look-and-words context. */
function useUiValue(props) {
    const { colorMode = 'system', language = 'auto', messages, dir, onAction, theme } = props;
    const insets = (0, safeArea_1.useInsets)(props.safeAreaInsets);
    const system = (0, react_native_1.useColorScheme)();
    const mirrored = react_native_1.I18nManager.isRTL;
    // The content decides, not the identity of the object: an inline `messages` or `theme` does not rebuild anything at each render.
    const messagesKey = JSON.stringify(messages || {});
    const themeKey = JSON.stringify(theme || {});
    return (0, react_1.useMemo)(() => {
        const tag = language === 'auto' ? deviceLanguage() : language;
        const translator = (0, i18n_1.createTranslator)({ language: tag, messages: JSON.parse(messagesKey) });
        const mode = theme_1.COLOR_MODES.indexOf(colorMode) >= 0 ? colorMode : 'system';
        const scheme = (0, theme_1.resolveScheme)(mode, system === 'dark' ? 'dark' : 'light');
        const direction = resolveDirection({ dir, language, translatorDir: translator.dir, mirrored });
        return { colorMode: mode, scheme, theme: (0, theme_1.resolveTheme)(scheme, JSON.parse(themeKey)), translator: { ...translator, dir: direction }, direction, onAction, insets };
    }, [language, messagesKey, themeKey, dir, colorMode, system, mirrored, onAction, insets.top, insets.bottom, insets.left, insets.right]);
}
exports.InboxUiProvider = UiContext.Provider;
/** The words, numbers and theme the screens use. Works without a provider (English, light theme), so a part can be used on its own. */
function useInboxUi() {
    return (0, react_1.useContext)(UiContext);
}
/** The view that carries the theme and the direction. Every screen of the package renders inside one. */
function InboxRoot(props) {
    const { style, children, ...rest } = props;
    const ui = useInboxUi();
    return ((0, jsx_runtime_1.jsx)(react_native_1.View, { ...rest, style: [{ backgroundColor: ui.theme.bg, direction: ui.direction }, style], children: children }));
}
