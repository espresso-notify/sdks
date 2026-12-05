import { useCallback, useEffect, useMemo, useState } from 'react';
import { useInbox } from './provider';
import { useInboxUi } from './ui';
/** The feed of the core that holds the messages when there is no tab bar. */
export const ALL_FEED = 'all';
/** The name of a tab in the language of the UI: the full tag, the tag in lowercase (the key the API takes for `zh-Hans` and `zh-Hant` is `zh-hans` and `zh-hant`), the short one, then English, then the first the project wrote. */
export function tabLabel(names, language, fallback) {
    const short = language.split('-')[0];
    return names[language] || names[language.toLowerCase()] || names[short] || names.en || names['en-US'] || Object.values(names).find(Boolean) || fallback;
}
export function tabsOf(config, language, fallback) {
    if (!config)
        return [];
    return config.tabs.map((t) => ({ id: t.id, label: tabLabel(t.names || {}, language, fallback), filter: t.filter || {} }));
}
/** The tabs of the project and which one is selected. A tab that disappears from the settings sends the selection back to the first. */
export function useInboxTabs() {
    const { config } = useInbox();
    const { translator: tr } = useInboxUi();
    const tabs = useMemo(() => tabsOf(config, tr.language, tr.t('tabs.all')), [config, tr]);
    const [chosen, setChosen] = useState(null);
    const show = tabs.length > 1;
    const current = tabs.find((t) => t.id === chosen) || tabs[0];
    useEffect(() => {
        if (chosen && !tabs.some((t) => t.id === chosen))
            setChosen(null);
    }, [chosen, tabs]);
    const select = useCallback((id) => setChosen(id), []);
    const filter = show && current ? current.filter : { state: 'active' };
    const bulkFilter = show && current && (current.filter.category || current.filter.severity) ? { category: current.filter.category, severity: current.filter.severity } : undefined;
    return { tabs, show, selected: current ? current.id : '', select, feedId: show && current ? current.id : ALL_FEED, filter, bulkFilter };
}
