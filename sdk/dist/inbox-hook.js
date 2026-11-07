"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.useInbox = useInbox;
const react_1 = require("react");
/** The feed the hook reads when it is given none: the active messages, newest first. */
const DEFAULT_FEED = 'all';
const NO_ITEMS = [];
const EMPTY = { feeds: {}, unseen: 0, unread: 0, badge: 0, capped: false, counts: {}, status: 'idle', error: null };
const noopSubscribe = () => () => undefined;
const emptySnapshot = () => EMPTY;
/** The calls of the inbox the hook hands on as they are. */
const PASS = 'markSeen markRead markUnread archive unarchive remove click markAllSeen markAllRead archiveRead archiveAll removeAll counts getConfig'.split(' ');
function codeOf(error) {
    const code = error && error.code;
    return typeof code === 'string' && code ? code : 'unknown_error';
}
/**
 * The inbox of the signed-in person, for a screen. Pass the client (the `client` of `usePushNotifications`, or `new PushClient(...)`); until it exists the
 * hook is empty and not loading. It reads `client.inbox` with `useSyncExternalStore`, so the screen renders once per change of the inbox, and it fetches
 * the first page of the feed when it mounts. A failure that no retry fixes (`inbox_disabled`, `origin_not_allowed`, `inbox_not_identified`) ends in
 * `error` and is not tried again by the hook.
 *
 * @example
 * const { client } = usePushNotifications({ projectId, externalId, identityTokenProvider })
 * const { messages, unread, markRead, loadMore, hasMore } = useInbox(client)
 */
function useInbox(client, options = {}) {
    var _a;
    const inbox = client ? client.inbox : null;
    const feed = options.feed || DEFAULT_FEED;
    const filterKey = options.filter ? JSON.stringify(options.filter) : '';
    const autoRefresh = options.autoRefresh !== false;
    const snapshot = (0, react_1.useSyncExternalStore)(inbox ? inbox.subscribe : noopSubscribe, inbox ? inbox.getSnapshot : emptySnapshot, emptySnapshot);
    const [failure, setFailure] = (0, react_1.useState)(null);
    const [fetched, setFetched] = (0, react_1.useState)(false);
    const filter = options.filter;
    const refresh = (0, react_1.useMemo)(() => () => __awaiter(this, void 0, void 0, function* () {
        if (!inbox)
            throw Object.assign(new Error('inbox_not_identified'), { code: 'inbox_not_identified', status: 0 });
        try {
            yield inbox.refresh(feed, filter);
            setFailure(null);
        }
        catch (error) {
            setFailure(codeOf(error));
            throw error;
        }
    }), 
    // `filter` is compared by its content (filterKey).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [inbox, feed, filterKey]);
    (0, react_1.useEffect)(() => {
        setFailure(null);
        setFetched(false);
        if (!inbox || !autoRefresh)
            return undefined;
        let current = true;
        refresh().then(() => current && setFetched(true), () => current && setFetched(true));
        return () => {
            current = false;
        };
    }, [inbox, refresh, autoRefresh]);
    const calls = (0, react_1.useMemo)(() => {
        const out = {};
        for (const name of PASS)
            out[name] = inbox ? inbox[name] : () => Promise.reject(Object.assign(new Error('inbox_not_identified'), { code: 'inbox_not_identified', status: 0 }));
        out.loadMore = () => (inbox ? inbox.loadMore(feed) : Promise.reject(Object.assign(new Error('inbox_not_identified'), { code: 'inbox_not_identified', status: 0 })));
        return out;
    }, [inbox, feed]);
    const state = snapshot.feeds[feed];
    const error = (_a = failure !== null && failure !== void 0 ? failure : snapshot.error) !== null && _a !== void 0 ? _a : (state && state.status === 'error' ? 'unknown_error' : null);
    const loading = !!inbox && autoRefresh && !fetched && error === null && (!state || state.status === 'idle' || state.status === 'loading');
    return Object.assign(Object.assign({}, calls), { refresh, messages: state ? state.items : NO_ITEMS, badge: snapshot.badge, unseen: snapshot.unseen, unread: snapshot.unread, capped: snapshot.capped, loading,
        error, hasMore: state ? state.hasMore : false, stale: state ? state.stale : false });
}
