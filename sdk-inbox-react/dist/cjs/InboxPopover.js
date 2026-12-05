"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InboxPopover = InboxPopover;
const jsx_runtime_1 = require("react/jsx-runtime");
const react_1 = require("react");
const InboxBell_1 = require("./InboxBell");
const InboxList_1 = require("./InboxList");
const InboxTabs_1 = require("./InboxTabs");
const tabs_1 = require("./tabs");
const provider_1 = require("./provider");
const slots_1 = require("./slots");
const undo_1 = require("./undo");
const ui_1 = require("./ui");
const useMediaQuery_1 = require("./useMediaQuery");
const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])';
const HISTORY_MARK = '__espInbox';
function visible(el) {
    return !el.hasAttribute('hidden') && el.getAttribute('aria-hidden') !== 'true';
}
/**
 * The bell with its panel. Under 640 px the panel is a full-height sheet with dialog semantics, a focus trap and safe-area padding; above it
 * is a dropdown anchored to the bell. Opening it shows the badge at zero at once and marks the visible messages seen in one request.
 */
function InboxPopover(props) {
    const { showBadge, whenUnidentified = 'hide', closeOnBack = true } = props;
    const inbox = (0, provider_1.useInbox)();
    const { client, identified, unavailable, feeds } = inbox;
    const { translator: tr } = (0, ui_1.useInboxUi)();
    const own = (0, slots_1.pickSlots)(props);
    const outer = (0, slots_1.useSlots)();
    const headerSlot = own.renderHeader || outer.renderHeader;
    const sheet = (0, useMediaQuery_1.useMediaQuery)(useMediaQuery_1.SHEET_QUERY);
    const titleId = (0, react_1.useId)();
    const panelId = (0, react_1.useId)();
    const bodyId = (0, react_1.useId)();
    const tabState = (0, tabs_1.useInboxTabs)();
    const body = (0, react_1.useRef)(null);
    const [inner, setInner] = (0, react_1.useState)(Boolean(props.defaultOpen));
    const controlled = props.open !== undefined;
    const open = controlled ? Boolean(props.open) : inner;
    const root = (0, react_1.useRef)(null);
    const panel = (0, react_1.useRef)(null);
    const bell = (0, react_1.useRef)(null);
    const pushed = (0, react_1.useRef)(false);
    const giveBack = (0, react_1.useRef)(false);
    const hidden = unavailable || (!identified && whenUnidentified === 'hide');
    // Nobody to ask for: the bell may show, inert, but there is no panel to open.
    const unreachable = hidden || !identified;
    const setOpen = (0, react_1.useCallback)((next, refocus = false) => {
        if (!controlled)
            setInner(next);
        if (props.onOpenChange)
            props.onOpenChange(next);
        // The focus moves once the panel is gone: moving it first would meet the trap of the sheet.
        if (!next && refocus)
            giveBack.current = true;
    }, [controlled, props]);
    // A bell that goes away (the inbox became unavailable, the user signed out) takes its open panel with it.
    (0, react_1.useEffect)(() => {
        if (open && unreachable)
            setOpen(false);
    }, [open, unreachable, setOpen]);
    (0, react_1.useEffect)(() => {
        if (!open && giveBack.current) {
            giveBack.current = false;
            if (bell.current)
                bell.current.focus();
        }
    }, [open]);
    // Opening: the focus goes into the panel. The badge reads zero while it is open.
    (0, react_1.useEffect)(() => {
        if (open && panel.current)
            panel.current.focus();
    }, [open]);
    // Escape closes and gives the focus back to the bell.
    (0, react_1.useEffect)(() => {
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
    (0, react_1.useEffect)(() => {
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
    (0, react_1.useEffect)(() => {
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
    const sent = (0, react_1.useRef)(new Set());
    (0, react_1.useEffect)(() => {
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
    return ((0, jsx_runtime_1.jsx)(ui_1.InboxRoot, { className: ['esp-inbox-popover', props.className].filter(Boolean).join(' '), children: (0, jsx_runtime_1.jsx)(slots_1.SlotsProvider, { slots: own, children: (0, jsx_runtime_1.jsxs)("div", { ref: root, className: "esp-inbox-anchor", children: [(0, jsx_runtime_1.jsx)(InboxBell_1.InboxBell, { ref: bell, showBadge: showBadge, whenUnidentified: whenUnidentified, expanded: open, controls: open ? panelId : undefined, hasPopup: "dialog", zeroBadge: open, onPress: unreachable ? undefined : () => setOpen(!open) }), open ? ((0, jsx_runtime_1.jsx)("div", { ref: panel, id: panelId, className: "esp-inbox-panel", role: "dialog", "aria-modal": sheet || undefined, "aria-labelledby": headerSlot ? undefined : titleId, "aria-label": headerSlot ? tr.t('panel.title') : undefined, tabIndex: -1, "data-sheet": sheet ? 'true' : 'false', onKeyDown: trap, children: (0, jsx_runtime_1.jsxs)(undo_1.UndoHost, { children: [headerSlot ? (headerSlot({ title: tr.t('panel.title'), unseen: inbox.unseen, unread: inbox.unread, canMarkAllRead: markable, markAllRead: markAll, close: () => setOpen(false, true) })) : ((0, jsx_runtime_1.jsxs)("div", { className: "esp-inbox-panel-header", children: [(0, jsx_runtime_1.jsx)("h2", { id: titleId, className: "esp-inbox-panel-title", children: tr.t('panel.title') }), (0, jsx_runtime_1.jsx)("button", { type: "button", className: "esp-inbox-header-action", "aria-disabled": !markable, onClick: markAll, children: tr.t('header.markAllRead') }), (0, jsx_runtime_1.jsx)("button", { type: "button", className: "esp-inbox-icon-button", "aria-label": tr.t('panel.close'), onClick: () => setOpen(false, true), children: (0, jsx_runtime_1.jsx)("svg", { width: "18", height: "18", viewBox: "0 0 18 18", "aria-hidden": "true", focusable: "false", children: (0, jsx_runtime_1.jsx)("path", { d: "m4 4 10 10M14 4 4 14", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", fill: "none" }) }) })] })), props.children ? null : (0, jsx_runtime_1.jsx)(InboxTabs_1.InboxTabs, { tabs: tabState.tabs, value: tabState.selected, onChange: tabState.select, controls: bodyId }), (0, jsx_runtime_1.jsx)("div", { ref: body, id: bodyId, className: "esp-inbox-panel-body", role: !props.children && tabState.show ? 'tabpanel' : undefined, "aria-labelledby": !props.children && tabState.show ? `esp-inbox-tab-${tabState.selected}` : undefined, children: props.children || (0, jsx_runtime_1.jsx)(InboxList_1.InboxList, { feed: tabState.feedId, filter: tabState.filter, tab: tabState.show ? tabState.tabs.find((x) => x.id === tabState.selected) : null, bulkFilter: tabState.bulkFilter, onAction: props.onAction, scrollParent: () => body.current }) }), props.viewAllHref || props.onViewAll ? ((0, jsx_runtime_1.jsx)("div", { className: "esp-inbox-panel-footer", children: props.viewAllHref ? ((0, jsx_runtime_1.jsx)("a", { className: "esp-inbox-footer-link", href: props.viewAllHref, onClick: props.onViewAll ? () => props.onViewAll() : undefined, children: tr.t('panel.viewAll') })) : ((0, jsx_runtime_1.jsx)("button", { type: "button", className: "esp-inbox-footer-link", onClick: props.onViewAll, children: tr.t('panel.viewAll') })) })) : null] }) })) : null] }) }) }));
}
