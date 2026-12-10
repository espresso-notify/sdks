"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SCREEN_MAX_WIDTH = void 0;
exports.InboxScreen = InboxScreen;
const jsx_runtime_1 = require("react/jsx-runtime");
const react_native_1 = require("react-native");
const InboxList_1 = require("./InboxList");
const InboxTabs_1 = require("./InboxTabs");
const provider_1 = require("./provider");
const slots_1 = require("./slots");
const tabs_1 = require("./tabs");
const undo_1 = require("./undo");
const ui_1 = require("./ui");
/** On a tablet the list is at most this wide, centered (INB-22.9). */
exports.SCREEN_MAX_WIDTH = 720;
const styles = react_native_1.StyleSheet.create({
    root: { flex: 1 },
    column: { flex: 1, width: '100%', maxWidth: exports.SCREEN_MAX_WIDTH, alignSelf: 'center' },
    title: { fontWeight: '700', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
});
/** The full inbox screen: title, tabs, the bar of bulk actions and the list with its states. It renders nothing when the inbox is off for the project. */
function InboxScreen(props) {
    const { showTitle = true, bulkActions = true, safeArea = true } = props;
    const inbox = (0, provider_1.useInbox)();
    const { translator: tr, theme, insets } = (0, ui_1.useInboxUi)();
    const tabs = (0, tabs_1.useInboxTabs)();
    const own = (0, slots_1.pickSlots)(props);
    const fromContext = (0, slots_1.useSlots)().renderHeader;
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
    return ((0, jsx_runtime_1.jsx)(ui_1.InboxRoot, { testID: "esp-inbox-screen", style: [styles.root, pad, props.style], children: (0, jsx_runtime_1.jsx)(slots_1.SlotsProvider, { slots: own, children: (0, jsx_runtime_1.jsx)(undo_1.UndoHost, { children: (0, jsx_runtime_1.jsxs)(react_native_1.View, { testID: "esp-inbox-column", style: styles.column, children: [headerSlot ? (headerSlot({ title, unseen: inbox.unseen, unread: inbox.unread, canMarkAllRead: items.length > 0, markAllRead })) : showTitle ? ((0, jsx_runtime_1.jsx)(react_native_1.Text, { accessibilityRole: "header", style: [styles.title, { color: theme.text, fontSize: theme['font-size'] + 7 }], children: title })) : null, inbox.identified ? (0, jsx_runtime_1.jsx)(InboxTabs_1.InboxTabs, { tabs: tabs.tabs, value: tabs.selected, onChange: tabs.select }) : null, (0, jsx_runtime_1.jsx)(InboxList_1.InboxList, { feed: tabs.feedId, filter: tabs.filter, tab: tabs.show ? tabs.tabs.find((t) => t.id === tabs.selected) : null, bulkFilter: tabs.bulkFilter, bulkActions: bulkActions && inbox.identified, onAction: props.onAction })] }) }) }) }));
}
