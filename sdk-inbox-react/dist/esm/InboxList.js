import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ActionMenu } from './ActionMenu';
import { ConfirmDialog } from './ConfirmDialog';
import { InboxItem } from './InboxItem';
import { openMessage } from './open';
import { useInbox } from './provider';
import { SlotsProvider, pickSlots, useSlots } from './slots';
import { ALL_FEED } from './tabs';
import { useUndo } from './undo';
import { useInboxUi } from './ui';
import { ROW_ESTIMATE, VIRTUAL_THRESHOLD, computeWindow } from './virtual';
/** The next page is asked for when the end of the list is this close to the end of the screen. */
export const NEAR_END_PX = 320;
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
export function InboxList(props) {
    const { feed: feedId = ALL_FEED, filter, bulkFilter, bulkActions = false } = props;
    const inbox = useInbox();
    const { client, feeds, identified, unavailable } = inbox;
    const ui = useInboxUi();
    const tr = ui.translator;
    const undo = useUndo();
    const outer = useSlots();
    const own = pickSlots(props);
    const slots = { ...outer, ...own };
    const feed = feeds[feedId];
    const items = useMemo(() => (feed ? feed.items : []), [feed]);
    const hasMore = Boolean(feed && feed.hasMore);
    const status = feed ? feed.status : 'idle';
    const wrap = useRef(null);
    const generatedId = useId();
    const listId = props.id || generatedId;
    // A feed the core does not know yet (a tab opened for the first time) is created and filled.
    const missing = !feed;
    useEffect(() => {
        if (client && identified && missing)
            client.refresh(feedId, filter).catch(noop);
    }, [client, identified, missing, feedId, filter]);
    // Windowing.
    const virtual = items.length > VIRTUAL_THRESHOLD;
    const heights = useRef(new Map());
    const [, setMeasured] = useState(0);
    const [view, setView] = useState({ top: 0, viewport: 0 });
    const parent = useCallback(() => (props.scrollParent && props.scrollParent()) || findScrollParent(wrap.current), [props]);
    const measureView = useCallback(() => {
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
    const range = useMemo(() => (virtual ? computeWindow({ count: items.length, heightOf: (i) => heights.current.get(items[i].id) || ROW_ESTIMATE, scrollTop: view.top, viewport: view.viewport }) : null), 
    // `heights` is a ref: the measured counter below is what tells that it changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [virtual, items, view]);
    const shown = range ? items.slice(range.start, range.end) : items;
    useLayoutEffect(() => {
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
    const nearEnd = useCallback(() => {
        const box = wrap.current;
        if (!box || !client || !hasMore || status !== 'ready')
            return;
        const p = parent();
        const bottom = p === window ? window.innerHeight : p.getBoundingClientRect().bottom;
        if (box.getBoundingClientRect().bottom - bottom < NEAR_END_PX)
            client.loadMore(feedId).catch(noop);
    }, [client, hasMore, status, parent, feedId]);
    useEffect(() => {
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
    const [selecting, setSelecting] = useState(false);
    const [selected, setSelected] = useState(new Set());
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);
    const [confirm, setConfirm] = useState(null);
    useEffect(() => {
        // A row that left the list (deleted, archived, expired) leaves the selection.
        setSelected((old) => {
            const ids = new Set(items.map((m) => m.id));
            const next = new Set(Array.from(old).filter((id) => ids.has(id)));
            return next.size === old.size ? old : next;
        });
    }, [items]);
    useEffect(() => {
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
    const defaultRow = (m, i, bare) => (_jsx(InboxItem, { bare: bare, message: m, onAction: props.onAction, selection: selecting ? { selected: selected.has(m.id), onToggle: () => toggle(m.id) } : undefined, position: virtual ? { index: (range ? range.start : 0) + i, size: items.length } : undefined }, m.id));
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
            open: () => openMessage({ client, message: m, onAction: onAction || ui.onAction, navigate: ui.navigate }),
            renderDefault: () => defaultRow(m, i, true),
        };
    };
    if (unavailable)
        return null;
    return (_jsx(SlotsProvider, { slots: own, children: _jsxs("div", { ref: wrap, className: ['esp-inbox-list-wrap', props.className].filter(Boolean).join(' '), children: [bulkActions ? (_jsxs("div", { className: "esp-inbox-bulk", role: "toolbar", "aria-label": tr.t('header.moreActions'), "aria-busy": busy, children: [selecting ? (_jsxs(_Fragment, { children: [_jsx("span", { className: "esp-inbox-bulk-count", role: "status", children: tr.t('header.selected', ids.length) }), _jsx("button", { type: "button", className: "esp-inbox-header-action", "aria-disabled": ids.length === 0, onClick: () => ids.length && client && run(() => client.markRead(ids), leaveSelection), children: tr.t('header.markRead') }), _jsx("button", { type: "button", className: "esp-inbox-header-action", "aria-disabled": ids.length === 0, onClick: () => {
                                        if (!ids.length || !client)
                                            return;
                                        run(() => client.archive(ids), () => {
                                            undo.archived(ids);
                                            leaveSelection();
                                        });
                                    }, children: tr.t('item.menu.archive') }), _jsx("button", { type: "button", className: "esp-inbox-header-action esp-inbox-header-action-danger", "aria-disabled": ids.length === 0, onClick: deleteSelected, children: tr.t('item.menu.delete') }), _jsx("button", { type: "button", className: "esp-inbox-header-action", onClick: leaveSelection, children: tr.t('header.cancelSelect') })] })) : (_jsxs(_Fragment, { children: [_jsx("button", { type: "button", className: "esp-inbox-header-action", "aria-disabled": items.length === 0, onClick: markAll, children: tr.t('header.markAllRead') }), _jsx("button", { type: "button", className: "esp-inbox-header-action", "aria-disabled": items.length === 0, onClick: () => items.length && setSelecting(true), children: tr.t('header.select') }), _jsx(ActionMenu, { label: tr.t('header.moreActions'), actions: [
                                        { key: 'archiveRead', label: tr.t('header.archiveRead'), onSelect: archiveRead },
                                        { key: 'deleteAll', label: tr.t('header.deleteAll'), danger: true, onSelect: () => items.length && setConfirm({ kind: 'all' }) },
                                    ] })] })), busy ? (_jsx("span", { className: "esp-inbox-bulk-state", role: "status", children: tr.t('bulk.working') })) : null, failed ? (_jsx("span", { className: "esp-inbox-bulk-state esp-inbox-bulk-failed", role: "alert", children: tr.t('bulk.failed') })) : null] })) : null, !identified ? (_jsx("p", { className: "esp-inbox-state", role: "status", children: tr.t('list.unidentified') })) : null, showLoading ? (slots.renderLoading ? (slots.renderLoading({ rows: SKELETON_ROWS })) : (_jsx("div", { className: "esp-inbox-skeleton", role: "status", "aria-label": tr.t('list.loading'), children: Array.from({ length: SKELETON_ROWS }, (_, i) => (_jsxs("div", { className: "esp-inbox-skeleton-row", "aria-hidden": "true", children: [_jsx("span", { className: "esp-inbox-skeleton-dot" }), _jsxs("span", { className: "esp-inbox-skeleton-lines", children: [_jsx("span", { className: "esp-inbox-skeleton-line esp-inbox-skeleton-line-wide" }), _jsx("span", { className: "esp-inbox-skeleton-line" })] })] }, i))) }))) : null, showError ? (slots.renderError ? (slots.renderError(errorContext)) : (_jsxs("div", { className: "esp-inbox-state esp-inbox-state-error", role: "alert", children: [_jsx("p", { className: "esp-inbox-state-title", children: tr.t('list.error.title') }), _jsx("p", { className: "esp-inbox-state-body", children: blocked ? tr.t('list.error.disabledOrigin') : offline ? tr.t('list.offline.empty') : '' }), blocked ? null : (_jsx("button", { type: "button", className: "esp-inbox-button", onClick: retry, children: tr.t('list.error.retry') }))] }))) : null, showEmpty ? (slots.renderEmpty ? (slots.renderEmpty({ tab: tabForEmpty })) : (_jsxs("div", { className: "esp-inbox-state esp-inbox-state-empty", children: [_jsx("p", { className: "esp-inbox-state-title", children: tr.t('list.empty.title') }), _jsx("p", { className: "esp-inbox-state-body", children: tr.t('list.empty.body') })] }))) : null, notice ? (slots.renderError ? (slots.renderError(errorContext)) : (_jsxs("div", { className: "esp-inbox-notice", role: "status", children: [_jsx("span", { className: "esp-inbox-notice-text", children: blocked ? tr.t('list.error.disabledOrigin') : offline ? tr.t('list.offline') : tr.t('list.stale') }), blocked ? null : (_jsx("button", { type: "button", className: "esp-inbox-notice-action", onClick: retry, children: tr.t('list.error.retry') }))] }))) : null, identified && !empty ? (_jsxs("ul", { id: listId, className: "esp-inbox-list", role: "list", "aria-label": tr.t('list.label'), "aria-busy": status === 'loading', children: [range && range.before > 0 ? _jsx("li", { className: "esp-inbox-spacer", "aria-hidden": "true", style: { height: range.before } }) : null, shown.map((m, i) => {
                            const ctx = itemContext(m, i);
                            return slots.renderItem ? (_jsx("li", { className: "esp-inbox-item-slot", "data-id": m.id, "aria-posinset": ctx.position ? ctx.position.index + 1 : undefined, "aria-setsize": ctx.position ? ctx.position.size : undefined, children: slots.renderItem(ctx) }, m.id)) : (defaultRow(m, i, false));
                        }), range && range.after > 0 ? _jsx("li", { className: "esp-inbox-spacer", "aria-hidden": "true", style: { height: range.after } }) : null] })) : null, identified && !empty ? (slots.renderFooter ? (slots.renderFooter({ hasMore, loading: status === 'loadingMore', count: items.length, loadMore })) : hasMore ? (_jsx("div", { className: "esp-inbox-more", children: _jsx("button", { type: "button", className: "esp-inbox-button", "aria-disabled": status === 'loadingMore', onClick: () => status !== 'loadingMore' && loadMore(), children: tr.t(status === 'loadingMore' ? 'list.loadingMore' : 'list.loadMore') }) })) : (_jsx("p", { className: "esp-inbox-end", children: tr.t('list.end') }))) : null, confirm ? (_jsx(ConfirmDialog, { title: confirm.kind === 'all' ? tr.t('confirm.deleteAll.title') : tr.t('confirm.delete.title', confirm.ids.length), body: confirm.kind === 'all' ? tr.t('confirm.deleteAll.body') : tr.t('confirm.delete.body'), confirmLabel: tr.t('confirm.delete.confirm'), cancelLabel: tr.t('confirm.cancel'), onCancel: () => setConfirm(null), onConfirm: () => {
                        const what = confirm;
                        setConfirm(null);
                        doDelete(what);
                    } })) : null] }) }));
}
