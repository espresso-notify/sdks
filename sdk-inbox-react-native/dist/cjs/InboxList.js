"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SKELETON_ROWS = exports.END_REACHED_THRESHOLD = void 0;
exports.InboxList = InboxList;
const jsx_runtime_1 = require("react/jsx-runtime");
const react_1 = require("react");
const react_native_1 = require("react-native");
const InboxItem_1 = require("./InboxItem");
const open_1 = require("./open");
const overlays_1 = require("./overlays");
const primitives_1 = require("./primitives");
const provider_1 = require("./provider");
const slots_1 = require("./slots");
const tabs_1 = require("./tabs");
const undo_1 = require("./undo");
const ui_1 = require("./ui");
/** How far from the end of the list, as a share of its height, the next page is asked for. */
exports.END_REACHED_THRESHOLD = 0.6;
const FAILURE_MS = 4000;
exports.SKELETON_ROWS = 3;
const noop = () => undefined;
const styles = react_native_1.StyleSheet.create({
    fill: { flex: 1 },
    bar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', paddingHorizontal: 8, borderBottomWidth: react_native_1.StyleSheet.hairlineWidth },
    barText: { flexShrink: 1, paddingHorizontal: 8, fontWeight: '600' },
    action: { minHeight: primitives_1.MIN_TARGET, minWidth: primitives_1.MIN_TARGET, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
    state: { padding: 24, alignItems: 'center' },
    stateTitle: { fontWeight: '700', textAlign: 'center', marginBottom: 6 },
    stateBody: { textAlign: 'center', marginBottom: 12 },
    button: { minHeight: primitives_1.MIN_TARGET, minWidth: primitives_1.MIN_TARGET, paddingHorizontal: 18, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
    notice: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, minHeight: primitives_1.MIN_TARGET },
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
function InboxList(props) {
    const { feed: feedId = tabs_1.ALL_FEED, filter, bulkFilter, bulkActions = false } = props;
    const inbox = (0, provider_1.useInbox)();
    const { client, feeds, identified, unavailable } = inbox;
    const ui = (0, ui_1.useInboxUi)();
    const { theme, translator: tr } = ui;
    const undo = (0, undo_1.useUndo)();
    const outer = (0, slots_1.useSlots)();
    const own = (0, slots_1.pickSlots)(props);
    const slots = { ...outer, ...own };
    const feed = feeds[feedId];
    const items = (0, react_1.useMemo)(() => (feed ? feed.items : []), [feed]);
    const hasMore = Boolean(feed && feed.hasMore);
    const status = feed ? feed.status : 'idle';
    const size = theme['font-size'];
    // A feed the core does not know yet (a tab opened for the first time) is created and filled.
    const missing = !feed;
    (0, react_1.useEffect)(() => {
        if (client && identified && missing)
            client.refresh(feedId, filter).catch(noop);
    }, [client, identified, missing, feedId, filter]);
    const [refreshing, setRefreshing] = (0, react_1.useState)(false);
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
        open: () => (0, open_1.openMessage)({ client, message: m, onAction: props.onAction || ui.onAction }),
        renderDefault: () => (0, jsx_runtime_1.jsx)(InboxItem_1.InboxItem, { message: m, onAction: props.onAction, swipe: !selecting, selection: selecting ? { selected: selectedNow, onToggle: () => toggle(m.id) } : undefined }),
    });
    if (unavailable)
        return null;
    const bar = bulkActions && identified ? ((0, jsx_runtime_1.jsxs)(react_native_1.View, { testID: "esp-inbox-bulk", accessibilityRole: "toolbar", accessibilityLabel: tr.t('header.moreActions'), accessibilityState: { busy }, style: [styles.bar, { borderBottomColor: theme.border }], children: [selecting ? ((0, jsx_runtime_1.jsxs)(jsx_runtime_1.Fragment, { children: [(0, jsx_runtime_1.jsx)(react_native_1.Text, { accessibilityLiveRegion: "polite", style: [styles.barText, { color: theme.text, fontSize: size }], children: tr.t('header.selected', ids.length) }), (0, jsx_runtime_1.jsx)(BarButton, { label: tr.t('header.markRead'), disabled: ids.length === 0, onPress: () => ids.length && client && run(() => client.markRead(ids), leaveSelection) }), (0, jsx_runtime_1.jsx)(BarButton, { label: tr.t('item.menu.archive'), disabled: ids.length === 0, onPress: () => {
                            if (!ids.length || !client)
                                return;
                            run(() => client.archive(ids), () => {
                                undo.archived(ids);
                                leaveSelection();
                            });
                        } }), (0, jsx_runtime_1.jsx)(BarButton, { label: tr.t('item.menu.delete'), danger: true, disabled: ids.length === 0, onPress: deleteSelected }), (0, jsx_runtime_1.jsx)(BarButton, { label: tr.t('header.cancelSelect'), onPress: leaveSelection })] })) : ((0, jsx_runtime_1.jsxs)(jsx_runtime_1.Fragment, { children: [(0, jsx_runtime_1.jsx)(BarButton, { label: tr.t('header.markAllRead'), disabled: items.length === 0, onPress: markAll }), (0, jsx_runtime_1.jsx)(BarButton, { label: tr.t('header.select'), disabled: items.length === 0, onPress: () => items.length && setSelecting(true) }), (0, jsx_runtime_1.jsx)(overlays_1.ActionMenu, { label: tr.t('header.moreActions'), cancelLabel: tr.t('confirm.cancel'), actions: [
                            { key: 'archiveRead', label: tr.t('header.archiveRead'), onSelect: archiveRead },
                            { key: 'deleteAll', label: tr.t('header.deleteAll'), danger: true, onSelect: () => items.length && setConfirm({ kind: 'all' }) },
                        ] })] })), busy ? ((0, jsx_runtime_1.jsx)(react_native_1.Text, { accessibilityLiveRegion: "polite", style: [styles.barText, { color: theme['text-muted'], fontSize: size }], children: tr.t('bulk.working') })) : null, failed ? ((0, jsx_runtime_1.jsx)(react_native_1.Text, { accessibilityRole: "alert", style: [styles.barText, { color: theme['severity-high'], fontSize: size }], children: tr.t('bulk.failed') })) : null] })) : null;
    const stateView = !identified ? ((0, jsx_runtime_1.jsx)(react_native_1.View, { style: styles.state, accessibilityLiveRegion: "polite", children: (0, jsx_runtime_1.jsx)(react_native_1.Text, { style: [styles.stateBody, { color: theme['text-muted'], fontSize: size }], children: tr.t('list.unidentified') }) })) : showLoading && slots.renderLoading ? ((0, jsx_runtime_1.jsx)(jsx_runtime_1.Fragment, { children: slots.renderLoading({ rows: exports.SKELETON_ROWS }) })) : showLoading ? ((0, jsx_runtime_1.jsx)(react_native_1.View, { testID: "esp-inbox-skeleton", accessibilityRole: "progressbar", accessibilityLabel: tr.t('list.loading'), accessibilityState: { busy: true }, children: Array.from({ length: exports.SKELETON_ROWS }, (_, i) => ((0, jsx_runtime_1.jsxs)(react_native_1.View, { accessible: false, accessibilityElementsHidden: true, importantForAccessibility: "no-hide-descendants", style: styles.skeleton, children: [(0, jsx_runtime_1.jsx)(react_native_1.View, { style: [styles.skeletonDot, { backgroundColor: theme.border }] }), (0, jsx_runtime_1.jsxs)(react_native_1.View, { style: styles.fill, children: [(0, jsx_runtime_1.jsx)(react_native_1.View, { style: [styles.skeletonLine, { backgroundColor: theme.border, width: '70%' }] }), (0, jsx_runtime_1.jsx)(react_native_1.View, { style: [styles.skeletonLine, { backgroundColor: theme.border, width: '45%' }] })] })] }, i))) })) : showError && slots.renderError ? ((0, jsx_runtime_1.jsx)(jsx_runtime_1.Fragment, { children: slots.renderError(errorContext) })) : showError ? ((0, jsx_runtime_1.jsxs)(react_native_1.View, { style: styles.state, accessibilityRole: "alert", children: [(0, jsx_runtime_1.jsx)(react_native_1.Text, { style: [styles.stateTitle, { color: theme.text, fontSize: size + 3 }], children: tr.t('list.error.title') }), blocked || offline ? (0, jsx_runtime_1.jsx)(react_native_1.Text, { style: [styles.stateBody, { color: theme['text-muted'], fontSize: size }], children: blocked ? tr.t('list.error.disabledOrigin') : tr.t('list.offline.empty') }) : null, blocked ? null : ((0, jsx_runtime_1.jsx)(react_native_1.Pressable, { accessibilityRole: "button", accessibilityLabel: tr.t('list.error.retry'), onPress: retry, style: [styles.button, { backgroundColor: theme.primary }], children: (0, jsx_runtime_1.jsx)(react_native_1.Text, { style: { color: theme.bg, fontSize: size, fontWeight: '700' }, children: tr.t('list.error.retry') }) }))] })) : showEmpty && slots.renderEmpty ? ((0, jsx_runtime_1.jsx)(jsx_runtime_1.Fragment, { children: slots.renderEmpty({ tab: props.tab || null }) })) : showEmpty ? ((0, jsx_runtime_1.jsxs)(react_native_1.View, { style: styles.state, children: [(0, jsx_runtime_1.jsx)(react_native_1.Text, { style: [styles.stateTitle, { color: theme.text, fontSize: size + 3 }], children: tr.t('list.empty.title') }), (0, jsx_runtime_1.jsx)(react_native_1.Text, { style: [styles.stateBody, { color: theme['text-muted'], fontSize: size }], children: tr.t('list.empty.body') })] })) : null;
    const header = notice && slots.renderError ? ((0, jsx_runtime_1.jsx)(jsx_runtime_1.Fragment, { children: slots.renderError(errorContext) })) : notice ? ((0, jsx_runtime_1.jsxs)(react_native_1.View, { testID: "esp-inbox-notice", accessibilityLiveRegion: "polite", style: [styles.notice, { backgroundColor: theme.surface }], children: [(0, jsx_runtime_1.jsx)(react_native_1.Text, { style: [styles.noticeText, { color: theme['text-muted'], fontSize: size - 1 }], children: blocked ? tr.t('list.error.disabledOrigin') : offline ? tr.t('list.offline') : tr.t('list.stale') }), blocked ? null : ((0, jsx_runtime_1.jsx)(react_native_1.Pressable, { accessibilityRole: "button", accessibilityLabel: tr.t('list.error.retry'), onPress: retry, style: styles.action, children: (0, jsx_runtime_1.jsx)(react_native_1.Text, { style: { color: theme.primary, fontSize: size, fontWeight: '600' }, children: tr.t('list.error.retry') }) }))] })) : null;
    const footer = identified && !empty ? (slots.renderFooter ? ((0, jsx_runtime_1.jsx)(jsx_runtime_1.Fragment, { children: slots.renderFooter({ hasMore, loading: status === 'loadingMore', count: items.length, loadMore }) })) : status === 'loadingMore' ? ((0, jsx_runtime_1.jsx)(react_native_1.View, { style: styles.footer, accessibilityLabel: tr.t('list.loadingMore'), accessibilityRole: "progressbar", children: (0, jsx_runtime_1.jsx)(react_native_1.ActivityIndicator, { color: theme['text-muted'] }) })) : hasMore ? ((0, jsx_runtime_1.jsx)(react_native_1.View, { style: styles.footer, children: (0, jsx_runtime_1.jsx)(react_native_1.Pressable, { accessibilityRole: "button", accessibilityLabel: tr.t('list.loadMore'), onPress: loadMore, style: [styles.button, { backgroundColor: theme.surface }], children: (0, jsx_runtime_1.jsx)(react_native_1.Text, { style: { color: theme.text, fontSize: size, fontWeight: '600' }, children: tr.t('list.loadMore') }) }) })) : ((0, jsx_runtime_1.jsx)(react_native_1.View, { style: styles.footer, children: (0, jsx_runtime_1.jsx)(react_native_1.Text, { style: { color: theme['text-muted'], fontSize: size - 1 }, children: tr.t('list.end') }) }))) : null;
    return ((0, jsx_runtime_1.jsx)(slots_1.SlotsProvider, { slots: own, children: (0, jsx_runtime_1.jsxs)(react_native_1.View, { style: [styles.fill, props.style], children: [bar, (0, jsx_runtime_1.jsx)(react_native_1.FlatList, { testID: "esp-inbox-list", data: identified ? items : [], keyExtractor: (m) => m.id, renderItem: ({ item }) => {
                        const ctx = itemContext(item, selected.has(item.id));
                        return slots.renderItem ? (0, jsx_runtime_1.jsx)(react_native_1.View, { testID: `esp-inbox-slot-${item.id}`, children: slots.renderItem(ctx) }) : ctx.renderDefault();
                    }, extraData: selected, accessibilityLabel: tr.t('list.label'), ListHeaderComponent: header, ListEmptyComponent: stateView, ListFooterComponent: footer, refreshControl: (0, jsx_runtime_1.jsx)(react_native_1.RefreshControl, { refreshing: refreshing, onRefresh: refresh, tintColor: theme['text-muted'], colors: [theme.primary] }), onEndReached: loadMore, onEndReachedThreshold: exports.END_REACHED_THRESHOLD, initialNumToRender: 10, windowSize: 7, maxToRenderPerBatch: 10, removeClippedSubviews: true, keyboardShouldPersistTaps: "handled", contentContainerStyle: styles.fill }), confirm ? ((0, jsx_runtime_1.jsx)(overlays_1.ConfirmDialog, { title: confirm.kind === 'all' ? tr.t('confirm.deleteAll.title') : tr.t('confirm.delete.title', confirm.ids.length), body: confirm.kind === 'all' ? tr.t('confirm.deleteAll.body') : tr.t('confirm.delete.body'), confirmLabel: tr.t('confirm.delete.confirm'), cancelLabel: tr.t('confirm.cancel'), onCancel: () => setConfirm(null), onConfirm: () => {
                        const what = confirm;
                        setConfirm(null);
                        doDelete(what);
                    } })) : null] }) }));
}
function BarButton(props) {
    const { theme } = (0, ui_1.useInboxUi)();
    const color = props.disabled ? theme['text-muted'] : props.danger ? theme['severity-high'] : theme.primary;
    return ((0, jsx_runtime_1.jsx)(react_native_1.Pressable, { accessibilityRole: "button", accessibilityLabel: props.label, accessibilityState: { disabled: Boolean(props.disabled) }, onPress: props.onPress, style: styles.action, children: (0, jsx_runtime_1.jsx)(react_native_1.Text, { style: { color, fontSize: theme['font-size'], fontWeight: '600' }, children: props.label }) }));
}
