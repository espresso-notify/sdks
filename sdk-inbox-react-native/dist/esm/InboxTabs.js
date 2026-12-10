import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Platform, Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { Badge, MIN_TARGET } from './primitives';
import { useInbox } from './provider';
import { useInboxCounts } from './useInboxCounts';
import { useSlots } from './slots';
import { useInboxUi } from './ui';
/** The tab on Android is at least 48 dp tall, as the platform asks; on iOS it is 44 (INB-22.9). */
export const tabHeight = () => (Platform.OS === 'android' ? 48 : MIN_TARGET);
const COUNT_MAX = 99;
const styles = StyleSheet.create({
    bar: { flexGrow: 0, borderBottomWidth: StyleSheet.hairlineWidth },
    content: { paddingHorizontal: 8 },
    tab: { paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderBottomWidth: 3, minWidth: MIN_TARGET },
    count: { marginStart: 6 },
});
/**
 * The tab bar: one tab per tab of the project with its count, in a row that scrolls inside its own container when the tabs do not fit. It is not
 * drawn when there is one tab. A count that failed shows no number (INB-22.2).
 */
export function InboxTabs(props) {
    const { tabs, value, onChange } = props;
    const { badgeMode, unavailable } = useInbox();
    const { translator: tr, theme } = useInboxUi();
    const filters = tabs.map((t) => ({ name: t.id, ...t.filter }));
    const { counts, failed } = useInboxCounts(tabs.length > 1 ? filters : []);
    const fromContext = useSlots().renderTabs;
    const slot = props.renderTabs || fromContext;
    if (tabs.length <= 1 || unavailable)
        return null;
    if (slot)
        return _jsx(_Fragment, { children: slot({ tabs, selected: value, select: onChange, counts, failed }) });
    return (_jsx(ScrollView, { horizontal: true, showsHorizontalScrollIndicator: false, accessibilityRole: "tablist", accessibilityLabel: tr.t('tabs.label'), style: [styles.bar, { borderBottomColor: theme.border }], contentContainerStyle: styles.content, children: tabs.map((tab) => {
            const selected = tab.id === value;
            const n = counts[tab.id] ? counts[tab.id][badgeMode] : 0;
            return (_jsxs(Pressable, { testID: `esp-inbox-tab-${tab.id}`, accessibilityRole: "tab", accessibilityLabel: n > 0 ? `${tab.label}, ${tr.t('tabs.count', n)}` : tab.label, accessibilityState: { selected }, onPress: () => onChange(tab.id), style: [styles.tab, { minHeight: tabHeight(), borderBottomColor: selected ? theme.primary : 'transparent' }], children: [_jsx(Text, { style: { color: selected ? theme.primary : theme['text-muted'], fontSize: theme['font-size'], fontWeight: selected ? '700' : '500' }, children: tab.label }), n > 0 ? _jsx(Badge, { count: n, max: COUNT_MAX, style: styles.count }) : null] }, tab.id));
        }) }));
}
