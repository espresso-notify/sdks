import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { MIN_TARGET } from './primitives';
import { useInboxUi } from './ui';
const styles = StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 24 },
    card: { alignSelf: 'center', width: '100%', maxWidth: 420, borderRadius: 14, padding: 20 },
    title: { fontWeight: '700', marginBottom: 8 },
    body: { marginBottom: 16 },
    actions: { flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap' },
    button: { minHeight: MIN_TARGET, minWidth: MIN_TARGET, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', borderRadius: 10, marginStart: 8 },
    menuBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
    menu: { borderTopStartRadius: 16, borderTopEndRadius: 16, paddingTop: 8, paddingBottom: 16, alignSelf: 'center', width: '100%', maxWidth: 640 },
    menuItem: { minHeight: MIN_TARGET + 4, paddingHorizontal: 20, justifyContent: 'center' },
    trigger: { minWidth: MIN_TARGET, minHeight: MIN_TARGET, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
});
/** The question before a deletion that cannot be undone. Cancel comes first, the back action cancels. */
export function ConfirmDialog(props) {
    const { theme, direction } = useInboxUi();
    const size = theme['font-size'];
    return (_jsx(Modal, { transparent: true, visible: true, animationType: "fade", statusBarTranslucent: true, onRequestClose: props.onCancel, children: _jsx(View, { testID: "esp-inbox-confirm", style: [styles.backdrop, { direction }], accessibilityViewIsModal: true, children: _jsxs(View, { accessibilityRole: "alert", style: [styles.card, { backgroundColor: theme.bg, borderColor: theme.border, borderWidth: StyleSheet.hairlineWidth }], children: [_jsx(Text, { accessibilityRole: "header", style: [styles.title, { color: theme.text, fontSize: size + 3 }], children: props.title }), _jsx(Text, { style: [styles.body, { color: theme['text-muted'], fontSize: size }], children: props.body }), _jsxs(View, { style: styles.actions, children: [_jsx(Pressable, { accessibilityRole: "button", accessibilityLabel: props.cancelLabel, onPress: props.onCancel, style: [styles.button, { backgroundColor: theme.surface }], children: _jsx(Text, { style: { color: theme.text, fontSize: size, fontWeight: '600' }, children: props.cancelLabel }) }), _jsx(Pressable, { accessibilityRole: "button", accessibilityLabel: props.confirmLabel, onPress: props.onConfirm, style: [styles.button, { backgroundColor: theme['severity-high'] }], children: _jsx(Text, { style: { color: theme.bg, fontSize: size, fontWeight: '700' }, children: props.confirmLabel }) })] })] }) }) }));
}
/** A button that opens a list of actions in a sheet at the bottom: the menu of the bulk actions. */
export function ActionMenu(props) {
    const { theme, direction } = useInboxUi();
    const [open, setOpen] = useState(false);
    const size = theme['font-size'];
    return (_jsxs(_Fragment, { children: [_jsx(Pressable, { accessibilityRole: "button", accessibilityLabel: props.label, accessibilityState: { expanded: open }, onPress: () => setOpen(true), style: styles.trigger, children: _jsx(Text, { accessible: false, style: { color: theme.text, fontSize: size + 6, fontWeight: '700' }, children: props.glyph || '⋯' }) }), open ? (_jsx(Modal, { transparent: true, visible: true, animationType: "fade", statusBarTranslucent: true, onRequestClose: () => setOpen(false), children: _jsx(Pressable, { testID: "esp-inbox-menu-backdrop", accessible: false, style: [styles.menuBackdrop, { direction }], onPress: () => setOpen(false), children: _jsxs(View, { accessibilityRole: "menu", accessibilityViewIsModal: true, accessibilityLabel: props.label, style: [styles.menu, { backgroundColor: theme.bg }], children: [props.actions.map((a) => (_jsx(Pressable, { accessibilityRole: "menuitem", accessibilityLabel: a.label, onPress: () => {
                                    setOpen(false);
                                    a.onSelect();
                                }, style: styles.menuItem, children: _jsx(Text, { style: { color: a.danger ? theme['severity-high'] : theme.text, fontSize: size + 1, fontWeight: '600' }, children: a.label }) }, a.key))), _jsx(Pressable, { accessibilityRole: "button", accessibilityLabel: props.cancelLabel, onPress: () => setOpen(false), style: styles.menuItem, children: _jsx(Text, { style: { color: theme['text-muted'], fontSize: size + 1 }, children: props.cancelLabel }) })] }) }) })) : null] }));
}
