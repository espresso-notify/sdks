import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { InboxBell } from './InboxBell';
import { InboxList } from './InboxList';
import { InboxTabs } from './InboxTabs';
import { useInboxTabs } from './tabs';
import { useInbox } from './provider';
import { SlotsProvider, pickSlots, useSlots } from './slots';
import { UndoHost } from './undo';
import { InboxRoot, useInboxUi } from './ui';
import { SHEET_QUERY, useMediaQuery } from './useMediaQuery';
const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])';
const HISTORY_MARK = '__espInbox';
function visible(el) {
    return !el.hasAttribute('hidden') && el.getAttribute('aria-hidden') !== 'true';
}
/**
 * The bell with its panel. Under 640 px the panel is a full-height sheet with dialog semantics, a focus trap and safe-area padding; above it
 * is a dropdown anchored to the bell. Opening it shows the badge at zero at once and marks the visible messages seen in one request.
 */
export function InboxPopover(props) {
    const { showBadge, whenUnidentified = 'hide', closeOnBack = true } = props;
    const inbox = useInbox();
    const { client, identified, unavailable, feeds } = inbox;
    const { translator: tr } = useInboxUi();
    const own = pickSlots(props);
    const outer = useSlots();
    const headerSlot = own.renderHeader || outer.renderHeader;
    const sheet = useMediaQuery(SHEET_QUERY);
    const titleId = useId();
    const panelId = useId();
    const bodyId = useId();
    const tabState = useInboxTabs();
    const body = useRef(null);
    const [inner, setInner] = useState(Boolean(props.defaultOpen));
    const controlled = props.open !== undefined;
    const open = controlled ? Boolean(props.open) : inner;
    const root = useRef(null);
    const panel = useRef(null);
    const bell = useRef(null);
    const pushed = useRef(false);
    const giveBack = useRef(false);
    const hidden = unavailable || (!identified && whenUnidentified === 'hide');
    // Nobody to ask for: the bell may show, inert, but there is no panel to open.
    const unreachable = hidden || !identified;
    const setOpen = useCallback((next, refocus = false) => {
        if (!controlled)
            setInner(next);
        if (props.onOpenChange)
            props.onOpenChange(next);
        // The focus moves once the panel is gone: moving it first would meet the trap of the sheet.
        if (!next && refocus)
            giveBack.current = true;
    }, [controlled, props]);
    // A bell that goes away (the inbox became unavailable, the user signed out) takes its open panel with it.
    useEffect(() => {
        if (open && unreachable)
            setOpen(false);
    }, [open, unreachable, setOpen]);
    useEffect(() => {
        if (!open && giveBack.current) {
            giveBack.current = false;
            if (bell.current)
                bell.current.focus();
        }
    }, [open]);
    // Opening: the focus goes into the panel. The badge reads zero while it is open.
    useEffect(() => {
        if (open && panel.current)
            panel.current.focus();
    }, [open]);
    // Escape closes and gives the focus back to the bell.
    useEffect(() => {
        if (!open)
            return undefined;
        const key = (event) => {
            if (event.key === 'Escape') {
                event.stopPropagation();
                setOpen(false, true);
            }
        };
        document.addEventListener('keydown', key);
        return () => document.removeEventListener('keydown', key);
    }, [open, setOpen]);
    // The dropdown closes on a press outside; the sheet covers the page, so there is no outside.
    useEffect(() => {
        if (!open || sheet)
            return undefined;
        const down = (event) => {
            if (root.current && !root.current.contains(event.target))
                setOpen(false);
        };
        document.addEventListener('pointerdown', down);
        return () => document.removeEventListener('pointerdown', down);
    }, [open, sheet, setOpen]);
    // Sheet: the page behind does not scroll, the focus cannot leave, and the back action of the browser closes it.
    useEffect(() => {
        if (!open || !sheet)
            return undefined;
        const previous = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const focusin = (event) => {
            if (panel.current && !panel.current.contains(event.target)) {
                const first = panel.current.querySelector(FOCUSABLE);
                (first || panel.current).focus();
            }
        };
        document.addEventListener('focusin', focusin);
        let popstate = null;
        if (closeOnBack && typeof history !== 'undefined') {
            history.pushState({ [HISTORY_MARK]: true }, '');
            pushed.current = true;
            popstate = () => {
                pushed.current = false;
                setOpen(false, true);
            };
            window.addEventListener('popstate', popstate);
        }
        return () => {
            document.body.style.overflow = previous;
            document.removeEventListener('focusin', focusin);
            if (popstate)
                window.removeEventListener('popstate', popstate);
            // Closed by something other than the back action: take our entry out of the history.
            if (pushed.current && history.state && history.state[HISTORY_MARK])
                history.back();
            pushed.current = false;
        };
    }, [open, sheet, closeOnBack, setOpen]);
    // The messages in view are marked seen. The core sends the ones asked for within 250 ms as one request.
    const sent = useRef(new Set());
    useEffect(() => {
        if (!open) {
            sent.current = new Set();
            return;
        }
        const fresh = ((feeds[tabState.feedId] && feeds[tabState.feedId].items) || []).filter((m) => !m.seen && !sent.current.has(m.id)).map((m) => m.id);
        if (fresh.length && client) {
            fresh.forEach((id) => sent.current.add(id));
            client.markSeen(fresh).catch(() => undefined);
        }
    }, [open, feeds, client, tabState.feedId]);
    const trap = (event) => {
        if (!sheet || event.key !== 'Tab' || !panel.current)
            return;
        const items = Array.from(panel.current.querySelectorAll(FOCUSABLE)).filter(visible);
        if (items.length === 0) {
            event.preventDefault();
            return;
        }
        const first = items[0];
        const last = items[items.length - 1];
        const active = document.activeElement;
        if (event.shiftKey && (active === first || active === panel.current)) {
            event.preventDefault();
            last.focus();
        }
        else if (!event.shiftKey && active === last) {
            event.preventDefault();
            first.focus();
        }
    };
    if (hidden)
        return null;
    const items = (feeds[tabState.feedId] && feeds[tabState.feedId].items) || [];
    // Nothing to mark while loading, after a failure with no cache, or when the list is empty.
    const markable = items.length > 0;
    const markAll = () => {
        if (!markable || !client)
            return;
        client.markAllRead(tabState.bulkFilter).catch(() => undefined);
    };
    return (_jsx(InboxRoot, { className: ['esp-inbox-popover', props.className].filter(Boolean).join(' '), children: _jsx(SlotsProvider, { slots: own, children: _jsxs("div", { ref: root, className: "esp-inbox-anchor", children: [_jsx(InboxBell, { ref: bell, showBadge: showBadge, whenUnidentified: whenUnidentified, expanded: open, controls: open ? panelId : undefined, hasPopup: "dialog", zeroBadge: open, onPress: unreachable ? undefined : () => setOpen(!open) }), open ? (_jsx("div", { ref: panel, id: panelId, className: "esp-inbox-panel", role: "dialog", "aria-modal": sheet || undefined, "aria-labelledby": headerSlot ? undefined : titleId, "aria-label": headerSlot ? tr.t('panel.title') : undefined, tabIndex: -1, "data-sheet": sheet ? 'true' : 'false', onKeyDown: trap, children: _jsxs(UndoHost, { children: [headerSlot ? (headerSlot({ title: tr.t('panel.title'), unseen: inbox.unseen, unread: inbox.unread, canMarkAllRead: markable, markAllRead: markAll, close: () => setOpen(false, true) })) : (_jsxs("div", { className: "esp-inbox-panel-header", children: [_jsx("h2", { id: titleId, className: "esp-inbox-panel-title", children: tr.t('panel.title') }), _jsx("button", { type: "button", className: "esp-inbox-header-action", "aria-disabled": !markable, onClick: markAll, children: tr.t('header.markAllRead') }), _jsx("button", { type: "button", className: "esp-inbox-icon-button", "aria-label": tr.t('panel.close'), onClick: () => setOpen(false, true), children: _jsx("svg", { width: "18", height: "18", viewBox: "0 0 18 18", "aria-hidden": "true", focusable: "false", children: _jsx("path", { d: "m4 4 10 10M14 4 4 14", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", fill: "none" }) }) })] })), props.children ? null : _jsx(InboxTabs, { tabs: tabState.tabs, value: tabState.selected, onChange: tabState.select, controls: bodyId }), _jsx("div", { ref: body, id: bodyId, className: "esp-inbox-panel-body", role: !props.children && tabState.show ? 'tabpanel' : undefined, "aria-labelledby": !props.children && tabState.show ? `esp-inbox-tab-${tabState.selected}` : undefined, children: props.children || _jsx(InboxList, { feed: tabState.feedId, filter: tabState.filter, tab: tabState.show ? tabState.tabs.find((x) => x.id === tabState.selected) : null, bulkFilter: tabState.bulkFilter, onAction: props.onAction, scrollParent: () => body.current }) }), props.viewAllHref || props.onViewAll ? (_jsx("div", { className: "esp-inbox-panel-footer", children: props.viewAllHref ? (_jsx("a", { className: "esp-inbox-footer-link", href: props.viewAllHref, onClick: props.onViewAll ? () => props.onViewAll() : undefined, children: tr.t('panel.viewAll') })) : (_jsx("button", { type: "button", className: "esp-inbox-footer-link", onClick: props.onViewAll, children: tr.t('panel.viewAll') })) })) : null] }) })) : null] }) }) }));
}
