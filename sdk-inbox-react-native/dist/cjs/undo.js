"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UNDO_MS = void 0;
exports.useUndo = useUndo;
exports.UndoHost = UndoHost;
const jsx_runtime_1 = require("react/jsx-runtime");
const react_1 = require("react");
const react_native_1 = require("react-native");
const primitives_1 = require("./primitives");
const provider_1 = require("./provider");
const ui_1 = require("./ui");
/** From this system font scale the bar stacks the text over the action, so a long word is never squeezed beside it (found on a device at 200%). */
const STACK_FROM_SCALE = 1.3;
/** How long "Undo" stays after an archive (INB-22.8). */
exports.UNDO_MS = 5000;
const UndoContext = (0, react_1.createContext)({ archived() { } });
/** The "Undo" of the row and the bulk bar. Without a host above it, an archive simply shows no undo. */
function useUndo() {
    return (0, react_1.useContext)(UndoContext);
}
const styles = react_native_1.StyleSheet.create({
    host: { flex: 1 },
    bar: { position: 'absolute', start: 12, end: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingStart: 16, minHeight: primitives_1.MIN_TARGET + 8, borderRadius: 12, borderWidth: react_native_1.StyleSheet.hairlineWidth },
    text: { flexShrink: 1, paddingVertical: 8 },
    action: { minWidth: primitives_1.MIN_TARGET, minHeight: primitives_1.MIN_TARGET, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
    stacked: { flexDirection: 'column', alignItems: 'stretch', paddingEnd: 12 },
    actionStacked: { alignSelf: 'flex-end' },
    actionText: { fontWeight: '700' },
});
/**
 * Hosts the "Undo" bar: any archive below it (a row, a swipe, a bulk action) shows "Undo" for 5 seconds that unarchives the same messages.
 * A new archive replaces the pending one. The bar is announced to a screen reader and sits above the bottom safe area.
 */
function UndoHost(props) {
    const { client } = (0, provider_1.useInbox)();
    const { translator: tr, theme, insets } = (0, ui_1.useInboxUi)();
    const stacked = (0, react_native_1.useWindowDimensions)().fontScale >= STACK_FROM_SCALE;
    const [pending, setPending] = (0, react_1.useState)(null);
    const timer = (0, react_1.useRef)(null);
    const clear = (0, react_1.useCallback)(() => {
        if (timer.current)
            clearTimeout(timer.current);
        timer.current = null;
        setPending(null);
    }, []);
    const archived = (0, react_1.useCallback)((ids) => {
        if (timer.current)
            clearTimeout(timer.current);
        if (ids.length === 0)
            return clear();
        setPending(ids);
        timer.current = setTimeout(clear, exports.UNDO_MS);
        react_native_1.AccessibilityInfo.announceForAccessibility(`${tr.t('undo.archived', ids.length)}. ${tr.t('undo.action')}`);
    }, [clear, tr]);
    (0, react_1.useEffect)(() => () => {
        if (timer.current)
            clearTimeout(timer.current);
    }, []);
    const api = (0, react_1.useMemo)(() => ({ archived }), [archived]);
    const undo = () => {
        const ids = pending;
        clear();
        if (ids && client)
            client.unarchive(ids).catch(() => undefined);
    };
    return ((0, jsx_runtime_1.jsx)(UndoContext.Provider, { value: api, children: (0, jsx_runtime_1.jsxs)(react_native_1.View, { style: styles.host, children: [props.children, pending ? ((0, jsx_runtime_1.jsxs)(react_native_1.View, { testID: "esp-inbox-undo", accessibilityLiveRegion: "polite", style: [styles.bar, stacked && styles.stacked, { bottom: 8 + insets.bottom, backgroundColor: theme.text, borderColor: theme.border }], children: [(0, jsx_runtime_1.jsx)(react_native_1.Text, { style: [styles.text, { color: theme.bg, fontSize: theme['font-size'] }], children: tr.t('undo.archived', pending.length) }), (0, jsx_runtime_1.jsx)(react_native_1.Pressable, { accessibilityRole: "button", accessibilityLabel: tr.t('undo.action'), onPress: undo, hitSlop: 4, style: [styles.action, stacked && styles.actionStacked], children: (0, jsx_runtime_1.jsx)(react_native_1.Text, { style: [styles.actionText, { color: theme.bg, fontSize: theme['font-size'] }], children: tr.t('undo.action') }) })] })) : null] }) }));
}
