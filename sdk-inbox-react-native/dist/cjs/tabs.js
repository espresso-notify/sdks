"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ALL_FEED = void 0;
exports.tabLabel = tabLabel;
exports.tabsOf = tabsOf;
exports.useInboxTabs = useInboxTabs;
const react_1 = require("react");
const provider_1 = require("./provider");
const ui_1 = require("./ui");
/** The feed of the core that holds the messages when there is no tab bar. */
exports.ALL_FEED = 'all';
/** The name of a tab in the language of the UI: the full tag, the tag in lowercase (the key the API takes for `zh-Hans` and `zh-Hant` is `zh-hans` and `zh-hant`), the short one, then English, then the first the project wrote. */
function tabLabel(names, language, fallback) {
    const short = language.split('-')[0];
    return names[language] || names[language.toLowerCase()] || names[short] || names.en || names['en-US'] || Object.values(names).find(Boolean) || fallback;
}
function tabsOf(config, language, fallback) {
    if (!config)
        return [];
    return config.tabs.map((t) => ({ id: t.id, label: tabLabel(t.names || {}, language, fallback), filter: t.filter || {} }));
}
/** The tabs of the project and which one is selected. A tab that disappears from the settings sends the selection back to the first. */
function useInboxTabs() {
    const { config } = (0, provider_1.useInbox)();
    const { translator: tr } = (0, ui_1.useInboxUi)();
    const tabs = (0, react_1.useMemo)(() => tabsOf(config, tr.language, tr.t('tabs.all')), [config, tr]);
    const [chosen, setChosen] = (0, react_1.useState)(null);
    const show = tabs.length > 1;
    const current = tabs.find((t) => t.id === chosen) || tabs[0];
    (0, react_1.useEffect)(() => {
        if (chosen && !tabs.some((t) => t.id === chosen))
            setChosen(null);
    }, [chosen, tabs]);
    const select = (0, react_1.useCallback)((id) => setChosen(id), []);
    const filter = show && current ? current.filter : { state: 'active' };
    const bulkFilter = show && current && (current.filter.category || current.filter.severity) ? { category: current.filter.category, severity: current.filter.severity } : undefined;
    return { tabs, show, selected: current ? current.id : '', select, feedId: show && current ? current.id : exports.ALL_FEED, filter, bulkFilter };
}
