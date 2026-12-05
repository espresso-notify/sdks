import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useRef } from 'react';
import { useInbox } from './provider';
import { useSlots } from './slots';
import { useInboxCounts } from './useInboxCounts';
import { useInboxUi } from './ui';
const COUNT_MAX = 99;
/**
 * The tab bar: one button per tab with its count, a roving focus moved by the arrow keys, and a row that scrolls inside its own container when the
 * tabs do not fit. It is not drawn when there is one tab. A count that failed shows no number (INB-21.13).
 */
export function InboxTabs(props) {
    const { tabs, value, onChange } = props;
    const { badgeMode } = useInbox();
    const { translator: tr } = useInboxUi();
    const filters = tabs.map((t) => ({ name: t.id, ...t.filter }));
    const { counts, failed } = useInboxCounts(tabs.length > 1 ? filters : []);
    const fromContext = useSlots().renderTabs;
    const slot = props.renderTabs || fromContext;
    const refs = useRef({});
    if (tabs.length <= 1)
        return null;
    if (slot)
        return _jsx(_Fragment, { children: slot({ tabs, selected: value, select: onChange, counts, failed }) });
    const move = (event) => {
        const at = tabs.findIndex((t) => t.id === value);
        const rtl = tr.dir === 'rtl';
        let next = -1;
        if (event.key === 'ArrowRight')
            next = at + (rtl ? -1 : 1);
        else if (event.key === 'ArrowLeft')
            next = at + (rtl ? 1 : -1);
        else if (event.key === 'Home')
            next = 0;
        else if (event.key === 'End')
            next = tabs.length - 1;
        else
            return;
        event.preventDefault();
        const tab = tabs[(next + tabs.length) % tabs.length];
        onChange(tab.id);
        const el = refs.current[tab.id];
        if (el)
            el.focus();
    };
    return (_jsx("div", { className: "esp-inbox-tabs", role: "tablist", "aria-label": tr.t('tabs.label'), children: tabs.map((tab) => {
            const selected = tab.id === value;
            const n = counts[tab.id] ? counts[tab.id][badgeMode] : 0;
            return (_jsxs("button", { ref: (el) => {
                    refs.current[tab.id] = el;
                }, type: "button", role: "tab", id: `esp-inbox-tab-${tab.id}`, className: "esp-inbox-tab", "aria-selected": selected, "aria-controls": props.controls, tabIndex: selected ? 0 : -1, onClick: () => onChange(tab.id), onKeyDown: move, children: [_jsx("span", { className: "esp-inbox-tab-label", children: tab.label }), n > 0 ? (_jsxs(_Fragment, { children: [_jsx("span", { className: "esp-inbox-tab-count", "aria-hidden": "true", children: n > COUNT_MAX ? `${tr.number(COUNT_MAX)}+` : tr.number(n) }), _jsx("span", { className: "esp-inbox-vh", children: `, ${tr.t('tabs.count', n)}` })] })) : null] }, tab.id));
        }) }));
}
