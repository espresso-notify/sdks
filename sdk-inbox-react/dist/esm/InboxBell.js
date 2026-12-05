import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { forwardRef, useEffect, useRef, useState } from 'react';
import { useInbox } from './provider';
import { useSlots } from './slots';
import { useInboxUi } from './ui';
/** The most the badge writes; above it the badge says `99+`. */
export const BADGE_MAX = 99;
/** The live region says "new notification" at most once in this time (INB-21.8). */
export const ANNOUNCE_EVERY_MS = 5000;
function BellIcon() {
    return (_jsx("svg", { className: "esp-inbox-bell-icon", width: "22", height: "22", viewBox: "0 0 24 24", "aria-hidden": "true", focusable: "false", children: _jsx("path", { d: "M12 3a6 6 0 0 0-6 6v3.2c0 .6-.2 1.2-.6 1.7L4 15.6c-.5.6-.1 1.4.7 1.4h14.6c.8 0 1.2-.8.7-1.4l-1.4-1.7a2.7 2.7 0 0 1-.6-1.7V9a6 6 0 0 0-6-6Zm-2.2 15.2a2.3 2.3 0 0 0 4.4 0Z", fill: "currentColor" }) }));
}
/** Tells a screen reader about new messages, politely and not more than once every 5 seconds. */
function useAnnouncement(count, known) {
    const { translator: tr } = useInboxUi();
    const [text, setText] = useState('');
    const last = useRef({ count: 0, at: 0, pending: 0, timer: null, started: false });
    useEffect(() => {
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
        const wait = Math.max(0, s.at + ANNOUNCE_EVERY_MS - Date.now());
        if (wait === 0)
            say();
        else
            s.timer = setTimeout(say, wait);
    }, [count, known, tr]);
    useEffect(() => () => {
        if (last.current.timer)
            clearTimeout(last.current.timer);
    }, []);
    return text;
}
/**
 * The bell: a button with the badge (unseen or unread, by the setting, `99+` above 99) and the name "Notifications, 3 unseen". It renders nothing when the
 * inbox is unavailable, and by default nothing when nobody is identified.
 */
export const InboxBell = forwardRef(function InboxBell(props, ref) {
    const { showBadge = true, whenUnidentified = 'hide', zeroBadge = false } = props;
    const inbox = useInbox();
    const { translator: tr } = useInboxUi();
    const mode = inbox.badgeMode;
    // The number is known once a refresh has succeeded or the cache has one; while it is being fetched the bell shows no badge and says no "0".
    const known = inbox.status === 'ready' || inbox.badge > 0 || Object.values(inbox.feeds).some((f) => f.stale);
    const count = zeroBadge ? 0 : inbox.badge;
    const announcement = useAnnouncement(inbox.unseen, known && inbox.identified);
    const fromContext = useSlots().renderBell;
    const slot = props.renderBell || fromContext;
    if (inbox.unavailable)
        return null;
    if (!inbox.identified && whenUnidentified === 'hide')
        return null;
    const inert = !inbox.identified;
    const counted = showBadge && known && !inert;
    const over = counted && count > BADGE_MAX;
    const label = !counted
        ? tr.t('bell.label')
        : over
            ? tr.t(mode === 'unread' ? 'bell.label.unread.over' : 'bell.label.unseen.over', BADGE_MAX)
            : tr.t(mode === 'unread' ? 'bell.label.unread' : 'bell.label.unseen', count);
    const region = (_jsx("span", { className: "esp-inbox-vh", role: "status", "aria-live": "polite", children: announcement }));
    if (slot) {
        return (_jsxs("span", { className: ['esp-inbox-bell-wrap', props.className].filter(Boolean).join(' '), children: [slot({ count, known: counted, showBadge, label, expanded: Boolean(props.expanded), controls: props.controls, inert, onPress: () => !inert && props.onPress && props.onPress(), buttonRef: ref }), region] }));
    }
    return (_jsxs("span", { className: ['esp-inbox-bell-wrap', props.className].filter(Boolean).join(' '), children: [_jsxs("button", { ref: ref, type: "button", className: "esp-inbox-bell", "aria-label": label, "aria-disabled": inert || undefined, "aria-haspopup": props.hasPopup, "aria-expanded": props.expanded, "aria-controls": props.controls, onClick: inert ? undefined : props.onPress, children: [_jsx(BellIcon, {}), counted && count > 0 ? (_jsx("span", { className: "esp-inbox-badge", "aria-hidden": "true", children: over ? `${tr.number(BADGE_MAX)}+` : tr.number(count) })) : null] }), region] }));
});
