"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.tabHeight = void 0;
exports.InboxTabs = InboxTabs;
const jsx_runtime_1 = require("react/jsx-runtime");
const react_native_1 = require("react-native");
const primitives_1 = require("./primitives");
const provider_1 = require("./provider");
const useInboxCounts_1 = require("./useInboxCounts");
const slots_1 = require("./slots");
const ui_1 = require("./ui");
/** The tab on Android is at least 48 dp tall, as the platform asks; on iOS it is 44 (INB-22.9). */
const tabHeight = () => (react_native_1.Platform.OS === 'android' ? 48 : primitives_1.MIN_TARGET);
exports.tabHeight = tabHeight;
const COUNT_MAX = 99;
const styles = react_native_1.StyleSheet.create({
    bar: { flexGrow: 0, borderBottomWidth: react_native_1.StyleSheet.hairlineWidth },
    content: { paddingHorizontal: 8 },
    tab: { paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderBottomWidth: 3, minWidth: primitives_1.MIN_TARGET },
    count: { marginStart: 6 },
});
/**
 * The tab bar: one tab per tab of the project with its count, in a row that scrolls inside its own container when the tabs do not fit. It is not
 * drawn when there is one tab. A count that failed shows no number (INB-22.2).
 */
function InboxTabs(props) {
    const { tabs, value, onChange } = props;
    const { badgeMode, unavailable } = (0, provider_1.useInbox)();
    const { translator: tr, theme } = (0, ui_1.useInboxUi)();
    const filters = tabs.map((t) => ({ name: t.id, ...t.filter }));
    const { counts, failed } = (0, useInboxCounts_1.useInboxCounts)(tabs.length > 1 ? filters : []);
    const fromContext = (0, slots_1.useSlots)().renderTabs;
    const slot = props.renderTabs || fromContext;
    if (tabs.length <= 1 || unavailable)
        return null;
    if (slot)
        return (0, jsx_runtime_1.jsx)(jsx_runtime_1.Fragment, { children: slot({ tabs, selected: value, select: onChange, counts, failed }) });
    return ((0, jsx_runtime_1.jsx)(react_native_1.ScrollView, { horizontal: true, showsHorizontalScrollIndicator: false, accessibilityRole: "tablist", accessibilityLabel: tr.t('tabs.label'), style: [styles.bar, { borderBottomColor: theme.border }], contentContainerStyle: styles.content, children: tabs.map((tab) => {
            const selected = tab.id === value;
            const n = counts[tab.id] ? counts[tab.id][badgeMode] : 0;
            return ((0, jsx_runtime_1.jsxs)(react_native_1.Pressable, { testID: `esp-inbox-tab-${tab.id}`, accessibilityRole: "tab", accessibilityLabel: n > 0 ? `${tab.label}, ${tr.t('tabs.count', n)}` : tab.label, accessibilityState: { selected }, onPress: () => onChange(tab.id), style: [styles.tab, { minHeight: (0, exports.tabHeight)(), borderBottomColor: selected ? theme.primary : 'transparent' }], children: [(0, jsx_runtime_1.jsx)(react_native_1.Text, { style: { color: selected ? theme.primary : theme['text-muted'], fontSize: theme['font-size'], fontWeight: selected ? '700' : '500' }, children: tab.label }), n > 0 ? (0, jsx_runtime_1.jsx)(primitives_1.Badge, { count: n, max: COUNT_MAX, style: styles.count }) : null] }, tab.id));
        }) }));
}
