import type { InboxApi, InboxFilter, InboxMessage } from './inbox';
export interface UseInboxOptions {
    /** The saved query to read: a name of your own (a tab). Each name keeps its own list and cursor. Default: the active messages. */
    feed?: string;
    /** The query behind `feed`: state, categories and severities. Saved under the name the first time it is used. */
    filter?: InboxFilter;
    /** `false` reads what the client already holds and fetches nothing until you call `refresh()`. Default: `true`. */
    autoRefresh?: boolean;
}
export interface UseInbox {
    /** The messages of the feed, newest first. Empty until the first page arrives. */
    messages: readonly InboxMessage[];
    /** What the bell counts, by the `badge` setting of the project. */
    badge: number;
    unseen: number;
    unread: number;
    /** True when the counts stop at their ceiling. */
    capped: boolean;
    /** True until the first page of the feed arrives or fails. */
    loading: boolean;
    /** The `code` of the last failure (`inbox_disabled`, `inbox_not_identified`, `origin_not_allowed`, `network_error`...), or null. Never retried by the hook. */
    error: string | null;
    hasMore: boolean;
    /** True while `messages` come from the cache and no refresh has worked since. */
    stale: boolean;
    refresh(): Promise<void>;
    loadMore(): Promise<void>;
    markSeen: InboxApi['markSeen'];
    markRead: InboxApi['markRead'];
    markUnread: InboxApi['markUnread'];
    archive: InboxApi['archive'];
    unarchive: InboxApi['unarchive'];
    remove: InboxApi['remove'];
    click: InboxApi['click'];
    markAllSeen: InboxApi['markAllSeen'];
    markAllRead: InboxApi['markAllRead'];
    archiveRead: InboxApi['archiveRead'];
    archiveAll: InboxApi['archiveAll'];
    removeAll: InboxApi['removeAll'];
    counts: InboxApi['counts'];
    getConfig: InboxApi['getConfig'];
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
export declare function useInbox(client: {
    inbox: InboxApi;
} | null | undefined, options?: UseInboxOptions): UseInbox;
