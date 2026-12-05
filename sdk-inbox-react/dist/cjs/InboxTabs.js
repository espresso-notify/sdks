"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InboxTabs = InboxTabs;
const jsx_runtime_1 = require("react/jsx-runtime");
const react_1 = require("react");
const provider_1 = require("./provider");
const slots_1 = require("./slots");
const useInboxCounts_1 = require("./useInboxCounts");
const ui_1 = require("./ui");
const COUNT_MAX = 99;
/**
 * The tab bar: one button per tab with its count, a roving focus moved by the arrow keys, and a row that scrolls inside its own container when the
 * tabs do not fit. It is not drawn when there is one tab. A count that failed shows no number (INB-21.13).
 */
function InboxTabs(props) {
    const { tabs, value, onChange } = props;
    const { badgeMode } = (0, provider_1.useInbox)();
    const { translator: tr } = (0, ui_1.useInboxUi)();
    const filters = tabs.map((t) => ({ name: t.id, ...t.filter }));
    const { counts, failed } = (0, useInboxCounts_1.useInboxCounts)(tabs.length > 1 ? filters : []);
    const fromContext = (0, slots_1.useSlots)().renderTabs;
    const slot = props.renderTabs || fromContext;
    const refs = (0, react_1.useRef)({});
    if (tabs.length <= 1)
        return null;
    if (slot)
        return (0, jsx_runtime_1.jsx)(jsx_runtime_1.Fragment, { children: slot({ tabs, selected: value, select: onChange, counts, failed }) });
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
    return ((0, jsx_runtime_1.jsx)("div", { className: "esp-inbox-tabs", role: "tablist", "aria-label": tr.t('tabs.label'), children: tabs.map((tab) => {
            const selected = tab.id === value;
            const n = counts[tab.id] ? counts[tab.id][badgeMode] : 0;
            return ((0, jsx_runtime_1.jsxs)("button", { ref: (el) => {
                    refs.current[tab.id] = el;
                }, type: "button", role: "tab", id: `esp-inbox-tab-${tab.id}`, className: "esp-inbox-tab", "aria-selected": selected, "aria-controls": props.controls, tabIndex: selected ? 0 : -1, onClick: () => onChange(tab.id), onKeyDown: move, children: [(0, jsx_runtime_1.jsx)("span", { className: "esp-inbox-tab-label", children: tab.label }), n > 0 ? ((0, jsx_runtime_1.jsxs)(jsx_runtime_1.Fragment, { children: [(0, jsx_runtime_1.jsx)("span", { className: "esp-inbox-tab-count", "aria-hidden": "true", children: n > COUNT_MAX ? `${tr.number(COUNT_MAX)}+` : tr.number(n) }), (0, jsx_runtime_1.jsx)("span", { className: "esp-inbox-vh", children: `, ${tr.t('tabs.count', n)}` })] })) : null] }, tab.id));
        }) }));
}
