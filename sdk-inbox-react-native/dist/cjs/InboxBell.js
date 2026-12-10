"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ANNOUNCE_EVERY_MS = exports.BADGE_MAX = void 0;
exports.InboxBell = InboxBell;
const jsx_runtime_1 = require("react/jsx-runtime");
const react_1 = require("react");
const react_native_1 = require("react-native");
const primitives_1 = require("./primitives");
const provider_1 = require("./provider");
const slots_1 = require("./slots");
const ui_1 = require("./ui");
var primitives_2 = require("./primitives");
Object.defineProperty(exports, "BADGE_MAX", { enumerable: true, get: function () { return primitives_2.BADGE_MAX; } });
/** The screen reader says "new notification" at most once in this time. */
exports.ANNOUNCE_EVERY_MS = 5000;
/** The most the badge text on the bell scales with the system font; past it the badge would cover the bell (the sheet and the rows keep scaling to 200%). */
const BADGE_FONT_CAP = 1.5;
const styles = react_native_1.StyleSheet.create({
    button: { minWidth: primitives_1.MIN_TARGET, minHeight: primitives_1.MIN_TARGET, alignItems: 'center', justifyContent: 'center' },
    icon: { width: 22, height: 22, alignItems: 'center', justifyContent: 'flex-end' },
    dome: { width: 14, height: 13, borderTopStartRadius: 7, borderTopEndRadius: 7 },
    rim: { width: 20, height: 3, borderRadius: 1.5 },
    clapper: { width: 6, height: 3, borderBottomStartRadius: 3, borderBottomEndRadius: 3, marginTop: 1 },
    // The badge sits on the top end corner, past the edge of the button, so a large number grows up and out and the bell glyph stays visible; its text scales
    // up to 1.5x only. It sits in a roomy, touch-transparent holder instead of being absolute itself: an absolute child is measured against the 44 dp button, so at a
    // 200% font scale the digits wrapped one per line. The holder is wide, the badge inside keeps its own minimum size and grows with the number.
    badgeHolder: { position: 'absolute', top: -10, end: -10, width: 160, alignItems: 'flex-end' },
});
function BellIcon(props) {
    return ((0, jsx_runtime_1.jsxs)(react_native_1.View, { accessible: false, accessibilityElementsHidden: true, importantForAccessibility: "no-hide-descendants", style: styles.icon, children: [(0, jsx_runtime_1.jsx)(react_native_1.View, { style: [styles.dome, { backgroundColor: props.color }] }), (0, jsx_runtime_1.jsx)(react_native_1.View, { style: [styles.rim, { backgroundColor: props.color }] }), (0, jsx_runtime_1.jsx)(react_native_1.View, { style: [styles.clapper, { backgroundColor: props.color }] })] }));
}
/** Tells a screen reader about new messages, politely and not more than once every 5 seconds. */
function useAnnouncement(count, known) {
    const { translator: tr } = (0, ui_1.useInboxUi)();
    const last = (0, react_1.useRef)({ count: 0, at: 0, pending: 0, timer: null, started: false });
    (0, react_1.useEffect)(() => {
        const s = last.current;
        if (!known)
            return;
        if (!s.started) {
            // The first number is what was already there, not news.
            s.started = true;
            s.count = count;
            return;
        }
        const gained = count - s.count;
        s.count = count;
        if (gained <= 0)
            return;
        s.pending += gained;
        const say = () => {
            s.timer = null;
            s.at = Date.now();
            const n = s.pending;
            s.pending = 0;
            react_native_1.AccessibilityInfo.announceForAccessibility(tr.t('live.newMessage', n));
        };
        if (s.timer)
            return;
        const wait = Math.max(0, s.at + exports.ANNOUNCE_EVERY_MS - Date.now());
        if (wait === 0)
            say();
        else
            s.timer = setTimeout(say, wait);
    }, [count, known, tr]);
    (0, react_1.useEffect)(() => () => {
        if (last.current.timer)
            clearTimeout(last.current.timer);
    }, []);
}
/**
 * The bell: a 44 dp button with the badge (unseen or unread, by the setting, `99+` above 99) and the name "Notifications, 3 unseen". It renders nothing when
 * the inbox is unavailable, and by default nothing when nobody is identified.
 */
function InboxBell(props) {
    const { showBadge = true, whenUnidentified = 'hide', zeroBadge = false } = props;
    const inbox = (0, provider_1.useInbox)();
    const { translator: tr, theme } = (0, ui_1.useInboxUi)();
    const mode = inbox.badgeMode;
    // The number is known once a refresh has succeeded or the cache has one; while it is being fetched the bell shows no badge and says no "0".
    const known = inbox.status === 'ready' || inbox.badge > 0 || Object.values(inbox.feeds).some((f) => f.stale);
    const count = zeroBadge ? 0 : inbox.badge;
    useAnnouncement(inbox.unseen, known && inbox.identified);
    const fromContext = (0, slots_1.useSlots)().renderBell;
    const slot = props.renderBell || fromContext;
    if (inbox.unavailable)
        return null;
    if (!inbox.identified && whenUnidentified === 'hide')
        return null;
    const inert = !inbox.identified;
    const counted = showBadge && known && !inert;
    const over = counted && count > primitives_1.BADGE_MAX;
    const label = !counted ? tr.t('bell.label') : over ? tr.t(mode === 'unread' ? 'bell.label.unread.over' : 'bell.label.unseen.over', primitives_1.BADGE_MAX) : tr.t(mode === 'unread' ? 'bell.label.unread' : 'bell.label.unseen', count);
    if (slot)
        return (0, jsx_runtime_1.jsx)(jsx_runtime_1.Fragment, { children: slot({ count, known: counted, showBadge, label, expanded: Boolean(props.expanded), inert, onPress: () => !inert && props.onPress && props.onPress() }) });
    return ((0, jsx_runtime_1.jsxs)(react_native_1.Pressable, { testID: props.testID, accessibilityRole: "button", accessibilityLabel: label, accessibilityState: { disabled: inert, expanded: props.expanded }, disabled: inert, onPress: props.onPress, hitSlop: 4, style: [styles.button, props.style], children: [(0, jsx_runtime_1.jsx)(BellIcon, { color: theme.text }), counted && count > 0 ? ((0, jsx_runtime_1.jsx)(react_native_1.View, { pointerEvents: "none", testID: "esp-inbox-bell-badge-holder", style: styles.badgeHolder, children: (0, jsx_runtime_1.jsx)(primitives_1.Badge, { testID: "esp-inbox-bell-badge", count: count, maxFontSizeMultiplier: BADGE_FONT_CAP }) })) : null] }));
}
