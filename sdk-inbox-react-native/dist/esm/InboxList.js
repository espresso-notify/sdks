import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { InboxItem } from './InboxItem';
import { openMessage } from './open';
import { ConfirmDialog, ActionMenu } from './overlays';
import { MIN_TARGET } from './primitives';
import { useInbox } from './provider';
import { SlotsProvider, pickSlots, useSlots } from './slots';
import { ALL_FEED } from './tabs';
import { useUndo } from './undo';
import { useInboxUi } from './ui';
/** How far from the end of the list, as a share of its height, the next page is asked for. */
export const END_REACHED_THRESHOLD = 0.6;
const FAILURE_MS = 4000;
export const SKELETON_ROWS = 3;
const noop = () => undefined;
const styles = StyleSheet.create({
    fill: { flex: 1 },
    bar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', paddingHorizontal: 8, borderBottomWidth: StyleSheet.hairlineWidth },
    barText: { flexShrink: 1, paddingHorizontal: 8, fontWeight: '600' },
    action: { minHeight: MIN_TARGET, minWidth: MIN_TARGET, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
    state: { padding: 24, alignItems: 'center' },
    stateTitle: { fontWeight: '700', textAlign: 'center', marginBottom: 6 },
    stateBody: { textAlign: 'center', marginBottom: 12 },
    button: { minHeight: MIN_TARGET, minWidth: MIN_TARGET, paddingHorizontal: 18, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
    notice: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, minHeight: MIN_TARGET },
    noticeText: { flex: 1, paddingVertical: 8 },
    skeleton: { flexDirection: 'row', paddingVertical: 16, paddingHorizontal: 16 },
    skeletonDot: { width: 10, height: 10, borderRadius: 5, marginEnd: 12, marginTop: 4 },
    skeletonLine: { height: 12, borderRadius: 6, marginBottom: 8 },
    footer: { padding: 16, alignItems: 'center' },
});
/**
 * The messages of one feed: a virtualized `FlatList` with pull to refresh and the next page near the end, the states (loading, empty, error, out of
 * date, nobody identified), and, on the screen, the bar of bulk actions with the selection mode (INB-22.2, INB-22.10).
 */
export function InboxList(props) {
    const { feed: feedId = ALL_FEED, filter, bulkFilter, bulkActions = false } = props;
    const inbox = useInbox();
    const { client, feeds, identified, unavailable } = inbox;
    const ui = useInboxUi();
    const { theme, translator: tr } = ui;
    const undo = useUndo();
    const outer = useSlots();
    const own = pickSlots(props);
    const slots = { ...outer, ...own };
    const feed = feeds[feedId];
    const items = useMemo(() => (feed ? feed.items : []), [feed]);
    const hasMore = Boolean(feed && feed.hasMore);
    const status = feed ? feed.status : 'idle';
    const size = theme['font-size'];
    // A feed the core does not know yet (a tab opened for the first time) is created and filled.
    const missing = !feed;
    useEffect(() => {
        if (client && identified && missing)
            client.refresh(feedId, filter).catch(noop);
    }, [client, identified, missing, feedId, filter]);
    const [refreshing, setRefreshing] = useState(false);
    const refresh = () => {
        if (!client)
            return;
        setRefreshing(true);
        client.refresh(feedId, filter).then(() => setRefreshing(false), () => setRefreshing(false));
    };
    const loadMore = () => {
        if (client && hasMore && status === 'ready')
            client.loadMore(feedId).catch(noop);
    };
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
        // "Undo" restores every message the call archived, as the API lists them, and not only the ones this list has loaded (INB-22.12).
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
        // One message is deleted at once; two or more ask what "delete all" asks (INB-22.10).
        if (ids.length >= 2)
            setConfirm({ kind: 'selected', ids });
        else
            doDelete({ kind: 'selected', ids });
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
    const call = (job) => void (job && job.catch(noop));
    const itemContext = (m, selectedNow) => ({
        message: m,
        selecting,
        selected: selectedNow,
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
        open: () => openMessage({ client, message: m, onAction: props.onAction || ui.onAction }),
        renderDefault: () => _jsx(InboxItem, { message: m, onAction: props.onAction, swipe: !selecting, selection: selecting ? { selected: selectedNow, onToggle: () => toggle(m.id) } : undefined }),
    });
    if (unavailable)
        return null;
    const bar = bulkActions && identified ? (_jsxs(View, { testID: "esp-inbox-bulk", accessibilityRole: "toolbar", accessibilityLabel: tr.t('header.moreActions'), accessibilityState: { busy }, style: [styles.bar, { borderBottomColor: theme.border }], children: [selecting ? (_jsxs(_Fragment, { children: [_jsx(Text, { accessibilityLiveRegion: "polite", style: [styles.barText, { color: theme.text, fontSize: size }], children: tr.t('header.selected', ids.length) }), _jsx(BarButton, { label: tr.t('header.markRead'), disabled: ids.length === 0, onPress: () => ids.length && client && run(() => client.markRead(ids), leaveSelection) }), _jsx(BarButton, { label: tr.t('item.menu.archive'), disabled: ids.length === 0, onPress: () => {
                            if (!ids.length || !client)
                                return;
                            run(() => client.archive(ids), () => {
                                undo.archived(ids);
                                leaveSelection();
                            });
                        } }), _jsx(BarButton, { label: tr.t('item.menu.delete'), danger: true, disabled: ids.length === 0, onPress: deleteSelected }), _jsx(BarButton, { label: tr.t('header.cancelSelect'), onPress: leaveSelection })] })) : (_jsxs(_Fragment, { children: [_jsx(BarButton, { label: tr.t('header.markAllRead'), disabled: items.length === 0, onPress: markAll }), _jsx(BarButton, { label: tr.t('header.select'), disabled: items.length === 0, onPress: () => items.length && setSelecting(true) }), _jsx(ActionMenu, { label: tr.t('header.moreActions'), cancelLabel: tr.t('confirm.cancel'), actions: [
                            { key: 'archiveRead', label: tr.t('header.archiveRead'), onSelect: archiveRead },
                            { key: 'deleteAll', label: tr.t('header.deleteAll'), danger: true, onSelect: () => items.length && setConfirm({ kind: 'all' }) },
                        ] })] })), busy ? (_jsx(Text, { accessibilityLiveRegion: "polite", style: [styles.barText, { color: theme['text-muted'], fontSize: size }], children: tr.t('bulk.working') })) : null, failed ? (_jsx(Text, { accessibilityRole: "alert", style: [styles.barText, { color: theme['severity-high'], fontSize: size }], children: tr.t('bulk.failed') })) : null] })) : null;
    const stateView = !identified ? (_jsx(View, { style: styles.state, accessibilityLiveRegion: "polite", children: _jsx(Text, { style: [styles.stateBody, { color: theme['text-muted'], fontSize: size }], children: tr.t('list.unidentified') }) })) : showLoading && slots.renderLoading ? (_jsx(_Fragment, { children: slots.renderLoading({ rows: SKELETON_ROWS }) })) : showLoading ? (_jsx(View, { testID: "esp-inbox-skeleton", accessibilityRole: "progressbar", accessibilityLabel: tr.t('list.loading'), accessibilityState: { busy: true }, children: Array.from({ length: SKELETON_ROWS }, (_, i) => (_jsxs(View, { accessible: false, accessibilityElementsHidden: true, importantForAccessibility: "no-hide-descendants", style: styles.skeleton, children: [_jsx(View, { style: [styles.skeletonDot, { backgroundColor: theme.border }] }), _jsxs(View, { style: styles.fill, children: [_jsx(View, { style: [styles.skeletonLine, { backgroundColor: theme.border, width: '70%' }] }), _jsx(View, { style: [styles.skeletonLine, { backgroundColor: theme.border, width: '45%' }] })] })] }, i))) })) : showError && slots.renderError ? (_jsx(_Fragment, { children: slots.renderError(errorContext) })) : showError ? (_jsxs(View, { style: styles.state, accessibilityRole: "alert", children: [_jsx(Text, { style: [styles.stateTitle, { color: theme.text, fontSize: size + 3 }], children: tr.t('list.error.title') }), blocked || offline ? _jsx(Text, { style: [styles.stateBody, { color: theme['text-muted'], fontSize: size }], children: blocked ? tr.t('list.error.disabledOrigin') : tr.t('list.offline.empty') }) : null, blocked ? null : (_jsx(Pressable, { accessibilityRole: "button", accessibilityLabel: tr.t('list.error.retry'), onPress: retry, style: [styles.button, { backgroundColor: theme.primary }], children: _jsx(Text, { style: { color: theme.bg, fontSize: size, fontWeight: '700' }, children: tr.t('list.error.retry') }) }))] })) : showEmpty && slots.renderEmpty ? (_jsx(_Fragment, { children: slots.renderEmpty({ tab: props.tab || null }) })) : showEmpty ? (_jsxs(View, { style: styles.state, children: [_jsx(Text, { style: [styles.stateTitle, { color: theme.text, fontSize: size + 3 }], children: tr.t('list.empty.title') }), _jsx(Text, { style: [styles.stateBody, { color: theme['text-muted'], fontSize: size }], children: tr.t('list.empty.body') })] })) : null;
    const header = notice && slots.renderError ? (_jsx(_Fragment, { children: slots.renderError(errorContext) })) : notice ? (_jsxs(View, { testID: "esp-inbox-notice", accessibilityLiveRegion: "polite", style: [styles.notice, { backgroundColor: theme.surface }], children: [_jsx(Text, { style: [styles.noticeText, { color: theme['text-muted'], fontSize: size - 1 }], children: blocked ? tr.t('list.error.disabledOrigin') : offline ? tr.t('list.offline') : tr.t('list.stale') }), blocked ? null : (_jsx(Pressable, { accessibilityRole: "button", accessibilityLabel: tr.t('list.error.retry'), onPress: retry, style: styles.action, children: _jsx(Text, { style: { color: theme.primary, fontSize: size, fontWeight: '600' }, children: tr.t('list.error.retry') }) }))] })) : null;
    const footer = identified && !empty ? (slots.renderFooter ? (_jsx(_Fragment, { children: slots.renderFooter({ hasMore, loading: status === 'loadingMore', count: items.length, loadMore }) })) : status === 'loadingMore' ? (_jsx(View, { style: styles.footer, accessibilityLabel: tr.t('list.loadingMore'), accessibilityRole: "progressbar", children: _jsx(ActivityIndicator, { color: theme['text-muted'] }) })) : hasMore ? (_jsx(View, { style: styles.footer, children: _jsx(Pressable, { accessibilityRole: "button", accessibilityLabel: tr.t('list.loadMore'), onPress: loadMore, style: [styles.button, { backgroundColor: theme.surface }], children: _jsx(Text, { style: { color: theme.text, fontSize: size, fontWeight: '600' }, children: tr.t('list.loadMore') }) }) })) : (_jsx(View, { style: styles.footer, children: _jsx(Text, { style: { color: theme['text-muted'], fontSize: size - 1 }, children: tr.t('list.end') }) }))) : null;
    return (_jsx(SlotsProvider, { slots: own, children: _jsxs(View, { style: [styles.fill, props.style], children: [bar, _jsx(FlatList, { testID: "esp-inbox-list", data: identified ? items : [], keyExtractor: (m) => m.id, renderItem: ({ item }) => {
                        const ctx = itemContext(item, selected.has(item.id));
                        return slots.renderItem ? _jsx(View, { testID: `esp-inbox-slot-${item.id}`, children: slots.renderItem(ctx) }) : ctx.renderDefault();
                    }, extraData: selected, accessibilityLabel: tr.t('list.label'), ListHeaderComponent: header, ListEmptyComponent: stateView, ListFooterComponent: footer, refreshControl: _jsx(RefreshControl, { refreshing: refreshing, onRefresh: refresh, tintColor: theme['text-muted'], colors: [theme.primary] }), onEndReached: loadMore, onEndReachedThreshold: END_REACHED_THRESHOLD, initialNumToRender: 10, windowSize: 7, maxToRenderPerBatch: 10, removeClippedSubviews: true, keyboardShouldPersistTaps: "handled", contentContainerStyle: styles.fill }), confirm ? (_jsx(ConfirmDialog, { title: confirm.kind === 'all' ? tr.t('confirm.deleteAll.title') : tr.t('confirm.delete.title', confirm.ids.length), body: confirm.kind === 'all' ? tr.t('confirm.deleteAll.body') : tr.t('confirm.delete.body'), confirmLabel: tr.t('confirm.delete.confirm'), cancelLabel: tr.t('confirm.cancel'), onCancel: () => setConfirm(null), onConfirm: () => {
                        const what = confirm;
                        setConfirm(null);
                        doDelete(what);
                    } })) : null] }) }));
}
function BarButton(props) {
    const { theme } = useInboxUi();
    const color = props.disabled ? theme['text-muted'] : props.danger ? theme['severity-high'] : theme.primary;
    return (_jsx(Pressable, { accessibilityRole: "button", accessibilityLabel: props.label, accessibilityState: { disabled: Boolean(props.disabled) }, onPress: props.onPress, style: styles.action, children: _jsx(Text, { style: { color, fontSize: theme['font-size'], fontWeight: '600' }, children: props.label }) }));
}
