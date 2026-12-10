"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SHEET_MAX_WIDTH = exports.SHEET_CLOSE_DRAG = exports.SHEET_HEIGHT = void 0;
exports.InboxSheet = InboxSheet;
const jsx_runtime_1 = require("react/jsx-runtime");
const react_1 = require("react");
const react_native_1 = require("react-native");
const InboxList_1 = require("./InboxList");
const InboxTabs_1 = require("./InboxTabs");
const keyboard_1 = require("./keyboard");
const primitives_1 = require("./primitives");
const provider_1 = require("./provider");
const slots_1 = require("./slots");
const tabs_1 = require("./tabs");
const undo_1 = require("./undo");
const ui_1 = require("./ui");
/** The sheet is this share of the height of the window (INB-22.3). */
exports.SHEET_HEIGHT = 0.9;
/** A drag down past this share of the height of the sheet closes it. */
exports.SHEET_CLOSE_DRAG = 0.3;
/** On a tablet the sheet is at most this wide, centered (INB-22.9). */
exports.SHEET_MAX_WIDTH = 640;
const SLIDE_MS = 220;
const styles = react_native_1.StyleSheet.create({
    root: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { ...react_native_1.StyleSheet.absoluteFillObject, backgroundColor: '#000000', opacity: 0.45 },
    sheet: { alignSelf: 'center', borderTopStartRadius: 16, borderTopEndRadius: 16, overflow: 'hidden' },
    grab: { alignItems: 'center', justifyContent: 'center', minHeight: 24 },
    handle: { width: 40, height: 5, borderRadius: 3 },
    // The header wraps and the title has no zero basis: at a 200% font scale the long action text took the whole row, the title shrank to nothing and the
    // close button fell off the edge (found on a device). Now the title and the actions drop to the next line instead.
    header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', minHeight: primitives_1.MIN_TARGET, paddingHorizontal: 8, paddingStart: 16 },
    title: { flexGrow: 1, flexShrink: 0, maxWidth: '100%', fontWeight: '700' },
    action: { minHeight: primitives_1.MIN_TARGET, minWidth: primitives_1.MIN_TARGET, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
    body: { flex: 1 },
});
/**
 * The inbox as a bottom sheet over a `Modal` (INB-22.3): 90% of the window, closed by a drag past 30% of its height, by the back action of the system
 * and by the backdrop. It respects the safe area, rises above the keyboard, stays under 640 dp wide on a tablet, and marks the messages in view as
 * seen, in one request, when it opens.
 */
function InboxSheet(props) {
    var _a;
    const { open, onClose } = props;
    const inbox = (0, provider_1.useInbox)();
    const { client, identified, unavailable, feeds } = inbox;
    const { theme, translator: tr, direction, insets } = (0, ui_1.useInboxUi)();
    const window = (0, react_native_1.useWindowDimensions)();
    const keyboard = (0, keyboard_1.useKeyboardHeight)();
    const [mounted, setMounted] = (0, react_1.useState)(open);
    const y = (0, react_1.useRef)(new react_native_1.Animated.Value(window.height)).current;
    const titleRef = (0, react_1.useRef)(null);
    const available = Math.max(0, window.height - keyboard - insets.top);
    const height = Math.round(Math.min(window.height * exports.SHEET_HEIGHT, available));
    const width = Math.min(window.width, exports.SHEET_MAX_WIDTH);
    const live = (0, react_1.useRef)({ height, onClose });
    live.current = { height, onClose };
    // Slide in when it opens, slide out and unmount when it closes.
    (0, react_1.useEffect)(() => {
        if (open) {
            setMounted(true);
            y.setValue(live.current.height);
            react_native_1.Animated.timing(y, { toValue: 0, duration: SLIDE_MS, useNativeDriver: true }).start();
            return undefined;
        }
        react_native_1.Animated.timing(y, { toValue: live.current.height, duration: SLIDE_MS, useNativeDriver: true }).start(({ finished }) => finished && setMounted(false));
        return undefined;
    }, [open, y]);
    // A screen reader lands on the title when the sheet opens.
    (0, react_1.useEffect)(() => {
        if (!open || !mounted)
            return undefined;
        const timer = setTimeout(() => {
            const node = titleRef.current ? (0, react_native_1.findNodeHandle)(titleRef.current) : null;
            if (node)
                react_native_1.AccessibilityInfo.setAccessibilityFocus(node);
        }, 50);
        return () => clearTimeout(timer);
    }, [open, mounted]);
    // The messages in view are marked seen, once each, in one request (the core also coalesces what is asked within 250 ms).
    const sent = (0, react_1.useRef)(new Set());
    const tabState = (0, tabs_1.useInboxTabs)();
    const own = (0, slots_1.pickSlots)(props);
    const fromContext = (0, slots_1.useSlots)().renderHeader;
    const headerSlot = own.renderHeader || fromContext;
    const feed = props.feed || tabState.feedId;
    const items = feeds[feed] ? feeds[feed].items : undefined;
    (0, react_1.useEffect)(() => {
        if (!open) {
            sent.current = new Set();
            return;
        }
        if (!client || !identified || unavailable || !items)
            return;
        const fresh = items.filter((m) => !m.seen && !sent.current.has(m.id)).map((m) => m.id);
        if (fresh.length === 0)
            return;
        fresh.forEach((id) => sent.current.add(id));
        client.markSeen(fresh).catch(() => undefined);
    }, [open, client, identified, unavailable, items]);
    const pan = (0, react_1.useMemo)(() => react_native_1.PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, g) => g.dy > 4 && g.dy > Math.abs(g.dx),
        onPanResponderMove: (_, g) => y.setValue(Math.max(0, g.dy)),
        onPanResponderRelease: (_, g) => {
            const { height: h, onClose: close } = live.current;
            if (g.dy > h * exports.SHEET_CLOSE_DRAG)
                close();
            else
                react_native_1.Animated.spring(y, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
        },
        onPanResponderTerminate: () => react_native_1.Animated.spring(y, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start(),
    }), [y]);
    if (unavailable)
        return null;
    if (!mounted && !open)
        return null;
    const markable = Boolean(items && items.length > 0);
    const markAll = () => {
        if (client && markable)
            client.markAllRead(tabState.bulkFilter).catch(() => undefined);
    };
    return ((0, jsx_runtime_1.jsx)(react_native_1.Modal, { transparent: true, visible: mounted || open, animationType: "none", statusBarTranslucent: true, onRequestClose: onClose, supportedOrientations: ['portrait', 'landscape', 'portrait-upside-down', 'landscape-left', 'landscape-right'], children: (0, jsx_runtime_1.jsxs)(react_native_1.View, { testID: props.testID || 'esp-inbox-sheet-root', style: [styles.root, { direction }], children: [(0, jsx_runtime_1.jsx)(react_native_1.Pressable, { testID: "esp-inbox-sheet-backdrop", accessibilityRole: "button", accessibilityLabel: tr.t('panel.close'), onPress: onClose, style: styles.backdrop }), (0, jsx_runtime_1.jsxs)(react_native_1.Animated.View, { testID: "esp-inbox-sheet", accessibilityViewIsModal: true, style: [styles.sheet, { height, width, backgroundColor: theme.bg, marginBottom: keyboard, paddingBottom: keyboard > 0 ? 0 : insets.bottom, paddingStart: insets.left, paddingEnd: insets.right, transform: [{ translateY: y }] }], children: [(0, jsx_runtime_1.jsx)(react_native_1.View, { testID: "esp-inbox-sheet-grab", accessible: false, style: styles.grab, ...pan.panHandlers, children: (0, jsx_runtime_1.jsx)(react_native_1.View, { style: [styles.handle, { backgroundColor: theme.border }] }) }), headerSlot ? ((0, jsx_runtime_1.jsx)(react_native_1.View, { ...pan.panHandlers, children: headerSlot({ title: tr.t('panel.title'), unseen: inbox.unseen, unread: inbox.unread, canMarkAllRead: markable, markAllRead: markAll, close: onClose }) })) : ((0, jsx_runtime_1.jsxs)(react_native_1.View, { testID: "esp-inbox-sheet-header", style: styles.header, ...pan.panHandlers, children: [(0, jsx_runtime_1.jsx)(react_native_1.Text, { ref: titleRef, accessibilityRole: "header", style: [styles.title, { color: theme.text, fontSize: theme['font-size'] + 4 }], children: tr.t('panel.title') }), (0, jsx_runtime_1.jsx)(react_native_1.Pressable, { accessibilityRole: "button", accessibilityLabel: tr.t('header.markAllRead'), accessibilityState: { disabled: !markable }, onPress: markAll, style: styles.action, children: (0, jsx_runtime_1.jsx)(react_native_1.Text, { style: { color: markable ? theme.primary : theme['text-muted'], fontSize: theme['font-size'], fontWeight: '600' }, children: tr.t('header.markAllRead') }) }), (0, jsx_runtime_1.jsx)(react_native_1.Pressable, { accessibilityRole: "button", accessibilityLabel: tr.t('panel.close'), onPress: onClose, style: styles.action, children: (0, jsx_runtime_1.jsx)(react_native_1.Text, { accessible: false, style: { color: theme.text, fontSize: theme['font-size'] + 6 }, children: '✕' }) })] })), (0, jsx_runtime_1.jsx)(react_native_1.View, { style: styles.body, children: (0, jsx_runtime_1.jsx)(slots_1.SlotsProvider, { slots: own, children: (0, jsx_runtime_1.jsx)(undo_1.UndoHost, { children: (_a = props.children) !== null && _a !== void 0 ? _a : ((0, jsx_runtime_1.jsxs)(react_native_1.View, { style: styles.body, children: [identified ? (0, jsx_runtime_1.jsx)(InboxTabs_1.InboxTabs, { tabs: tabState.tabs, value: tabState.selected, onChange: tabState.select }) : null, (0, jsx_runtime_1.jsx)(InboxList_1.InboxList, { feed: tabState.feedId, filter: tabState.filter, tab: tabState.show ? tabState.tabs.find((t) => t.id === tabState.selected) : null, bulkFilter: tabState.bulkFilter, onAction: props.onAction })] })) }) }) })] })] }) }));
}
