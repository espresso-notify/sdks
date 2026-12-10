"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ConfirmDialog = ConfirmDialog;
exports.ActionMenu = ActionMenu;
const jsx_runtime_1 = require("react/jsx-runtime");
const react_1 = require("react");
const react_native_1 = require("react-native");
const primitives_1 = require("./primitives");
const ui_1 = require("./ui");
const styles = react_native_1.StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 24 },
    card: { alignSelf: 'center', width: '100%', maxWidth: 420, borderRadius: 14, padding: 20 },
    title: { fontWeight: '700', marginBottom: 8 },
    body: { marginBottom: 16 },
    actions: { flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap' },
    button: { minHeight: primitives_1.MIN_TARGET, minWidth: primitives_1.MIN_TARGET, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', borderRadius: 10, marginStart: 8 },
    menuBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
    menu: { borderTopStartRadius: 16, borderTopEndRadius: 16, paddingTop: 8, paddingBottom: 16, alignSelf: 'center', width: '100%', maxWidth: 640 },
    menuItem: { minHeight: primitives_1.MIN_TARGET + 4, paddingHorizontal: 20, justifyContent: 'center' },
    trigger: { minWidth: primitives_1.MIN_TARGET, minHeight: primitives_1.MIN_TARGET, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
});
/** The question before a deletion that cannot be undone. Cancel comes first, the back action cancels. */
function ConfirmDialog(props) {
    const { theme, direction } = (0, ui_1.useInboxUi)();
    const size = theme['font-size'];
    return ((0, jsx_runtime_1.jsx)(react_native_1.Modal, { transparent: true, visible: true, animationType: "fade", statusBarTranslucent: true, onRequestClose: props.onCancel, children: (0, jsx_runtime_1.jsx)(react_native_1.View, { testID: "esp-inbox-confirm", style: [styles.backdrop, { direction }], accessibilityViewIsModal: true, children: (0, jsx_runtime_1.jsxs)(react_native_1.View, { accessibilityRole: "alert", style: [styles.card, { backgroundColor: theme.bg, borderColor: theme.border, borderWidth: react_native_1.StyleSheet.hairlineWidth }], children: [(0, jsx_runtime_1.jsx)(react_native_1.Text, { accessibilityRole: "header", style: [styles.title, { color: theme.text, fontSize: size + 3 }], children: props.title }), (0, jsx_runtime_1.jsx)(react_native_1.Text, { style: [styles.body, { color: theme['text-muted'], fontSize: size }], children: props.body }), (0, jsx_runtime_1.jsxs)(react_native_1.View, { style: styles.actions, children: [(0, jsx_runtime_1.jsx)(react_native_1.Pressable, { accessibilityRole: "button", accessibilityLabel: props.cancelLabel, onPress: props.onCancel, style: [styles.button, { backgroundColor: theme.surface }], children: (0, jsx_runtime_1.jsx)(react_native_1.Text, { style: { color: theme.text, fontSize: size, fontWeight: '600' }, children: props.cancelLabel }) }), (0, jsx_runtime_1.jsx)(react_native_1.Pressable, { accessibilityRole: "button", accessibilityLabel: props.confirmLabel, onPress: props.onConfirm, style: [styles.button, { backgroundColor: theme['severity-high'] }], children: (0, jsx_runtime_1.jsx)(react_native_1.Text, { style: { color: theme.bg, fontSize: size, fontWeight: '700' }, children: props.confirmLabel }) })] })] }) }) }));
}
/** A button that opens a list of actions in a sheet at the bottom: the menu of the bulk actions. */
function ActionMenu(props) {
    const { theme, direction } = (0, ui_1.useInboxUi)();
    const [open, setOpen] = (0, react_1.useState)(false);
    const size = theme['font-size'];
    return ((0, jsx_runtime_1.jsxs)(jsx_runtime_1.Fragment, { children: [(0, jsx_runtime_1.jsx)(react_native_1.Pressable, { accessibilityRole: "button", accessibilityLabel: props.label, accessibilityState: { expanded: open }, onPress: () => setOpen(true), style: styles.trigger, children: (0, jsx_runtime_1.jsx)(react_native_1.Text, { accessible: false, style: { color: theme.text, fontSize: size + 6, fontWeight: '700' }, children: props.glyph || '⋯' }) }), open ? ((0, jsx_runtime_1.jsx)(react_native_1.Modal, { transparent: true, visible: true, animationType: "fade", statusBarTranslucent: true, onRequestClose: () => setOpen(false), children: (0, jsx_runtime_1.jsx)(react_native_1.Pressable, { testID: "esp-inbox-menu-backdrop", accessible: false, style: [styles.menuBackdrop, { direction }], onPress: () => setOpen(false), children: (0, jsx_runtime_1.jsxs)(react_native_1.View, { accessibilityRole: "menu", accessibilityViewIsModal: true, accessibilityLabel: props.label, style: [styles.menu, { backgroundColor: theme.bg }], children: [props.actions.map((a) => ((0, jsx_runtime_1.jsx)(react_native_1.Pressable, { accessibilityRole: "menuitem", accessibilityLabel: a.label, onPress: () => {
                                    setOpen(false);
                                    a.onSelect();
                                }, style: styles.menuItem, children: (0, jsx_runtime_1.jsx)(react_native_1.Text, { style: { color: a.danger ? theme['severity-high'] : theme.text, fontSize: size + 1, fontWeight: '600' }, children: a.label }) }, a.key))), (0, jsx_runtime_1.jsx)(react_native_1.Pressable, { accessibilityRole: "button", accessibilityLabel: props.cancelLabel, onPress: () => setOpen(false), style: styles.menuItem, children: (0, jsx_runtime_1.jsx)(react_native_1.Text, { style: { color: theme['text-muted'], fontSize: size + 1 }, children: props.cancelLabel }) })] }) }) })) : null] }));
}
