"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SWIPE_START_PX = exports.SWIPE_RELEASE = void 0;
exports.InboxItem = InboxItem;
const jsx_runtime_1 = require("react/jsx-runtime");
const react_1 = require("react");
const react_native_1 = require("react-native");
const open_1 = require("./open");
const primitives_1 = require("./primitives");
const provider_1 = require("./provider");
const safeUrl_1 = require("./safeUrl");
const undo_1 = require("./undo");
const ui_1 = require("./ui");
/** The swipe is let go for good at this share of the width of the row (INB-22.8). */
exports.SWIPE_RELEASE = 0.5;
/** A drag counts as a swipe once it is this far sideways and clearly more sideways than vertical. */
exports.SWIPE_START_PX = 12;
const styles = react_native_1.StyleSheet.create({
    frame: { overflow: 'hidden' },
    reveal: { ...react_native_1.StyleSheet.absoluteFillObject, justifyContent: 'center', paddingHorizontal: 20 },
    row: { flexDirection: 'row', alignItems: 'flex-start', minHeight: primitives_1.MIN_TARGET, paddingVertical: 12, paddingHorizontal: 16, borderBottomWidth: react_native_1.StyleSheet.hairlineWidth },
    gutter: { width: 22, paddingTop: 6, alignItems: 'center' },
    text: { flex: 1, flexShrink: 1 },
    titleLine: { flexDirection: 'row', alignItems: 'center' },
    title: { flexShrink: 1, fontWeight: '600' },
    body: { marginTop: 2 },
    time: { marginTop: 4, fontSize: 12 },
    image: { width: 56, height: 56, borderRadius: 8, marginStart: 12 },
    check: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginEnd: 12, marginTop: 2 },
    mark: { width: 14, height: 14, marginEnd: 6 },
    triangle: { width: 0, height: 0, borderStartWidth: 7, borderEndWidth: 7, borderBottomWidth: 12, borderStartColor: 'transparent', borderEndColor: 'transparent' },
});
function SeverityMark(props) {
    const { severity, color } = props;
    if (severity === 'none')
        return null;
    // Three shapes, so the level does not depend on color alone: circle, rounded square, triangle.
    const shape = severity === 'high' ? [styles.triangle, { borderBottomColor: color }] : severity === 'medium' ? { width: 12, height: 12, borderRadius: 3, backgroundColor: color } : { width: 12, height: 12, borderRadius: 6, backgroundColor: color };
    return ((0, jsx_runtime_1.jsx)(react_native_1.View, { accessible: false, accessibilityElementsHidden: true, importantForAccessibility: "no-hide-descendants", style: styles.mark, children: (0, jsx_runtime_1.jsx)(react_native_1.View, { style: shape }) }));
}
/** One message of the inbox: unread dot, severity, image, title, body and time, with swipe to archive and the same actions for a screen reader. */
function InboxItem(props) {
    const { message, selection } = props;
    const { client } = (0, provider_1.useInbox)();
    const ui = (0, ui_1.useInboxUi)();
    const { theme, translator: tr, direction } = ui;
    const undo = (0, undo_1.useUndo)();
    const [imageFailed, setImageFailed] = (0, react_1.useState)(false);
    const onAction = props.onAction || ui.onAction;
    const image = imageFailed ? null : (0, safeUrl_1.safeImage)(message.imageUrl);
    const state = message.archived ? 'archived' : message.read ? 'read' : 'unread';
    const swipeable = props.swipe !== false && !selection;
    const live = (0, react_1.useRef)({ client, message, undo });
    live.current = { client, message, undo };
    const run = (0, react_1.useCallback)((action) => {
        const { client: c, message: m, undo: u } = live.current;
        if (!c)
            return Promise.resolve();
        if (action === 'markRead')
            return m.read ? c.markUnread(m.id) : c.markRead(m.id);
        if (action === 'delete')
            return c.remove(m.id);
        const job = m.archived ? c.unarchive(m.id) : c.archive(m.id);
        if (!m.archived)
            u.archived([m.id]);
        return job;
    }, []);
    const activate = () => {
        if (selection)
            return selection.onToggle();
        (0, open_1.openMessage)({ client, message, onAction });
    };
    // The swipe: a drag toward the end of the line (to the left in left-to-right text) follows the finger and archives when let go past half the row.
    const width = (0, react_1.useRef)(0);
    const x = (0, react_1.useRef)(new react_native_1.Animated.Value(0)).current;
    const sign = direction === 'rtl' ? 1 : -1;
    const settle = (0, react_1.useCallback)((to) => {
        react_native_1.Animated.spring(x, { toValue: to, useNativeDriver: true, bounciness: 0 }).start();
    }, [x]);
    const pan = (0, react_1.useMemo)(() => react_native_1.PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => swipeable && Math.abs(g.dx) > exports.SWIPE_START_PX && Math.abs(g.dx) > Math.abs(g.dy) * 2,
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_, g) => {
            const along = g.dx * sign;
            x.setValue(along > 0 ? g.dx : 0);
        },
        onPanResponderRelease: (_, g) => {
            const along = g.dx * sign;
            if (width.current > 0 && along >= width.current * exports.SWIPE_RELEASE) {
                react_native_1.Animated.timing(x, { toValue: sign * width.current, duration: 120, useNativeDriver: true }).start();
                run('archive').catch(() => settle(0));
            }
            else
                settle(0);
        },
        onPanResponderTerminate: () => settle(0),
    }), [swipeable, sign, x, run, settle]);
    (0, react_1.useEffect)(() => {
        // A row recycled for another message starts at rest.
        x.setValue(0);
    }, [message.id, x]);
    const label = [
        tr.t(state === 'unread' ? 'item.unread' : state === 'archived' ? 'item.archived' : 'item.read'),
        message.category || '',
        message.severity !== 'none' ? tr.t(`item.severity.${message.severity}`) : '',
        message.title,
        message.body,
        tr.time(message.createdAt),
    ]
        .filter(Boolean)
        .join('. ');
    const actions = [
        { name: 'archive', label: tr.t(message.archived ? 'item.menu.unarchive' : 'item.menu.archive') },
        { name: 'markRead', label: tr.t(message.read ? 'item.menu.markUnread' : 'item.menu.markRead') },
        { name: 'delete', label: tr.t('item.menu.delete') },
    ];
    const onAccessibilityAction = (event) => {
        const name = event.nativeEvent.actionName;
        if (name === 'archive' || name === 'markRead' || name === 'delete')
            run(name).catch(() => undefined);
    };
    return ((0, jsx_runtime_1.jsxs)(react_native_1.View, { style: styles.frame, testID: `esp-inbox-item-${message.id}`, onLayout: (e) => void (width.current = e.nativeEvent.layout.width), ...(swipeable ? pan.panHandlers : {}), children: [swipeable ? ((0, jsx_runtime_1.jsx)(react_native_1.View, { accessible: false, accessibilityElementsHidden: true, importantForAccessibility: "no-hide-descendants", style: [styles.reveal, { backgroundColor: theme.primary, alignItems: direction === 'rtl' ? 'flex-start' : 'flex-end' }], children: (0, jsx_runtime_1.jsx)(react_native_1.Text, { style: { color: theme.bg, fontWeight: '700', fontSize: theme['font-size'] }, children: tr.t(message.archived ? 'item.menu.unarchive' : 'item.menu.archive') }) })) : null, (0, jsx_runtime_1.jsx)(react_native_1.Animated.View, { style: { transform: [{ translateX: x }], backgroundColor: theme.bg }, children: (0, jsx_runtime_1.jsxs)(react_native_1.Pressable, { accessibilityRole: selection ? 'checkbox' : 'button', accessibilityLabel: label, accessibilityState: selection ? { checked: selection.selected } : undefined, accessibilityActions: actions, onAccessibilityAction: onAccessibilityAction, onPress: activate, style: [styles.row, { borderBottomColor: theme.border, backgroundColor: state === 'unread' ? theme.surface : theme.bg }], children: [selection ? ((0, jsx_runtime_1.jsx)(react_native_1.View, { accessible: false, style: [styles.check, { borderColor: selection.selected ? theme.primary : theme['text-muted'], backgroundColor: selection.selected ? theme.primary : 'transparent' }], children: selection.selected ? (0, jsx_runtime_1.jsx)(react_native_1.Text, { style: { color: theme.bg, fontWeight: '700', fontSize: 14 }, children: '✓' }) : null })) : ((0, jsx_runtime_1.jsx)(react_native_1.View, { style: styles.gutter, children: state === 'unread' ? (0, jsx_runtime_1.jsx)(primitives_1.UnreadDot, {}) : null })), (0, jsx_runtime_1.jsxs)(react_native_1.View, { style: styles.text, children: [(0, jsx_runtime_1.jsxs)(react_native_1.View, { style: styles.titleLine, children: [(0, jsx_runtime_1.jsx)(SeverityMark, { severity: message.severity, color: theme[`severity-${message.severity === 'none' ? 'low' : message.severity}`] }), (0, jsx_runtime_1.jsx)(react_native_1.Text, { style: [styles.title, { color: theme.text, fontSize: theme['font-size'] + 1 }], children: message.title })] }), message.body ? (0, jsx_runtime_1.jsx)(react_native_1.Text, { style: [styles.body, { color: theme.text, fontSize: theme['font-size'] }], children: message.body }) : null, (0, jsx_runtime_1.jsx)(react_native_1.Text, { style: [styles.time, { color: theme['text-muted'] }], children: tr.time(message.createdAt) })] }), image ? (0, jsx_runtime_1.jsx)(react_native_1.Image, { source: { uri: image }, accessible: false, accessibilityIgnoresInvertColors: true, style: styles.image, onError: () => setImageFailed(true) }) : null] }) })] }));
}
