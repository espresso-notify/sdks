import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { StyleSheet, Text, View } from 'react-native';
import { InboxList } from './InboxList';
import { InboxTabs } from './InboxTabs';
import { useInbox } from './provider';
import { SlotsProvider, pickSlots, useSlots } from './slots';
import { useInboxTabs } from './tabs';
import { UndoHost } from './undo';
import { InboxRoot, useInboxUi } from './ui';
/** On a tablet the list is at most this wide, centered (INB-22.9). */
export const SCREEN_MAX_WIDTH = 720;
const styles = StyleSheet.create({
    root: { flex: 1 },
    column: { flex: 1, width: '100%', maxWidth: SCREEN_MAX_WIDTH, alignSelf: 'center' },
    title: { fontWeight: '700', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
});
/** The full inbox screen: title, tabs, the bar of bulk actions and the list with its states. It renders nothing when the inbox is off for the project. */
export function InboxScreen(props) {
    const { showTitle = true, bulkActions = true, safeArea = true } = props;
    const inbox = useInbox();
    const { translator: tr, theme, insets } = useInboxUi();
    const tabs = useInboxTabs();
    const own = pickSlots(props);
    const fromContext = useSlots().renderHeader;
    const headerSlot = own.renderHeader || fromContext;
    if (inbox.unavailable)
        return null;
    const title = props.title || tr.t('panel.title');
    const items = (inbox.feeds[tabs.feedId] && inbox.feeds[tabs.feedId].items) || [];
    const markAllRead = () => {
        if (inbox.client && items.length)
            inbox.client.markAllRead(tabs.bulkFilter).catch(() => undefined);
    };
    const pad = safeArea ? { paddingTop: insets.top, paddingBottom: insets.bottom, paddingStart: insets.left, paddingEnd: insets.right } : null;
    return (_jsx(InboxRoot, { testID: "esp-inbox-screen", style: [styles.root, pad, props.style], children: _jsx(SlotsProvider, { slots: own, children: _jsx(UndoHost, { children: _jsxs(View, { testID: "esp-inbox-column", style: styles.column, children: [headerSlot ? (headerSlot({ title, unseen: inbox.unseen, unread: inbox.unread, canMarkAllRead: items.length > 0, markAllRead })) : showTitle ? (_jsx(Text, { accessibilityRole: "header", style: [styles.title, { color: theme.text, fontSize: theme['font-size'] + 7 }], children: title })) : null, inbox.identified ? _jsx(InboxTabs, { tabs: tabs.tabs, value: tabs.selected, onChange: tabs.select }) : null, _jsx(InboxList, { feed: tabs.feedId, filter: tabs.filter, tab: tabs.show ? tabs.tabs.find((t) => t.id === tabs.selected) : null, bulkFilter: tabs.bulkFilter, bulkActions: bulkActions && inbox.identified, onAction: props.onAction })] }) }) }) }));
}
