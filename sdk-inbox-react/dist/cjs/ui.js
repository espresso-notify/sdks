"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InboxUiProvider = void 0;
exports.useUiValue = useUiValue;
exports.useInboxUi = useInboxUi;
exports.InboxRoot = InboxRoot;
const react_1 = require("react");
const i18n_1 = require("./i18n");
const tokens_1 = require("./tokens");
const DEFAULT_UI = { colorMode: 'system', translator: (0, i18n_1.createTranslator)({ language: 'en-US' }) };
const UiContext = (0, react_1.createContext)(DEFAULT_UI);
/** Builds the look-and-words context. `auto` reads the browser language only after mount, so a server render and the first client render agree. */
function useUiValue(props) {
    const { colorMode = 'system', language = 'auto', messages, dir, onAction, navigate } = props;
    const [browser, setBrowser] = (0, react_1.useState)(undefined);
    (0, react_1.useEffect)(() => {
        if (language === 'auto' && typeof navigator !== 'undefined')
            setBrowser(navigator.language);
    }, [language]);
    const tag = language === 'auto' ? browser : language;
    // The content decides, not the identity of the object: an inline `messages` does not rebuild the translator at each render.
    const messagesKey = JSON.stringify(messages || {});
    return (0, react_1.useMemo)(() => {
        const base = (0, i18n_1.createTranslator)({ language: tag, messages: JSON.parse(messagesKey) });
        const translator = dir ? { ...base, dir } : base;
        return { colorMode: tokens_1.COLOR_MODES.indexOf(colorMode) >= 0 ? colorMode : 'system', translator, onAction, navigate };
    }, [tag, messagesKey, dir, colorMode, onAction, navigate]);
}
exports.InboxUiProvider = UiContext.Provider;
/** The words, numbers and theme the screens use. Works without a provider (English, system theme), so a part can be used on its own. */
function useInboxUi() {
    return (0, react_1.useContext)(UiContext);
}
/** The element that carries the theme: the class the stylesheet scopes to, the color mode, the language and the direction. */
function InboxRoot(props) {
    const { as = 'div', className, children, ...rest } = props;
    const ui = useInboxUi();
    return (0, react_1.createElement)(as, { ...rest, className: ['esp-inbox-root', className].filter(Boolean).join(' '), 'data-esp-color-mode': ui.colorMode, dir: ui.translator.dir, lang: ui.translator.language }, children);
}
