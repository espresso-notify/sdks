import { jsx as _jsx } from "react/jsx-runtime";
import { StyleSheet, Text, View } from 'react-native';
import { useInboxUi } from './ui';
/** The smallest touch target, in dp, on both platforms (INB-22.4). */
export const MIN_TARGET = 44;
/** The most the badge writes; above it the badge says `99+`. */
export const BADGE_MAX = 99;
const styles = StyleSheet.create({
    // No width, no height and no line count anywhere in here: the system font scale up to 200% grows the badge instead of cutting it (INB-22.2).
    badge: { minWidth: 20, minHeight: 20, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
    badgeText: { fontSize: 12, lineHeight: 16, fontWeight: '700', textAlign: 'center', includeFontPadding: false },
    dot: { width: 10, height: 10, borderRadius: 5 },
});
/** The counter on the bell and on the tabs. The accessible name of the control carries the number, so the badge itself is hidden from a screen reader. */
export function Badge(props) {
    var _a;
    const { theme, translator: tr } = useInboxUi();
    const max = (_a = props.max) !== null && _a !== void 0 ? _a : BADGE_MAX;
    return (_jsx(View, { testID: props.testID, accessible: false, accessibilityElementsHidden: true, importantForAccessibility: "no-hide-descendants", style: [styles.badge, { backgroundColor: theme['counter-bg'] }, props.style], children: _jsx(Text, { maxFontSizeMultiplier: props.maxFontSizeMultiplier, style: [styles.badgeText, { color: theme['counter-text'] }, props.textStyle], children: props.count > max ? `${tr.number(max)}+` : tr.number(props.count) }) }));
}
/** The mark of an unread message. It is decoration: the row's label says "unread". */
export function UnreadDot(props) {
    const { theme } = useInboxUi();
    return _jsx(View, { accessible: false, accessibilityElementsHidden: true, importantForAccessibility: "no-hide-descendants", style: [styles.dot, { backgroundColor: theme['unread-dot'] }, props.style] });
}
