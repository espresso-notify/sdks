"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NEAR_END_PX = void 0;
exports.InboxList = InboxList;
const jsx_runtime_1 = require("react/jsx-runtime");
const react_1 = require("react");
const ActionMenu_1 = require("./ActionMenu");
const ConfirmDialog_1 = require("./ConfirmDialog");
const InboxItem_1 = require("./InboxItem");
const open_1 = require("./open");
const provider_1 = require("./provider");
const slots_1 = require("./slots");
const tabs_1 = require("./tabs");
const undo_1 = require("./undo");
const ui_1 = require("./ui");
const virtual_1 = require("./virtual");
/** The next page is asked for when the end of the list is this close to the end of the screen. */
exports.NEAR_END_PX = 320;
const FAILURE_MS = 4000;
const SKELETON_ROWS = 3;
const noop = () => undefined;
function findScrollParent(el) {
    for (let node = el && el.parentElement; node; node = node.parentElement) {
        const overflow = getComputedStyle(node).overflowY;
        if (overflow === 'auto' || overflow === 'scroll' || overflow === 'overlay')
            return node;
    }
    return window;
}
/**
 * The messages of one feed: infinite scroll with a "Load more" button as the accessible alternative, windowing above 100 rows, and, on the full
 * page, the bar of bulk actions with the selection mode.
 */
function InboxList(props) {
    const { feed: feedId = tabs_1.ALL_FEED, filter, bulkFilter, bulkActions = false } = props;
    const inbox = (0, provider_1.useInbox)();
    const { client, feeds, identified, unavailable } = inbox;
    const ui = (0, ui_1.useInboxUi)();
    const tr = ui.translator;
    const undo = (0, undo_1.useUndo)();
    const outer = (0, slots_1.useSlots)();
    const own = (0, slots_1.pickSlots)(props);
    const slots = { ...outer, ...own };
    const feed = feeds[feedId];
    const items = (0, react_1.useMemo)(() => (feed ? feed.items : []), [feed]);
    const hasMore = Boolean(feed && feed.hasMore);
    const status = feed ? feed.status : 'idle';
    const wrap = (0, react_1.useRef)(null);
    const generatedId = (0, react_1.useId)();
    const listId = props.id || generatedId;
    // A feed the core does not know yet (a tab opened for the first time) is created and filled.
    const missing = !feed;
    (0, react_1.useEffect)(() => {
        if (client && identified && missing)
            client.refresh(feedId, filter).catch(noop);
    }, [client, identified, missing, feedId, filter]);
    // Windowing.
    const virtual = items.length > virtual_1.VIRTUAL_THRESHOLD;
    const heights = (0, react_1.useRef)(new Map());
    const [, setMeasured] = (0, react_1.useState)(0);
    const [view, setView] = (0, react_1.useState)({ top: 0, viewport: 0 });
    const parent = (0, react_1.useCallback)(() => (props.scrollParent && props.scrollParent()) || findScrollParent(wrap.current), [props]);
    const measureView = (0, react_1.useCallback)(() => {
        const box = wrap.current;
        if (!box)
            return;
        const p = parent();
        const list = box.getBoundingClientRect();
        const isWindow = p === window;
        const parentTop = isWindow ? 0 : p.getBoundingClientRect().top;
        const viewport = isWindow ? window.innerHeight : p.clientHeight;
        setView((old) => {
            const top = Math.max(0, parentTop - list.top);
            return Math.abs(old.top - top) < 1 && old.viewport === viewport ? old : { top, viewport };
        });
    }, [parent]);
    const range = (0, react_1.useMemo)(() => (virtual ? (0, virtual_1.computeWindow)({ count: items.length, heightOf: (i) => heights.current.get(items[i].id) || virtual_1.ROW_ESTIMATE, scrollTop: view.top, viewport: view.viewport }) : null), 
    // `heights` is a ref: the measured counter below is what tells that it changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [virtual, items, view]);
    const shown = range ? items.slice(range.start, range.end) : items;
    (0, react_1.useLayoutEffect)(() => {
        if (!virtual || !wrap.current)
            return;
        let changed = false;
        wrap.current.querySelectorAll('li[data-id]').forEach((li) => {
            const h = li.getBoundingClientRect().height;
            const id = li.getAttribute('data-id');
            if (h > 0 && Math.abs((heights.current.get(id) || 0) - h) > 0.5) {
                heights.current.set(id, h);
                changed = true;
            }
        });
        if (changed)
            setMeasured((n) => n + 1);
    });
    // The next page: asked when the end of the list is near the end of the screen, and again if the page it brought still leaves room.
    const nearEnd = (0, react_1.useCallback)(() => {
        const box = wrap.current;
        if (!box || !client || !hasMore || status !== 'ready')
            return;
        const p = parent();
        const bottom = p === window ? window.innerHeight : p.getBoundingClientRect().bottom;
        if (box.getBoundingClientRect().bottom - bottom < exports.NEAR_END_PX)
            client.loadMore(feedId).catch(noop);
    }, [client, hasMore, status, parent, feedId]);
    (0, react_1.useEffect)(() => {
        const p = parent();
        const onMove = () => {
            if (virtual)
                measureView();
            nearEnd();
        };
        onMove();
        p.addEventListener('scroll', onMove, { passive: true });
        window.addEventListener('resize', onMove);
        return () => {
            p.removeEventListener('scroll', onMove);
            window.removeEventListener('resize', onMove);
        };
    }, [parent, virtual, measureView, nearEnd, items.length]);
    // Selection and bulk actions.
    const [selecting, setSelecting] = (0, react_1.useState)(false);
    const [selected, setSelected] = (0, react_1.useState)(new Set());
    const [busy, setBusy] = (0, react_1.useState)(false);
    const [failed, setFailed] = (0, react_1.useState)(false);
    const [confirm, setConfirm] = (0, react_1.useState)(null);
    (0, react_1.useEffect)(() => {
        // A row that left the list (deleted, archived, expired) leaves the selection.
        setSelected((old) => {
            const ids = new Set(items.map((m) => m.id));
            const next = new Set(Array.from(old).filter((id) => ids.has(id)));
            return next.size === old.size ? old : next;
        });
    }, [items]);
    (0, react_1.useEffect)(() => {
        if (!failed)
            return undefined;
        const timer = setTimeout(() => setFailed(false), FAILURE_MS);
        return () => clearTimeout(timer);
    }, [failed]);
    const run = (job, after) => {
        setBusy(true);
        setFailed(false);
        job().then((result) => {
            setBusy(false);
            if (after)
                after(result);
        }, () => {
            setBusy(false);
            setFailed(true);
        });
    };
    const leaveSelection = () => {
        setSelecting(false);
        setSelected(new Set());
    };
    const toggle = (id) => setSelected((old) => {
        const next = new Set(old);
        if (next.has(id))
            next.delete(id);
        else
            next.add(id);
        return next;
    });
    const ids = Array.from(selected);
    const markAll = () => {
        if (client && items.length)
            run(() => client.markAllRead(bulkFilter));
    };
    const archiveRead = () => {
        if (!client)
            return;
        // "Undo" restores every message the call archived, as the API lists them, and not only the ones this list has loaded (INB-21.12).
        run(() => client.archiveRead(bulkFilter), (archived) => undo.archived(archived));
    };
    const doDelete = (what) => {
        if (!client)
            return;
        if (what.kind === 'all')
            run(() => client.removeAll({ confirm: true, filter: bulkFilter }));
        else
            run(() => client.remove(what.ids), leaveSelection);
    };
    const deleteSelected = () => {
        if (ids.length === 0)
            return;
        // One message is deleted at once; two or more ask what "delete all" asks (INB-21.11).
        if (ids.length >= 2)
            setConfirm({ kind: 'selected', ids });
        else
            doDelete({ kind: 'selected', ids });
    };
    const loadMore = () => {
        if (client)
            client.loadMore(feedId).catch(noop);
    };
    // What the list says when it has nothing to show, or something to tell about what it shows.
    const code = inbox.error;
    const offline = code === 'network_error';
    const blocked = code === 'origin_not_allowed';
    const failedLoad = status === 'error' || Boolean(code);
    const empty = items.length === 0;
    const showLoading = identified && empty && !failedLoad && status !== 'ready';
    const showError = identified && empty && failedLoad && status !== 'loading';
    const showEmpty = identified && empty && status === 'ready' && !failedLoad;
    const notice = identified && !empty && (failedLoad || (feed && feed.stale));
    const retry = () => {
        if (client)
            client.refresh(feedId, filter).catch(noop);
    };
    const errorContext = { code, offline, blocked, hasItems: !empty, retry };
    const tabForEmpty = props.tab || null;
    const defaultRow = (m, i, bare) => ((0, jsx_runtime_1.jsx)(InboxItem_1.InboxItem, { bare: bare, message: m, onAction: props.onAction, selection: selecting ? { selected: selected.has(m.id), onToggle: () => toggle(m.id) } : undefined, position: virtual ? { index: (range ? range.start : 0) + i, size: items.length } : undefined }, m.id));
    const itemContext = (m, i) => {
        const onAction = props.onAction;
        const call = (job) => void (job && job.catch(noop));
        return {
            message: m,
            position: virtual ? { index: (range ? range.start : 0) + i, size: items.length } : undefined,
            selecting,
            selected: selected.has(m.id),
            toggleSelected: () => toggle(m.id),
            actions: {
                markRead: () => call(client ? client.markRead(m.id) : undefined),
                markUnread: () => call(client ? client.markUnread(m.id) : undefined),
                archive: () => {
                    call(client ? client.archive(m.id) : undefined);
                    undo.archived([m.id]);
                },
                unarchive: () => call(client ? client.unarchive(m.id) : undefined),
                remove: () => call(client ? client.remove(m.id) : undefined),
            },
            open: () => (0, open_1.openMessage)({ client, message: m, onAction: onAction || ui.onAction, navigate: ui.navigate }),
            renderDefault: () => defaultRow(m, i, true),
        };
    };
    if (unavailable)
        return null;
    return ((0, jsx_runtime_1.jsx)(slots_1.SlotsProvider, { slots: own, children: (0, jsx_runtime_1.jsxs)("div", { ref: wrap, className: ['esp-inbox-list-wrap', props.className].filter(Boolean).join(' '), children: [bulkActions ? ((0, jsx_runtime_1.jsxs)("div", { className: "esp-inbox-bulk", role: "toolbar", "aria-label": tr.t('header.moreActions'), "aria-busy": busy, children: [selecting ? ((0, jsx_runtime_1.jsxs)(jsx_runtime_1.Fragment, { children: [(0, jsx_runtime_1.jsx)("span", { className: "esp-inbox-bulk-count", role: "status", children: tr.t('header.selected', ids.length) }), (0, jsx_runtime_1.jsx)("button", { type: "button", className: "esp-inbox-header-action", "aria-disabled": ids.length === 0, onClick: () => ids.length && client && run(() => client.markRead(ids), leaveSelection), children: tr.t('header.markRead') }), (0, jsx_runtime_1.jsx)("button", { type: "button", className: "esp-inbox-header-action", "aria-disabled": ids.length === 0, onClick: () => {
                                        if (!ids.length || !client)
                                            return;
                                        run(() => client.archive(ids), () => {
                                            undo.archived(ids);
                                            leaveSelection();
                                        });
                                    }, children: tr.t('item.menu.archive') }), (0, jsx_runtime_1.jsx)("button", { type: "button", className: "esp-inbox-header-action esp-inbox-header-action-danger", "aria-disabled": ids.length === 0, onClick: deleteSelected, children: tr.t('item.menu.delete') }), (0, jsx_runtime_1.jsx)("button", { type: "button", className: "esp-inbox-header-action", onClick: leaveSelection, children: tr.t('header.cancelSelect') })] })) : ((0, jsx_runtime_1.jsxs)(jsx_runtime_1.Fragment, { children: [(0, jsx_runtime_1.jsx)("button", { type: "button", className: "esp-inbox-header-action", "aria-disabled": items.length === 0, onClick: markAll, children: tr.t('header.markAllRead') }), (0, jsx_runtime_1.jsx)("button", { type: "button", className: "esp-inbox-header-action", "aria-disabled": items.length === 0, onClick: () => items.length && setSelecting(true), children: tr.t('header.select') }), (0, jsx_runtime_1.jsx)(ActionMenu_1.ActionMenu, { label: tr.t('header.moreActions'), actions: [
                                        { key: 'archiveRead', label: tr.t('header.archiveRead'), onSelect: archiveRead },
                                        { key: 'deleteAll', label: tr.t('header.deleteAll'), danger: true, onSelect: () => items.length && setConfirm({ kind: 'all' }) },
                                    ] })] })), busy ? ((0, jsx_runtime_1.jsx)("span", { className: "esp-inbox-bulk-state", role: "status", children: tr.t('bulk.working') })) : null, failed ? ((0, jsx_runtime_1.jsx)("span", { className: "esp-inbox-bulk-state esp-inbox-bulk-failed", role: "alert", children: tr.t('bulk.failed') })) : null] })) : null, !identified ? ((0, jsx_runtime_1.jsx)("p", { className: "esp-inbox-state", role: "status", children: tr.t('list.unidentified') })) : null, showLoading ? (slots.renderLoading ? (slots.renderLoading({ rows: SKELETON_ROWS })) : ((0, jsx_runtime_1.jsx)("div", { className: "esp-inbox-skeleton", role: "status", "aria-label": tr.t('list.loading'), children: Array.from({ length: SKELETON_ROWS }, (_, i) => ((0, jsx_runtime_1.jsxs)("div", { className: "esp-inbox-skeleton-row", "aria-hidden": "true", children: [(0, jsx_runtime_1.jsx)("span", { className: "esp-inbox-skeleton-dot" }), (0, jsx_runtime_1.jsxs)("span", { className: "esp-inbox-skeleton-lines", children: [(0, jsx_runtime_1.jsx)("span", { className: "esp-inbox-skeleton-line esp-inbox-skeleton-line-wide" }), (0, jsx_runtime_1.jsx)("span", { className: "esp-inbox-skeleton-line" })] })] }, i))) }))) : null, showError ? (slots.renderError ? (slots.renderError(errorContext)) : ((0, jsx_runtime_1.jsxs)("div", { className: "esp-inbox-state esp-inbox-state-error", role: "alert", children: [(0, jsx_runtime_1.jsx)("p", { className: "esp-inbox-state-title", children: tr.t('list.error.title') }), (0, jsx_runtime_1.jsx)("p", { className: "esp-inbox-state-body", children: blocked ? tr.t('list.error.disabledOrigin') : offline ? tr.t('list.offline.empty') : '' }), blocked ? null : ((0, jsx_runtime_1.jsx)("button", { type: "button", className: "esp-inbox-button", onClick: retry, children: tr.t('list.error.retry') }))] }))) : null, showEmpty ? (slots.renderEmpty ? (slots.renderEmpty({ tab: tabForEmpty })) : ((0, jsx_runtime_1.jsxs)("div", { className: "esp-inbox-state esp-inbox-state-empty", children: [(0, jsx_runtime_1.jsx)("p", { className: "esp-inbox-state-title", children: tr.t('list.empty.title') }), (0, jsx_runtime_1.jsx)("p", { className: "esp-inbox-state-body", children: tr.t('list.empty.body') })] }))) : null, notice ? (slots.renderError ? (slots.renderError(errorContext)) : ((0, jsx_runtime_1.jsxs)("div", { className: "esp-inbox-notice", role: "status", children: [(0, jsx_runtime_1.jsx)("span", { className: "esp-inbox-notice-text", children: blocked ? tr.t('list.error.disabledOrigin') : offline ? tr.t('list.offline') : tr.t('list.stale') }), blocked ? null : ((0, jsx_runtime_1.jsx)("button", { type: "button", className: "esp-inbox-notice-action", onClick: retry, children: tr.t('list.error.retry') }))] }))) : null, identified && !empty ? ((0, jsx_runtime_1.jsxs)("ul", { id: listId, className: "esp-inbox-list", role: "list", "aria-label": tr.t('list.label'), "aria-busy": status === 'loading', children: [range && range.before > 0 ? (0, jsx_runtime_1.jsx)("li", { className: "esp-inbox-spacer", "aria-hidden": "true", style: { height: range.before } }) : null, shown.map((m, i) => {
                            const ctx = itemContext(m, i);
                            return slots.renderItem ? ((0, jsx_runtime_1.jsx)("li", { className: "esp-inbox-item-slot", "data-id": m.id, "aria-posinset": ctx.position ? ctx.position.index + 1 : undefined, "aria-setsize": ctx.position ? ctx.position.size : undefined, children: slots.renderItem(ctx) }, m.id)) : (defaultRow(m, i, false));
                        }), range && range.after > 0 ? (0, jsx_runtime_1.jsx)("li", { className: "esp-inbox-spacer", "aria-hidden": "true", style: { height: range.after } }) : null] })) : null, identified && !empty ? (slots.renderFooter ? (slots.renderFooter({ hasMore, loading: status === 'loadingMore', count: items.length, loadMore })) : hasMore ? ((0, jsx_runtime_1.jsx)("div", { className: "esp-inbox-more", children: (0, jsx_runtime_1.jsx)("button", { type: "button", className: "esp-inbox-button", "aria-disabled": status === 'loadingMore', onClick: () => status !== 'loadingMore' && loadMore(), children: tr.t(status === 'loadingMore' ? 'list.loadingMore' : 'list.loadMore') }) })) : ((0, jsx_runtime_1.jsx)("p", { className: "esp-inbox-end", children: tr.t('list.end') }))) : null, confirm ? ((0, jsx_runtime_1.jsx)(ConfirmDialog_1.ConfirmDialog, { title: confirm.kind === 'all' ? tr.t('confirm.deleteAll.title') : tr.t('confirm.delete.title', confirm.ids.length), body: confirm.kind === 'all' ? tr.t('confirm.deleteAll.body') : tr.t('confirm.delete.body'), confirmLabel: tr.t('confirm.delete.confirm'), cancelLabel: tr.t('confirm.cancel'), onCancel: () => setConfirm(null), onConfirm: () => {
                        const what = confirm;
                        setConfirm(null);
                        doDelete(what);
                    } })) : null] }) }));
}
