"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InboxBell = exports.ANNOUNCE_EVERY_MS = exports.BADGE_MAX = void 0;
const jsx_runtime_1 = require("react/jsx-runtime");
const react_1 = require("react");
const provider_1 = require("./provider");
const slots_1 = require("./slots");
const ui_1 = require("./ui");
/** The most the badge writes; above it the badge says `99+`. */
exports.BADGE_MAX = 99;
/** The live region says "new notification" at most once in this time (INB-21.8). */
exports.ANNOUNCE_EVERY_MS = 5000;
function BellIcon() {
    return ((0, jsx_runtime_1.jsx)("svg", { className: "esp-inbox-bell-icon", width: "22", height: "22", viewBox: "0 0 24 24", "aria-hidden": "true", focusable: "false", children: (0, jsx_runtime_1.jsx)("path", { d: "M12 3a6 6 0 0 0-6 6v3.2c0 .6-.2 1.2-.6 1.7L4 15.6c-.5.6-.1 1.4.7 1.4h14.6c.8 0 1.2-.8.7-1.4l-1.4-1.7a2.7 2.7 0 0 1-.6-1.7V9a6 6 0 0 0-6-6Zm-2.2 15.2a2.3 2.3 0 0 0 4.4 0Z", fill: "currentColor" }) }));
}
/** Tells a screen reader about new messages, politely and not more than once every 5 seconds. */
function useAnnouncement(count, known) {
    const { translator: tr } = (0, ui_1.useInboxUi)();
    const [text, setText] = (0, react_1.useState)('');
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
            setText(tr.t('live.newMessage', n));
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
    return text;
}
/**
 * The bell: a button with the badge (unseen or unread, by the setting, `99+` above 99) and the name "Notifications, 3 unseen". It renders nothing when the
 * inbox is unavailable, and by default nothing when nobody is identified.
 */
exports.InboxBell = (0, react_1.forwardRef)(function InboxBell(props, ref) {
    const { showBadge = true, whenUnidentified = 'hide', zeroBadge = false } = props;
    const inbox = (0, provider_1.useInbox)();
    const { translator: tr } = (0, ui_1.useInboxUi)();
    const mode = inbox.badgeMode;
    // The number is known once a refresh has succeeded or the cache has one; while it is being fetched the bell shows no badge and says no "0".
    const known = inbox.status === 'ready' || inbox.badge > 0 || Object.values(inbox.feeds).some((f) => f.stale);
    const count = zeroBadge ? 0 : inbox.badge;
    const announcement = useAnnouncement(inbox.unseen, known && inbox.identified);
    const fromContext = (0, slots_1.useSlots)().renderBell;
    const slot = props.renderBell || fromContext;
    if (inbox.unavailable)
        return null;
    if (!inbox.identified && whenUnidentified === 'hide')
        return null;
    const inert = !inbox.identified;
    const counted = showBadge && known && !inert;
    const over = counted && count > exports.BADGE_MAX;
    const label = !counted
        ? tr.t('bell.label')
        : over
            ? tr.t(mode === 'unread' ? 'bell.label.unread.over' : 'bell.label.unseen.over', exports.BADGE_MAX)
            : tr.t(mode === 'unread' ? 'bell.label.unread' : 'bell.label.unseen', count);
    const region = ((0, jsx_runtime_1.jsx)("span", { className: "esp-inbox-vh", role: "status", "aria-live": "polite", children: announcement }));
    if (slot) {
        return ((0, jsx_runtime_1.jsxs)("span", { className: ['esp-inbox-bell-wrap', props.className].filter(Boolean).join(' '), children: [slot({ count, known: counted, showBadge, label, expanded: Boolean(props.expanded), controls: props.controls, inert, onPress: () => !inert && props.onPress && props.onPress(), buttonRef: ref }), region] }));
    }
    return ((0, jsx_runtime_1.jsxs)("span", { className: ['esp-inbox-bell-wrap', props.className].filter(Boolean).join(' '), children: [(0, jsx_runtime_1.jsxs)("button", { ref: ref, type: "button", className: "esp-inbox-bell", "aria-label": label, "aria-disabled": inert || undefined, "aria-haspopup": props.hasPopup, "aria-expanded": props.expanded, "aria-controls": props.controls, onClick: inert ? undefined : props.onPress, children: [(0, jsx_runtime_1.jsx)(BellIcon, {}), counted && count > 0 ? ((0, jsx_runtime_1.jsx)("span", { className: "esp-inbox-badge", "aria-hidden": "true", children: over ? `${tr.number(exports.BADGE_MAX)}+` : tr.number(count) })) : null] }), region] }));
});
