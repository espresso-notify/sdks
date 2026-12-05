import { CoreError } from '../http';
import type { TokenSource } from '../identity';
import type { FetchLike, Ports } from '../ports';
import type { LifecycleHooks } from '../session';
import type { StorageAdapter } from '../storage';
import type { ChannelFactory } from '../sync';
import type { Hint, Transport } from '../transport';
/** Every failure of the inbox: a machine-readable `code`, the HTTP `status` (0 for the network) and never a text for the user (INB-17.7). */
export declare class InboxError extends CoreError {
    /** Set when a call that sends its ids in several requests stopped at a refusal: how many of the ids were not changed (the refused request and the ones after it). */
    remaining?: number;
    constructor(code: string, status: number, retryAfterSeconds?: number);
}
export type InboxSeverity = 'none' | 'low' | 'medium' | 'high';
export type InboxState = 'active' | 'unseen' | 'unread' | 'read' | 'archived';
/** A saved query: the state of the message, its categories and its severities. */
export interface InboxFilter {
    state?: InboxState;
    category?: string[];
    severity?: InboxSeverity[];
}
/** The filter of a bulk action: the active messages of these categories and severities. */
export type InboxBulkFilter = Pick<InboxFilter, 'category' | 'severity'>;
export interface InboxMessage {
    id: string;
    notificationId: number | null;
    title: string;
    body: string;
    imageUrl: string;
    webUrl: string;
    data: Record<string, unknown>;
    category: string;
    severity: InboxSeverity;
    actions: unknown[];
    seen: boolean;
    seenAt: string | null;
    read: boolean;
    readAt: string | null;
    clicked: boolean;
    clickedAt: string | null;
    archived: boolean;
    pinned: boolean;
    resolvedAction: string | null;
    createdAt: string;
    expiresAt: string;
}
export type InboxFeedStatus = 'idle' | 'loading' | 'loadingMore' | 'ready' | 'error';
export interface InboxFeedState {
    items: readonly InboxMessage[];
    hasMore: boolean;
    status: InboxFeedStatus;
    /** True while the items come from the cache and no refresh has succeeded since. */
    stale: boolean;
}
export interface InboxCount {
    unseen: number;
    unread: number;
    total: number;
}
/** The state the screens read. A new object only when the content changed, so `useSyncExternalStore` renders once per change (INB-17.8). */
export interface InboxSnapshot {
    readonly feeds: Readonly<Record<string, InboxFeedState>>;
    readonly unseen: number;
    readonly unread: number;
    /** The number the bell shows, by the `badge` setting. */
    readonly badge: number;
    readonly capped: boolean;
    /** The numbers of the tabs asked in the last `counts` call. */
    readonly counts: Readonly<Record<string, InboxCount>>;
    readonly status: 'idle' | 'loading' | 'ready' | 'error';
    /** The `code` of the last failed refresh, or null. */
    readonly error: string | null;
}
export interface InboxConfig {
    badge: 'unseen' | 'unread';
    pageSize: number;
    retentionDays: number;
    maxTabs: number;
    features: {
        realtime: boolean;
        actions: boolean;
        pin: boolean;
    };
    tabs: Array<{
        id: string;
        names: Record<string, string>;
        filter: InboxFilter;
    }>;
    appearance: unknown;
}
export interface InboxNamedFilter extends InboxFilter {
    name: string;
}
export interface InboxCounts {
    counts: Record<string, InboxCount>;
    capped: boolean;
}
export interface InboxSummary {
    unseen: number;
    unread: number;
    capped: boolean;
}
export interface InboxClientOptions {
    baseUrl: string;
    /** The public key (`pk_...`) of the project. */
    projectKey: string;
    /** The identity token of the app: `get` for every request, `renew` once after a 401 `identity_token_expired`. */
    tokenSource: TokenSource;
    user?: string | null;
    /** Where the cache and the offline queue are kept. Without one the client works from memory. */
    storage?: StorageAdapter;
    transport?: Transport;
    /** `(name) => new BroadcastChannel(name)` on the web; absent elsewhere. */
    broadcast?: ChannelFactory;
    fetch?: FetchLike;
    clock?: Partial<Pick<Ports, 'now' | 'setTimer' | 'clearTimer' | 'random' | 'uuid'>>;
    /** Foreground, background and network hooks of the host (visibilitychange and online; AppState and the network listener). */
    lifecycle?: LifecycleHooks;
    pageSize?: number;
    /** What the bell counts; the setting of the project when absent. */
    badge?: 'unseen' | 'unread';
    /** Headers sent on every request (the SDK version). */
    headers?: Record<string, string>;
    /** Told a code when something was lost without an error to the app (`queue_overflow`). */
    onWarning?(code: string): void;
}
export interface InboxClient {
    /** Fetches the first page of a feed and the summary; with no feed, the first page of every feed. A `filter` saves the query under the name. */
    refresh(feed?: string, filter?: InboxFilter): Promise<void>;
    loadMore(feed?: string): Promise<void>;
    summary(): Promise<InboxSummary>;
    counts(filters: InboxNamedFilter[]): Promise<InboxCounts>;
    markSeen(ids: string | string[]): Promise<void>;
    markRead(ids: string | string[]): Promise<void>;
    markUnread(ids: string | string[]): Promise<void>;
    archive(ids: string | string[]): Promise<void>;
    unarchive(ids: string | string[]): Promise<void>;
    remove(ids: string | string[]): Promise<void>;
    click(id: string): Promise<void>;
    markAllSeen(filter?: InboxBulkFilter): Promise<void>;
    markAllRead(filter?: InboxBulkFilter): Promise<void>;
    /**
     * Archives the read messages. Resolves with the ids of the messages that call archived, at most 500 (the API lists them, so an "Undo" can restore
     * all of them, loaded or not); when the request waits in the offline queue, with the ids the screen archived at once.
     */
    archiveRead(filter?: InboxBulkFilter): Promise<string[]>;
    /** Archives every active message; resolves with the ids it archived like `archiveRead`. */
    archiveAll(filter?: InboxBulkFilter): Promise<string[]>;
    /** Deletes for good; rejects with `confirmation_required` unless `confirm` is true. */
    removeAll(options: {
        confirm: boolean;
        filter?: InboxBulkFilter;
    }): Promise<void>;
    getConfig(): Promise<InboxConfig>;
    /** Tells the client why fresh data may be needed (a push arrived, the app came back, the inbox opened). Resolves when the refresh it caused is done. */
    hint(hint: Hint): Promise<void>;
    /**
     * Binds the inbox to a person; another user or null clears the cache, the queue and the memory of the previous one, also what an earlier run stored.
     * Call `setUser(null)` for a sign out only: while the session of the app is still loading, make the client with no `user` and wait.
     */
    setUser(externalId: string | null): void;
    subscribe(listener: () => void): () => void;
    getSnapshot(): InboxSnapshot;
    destroy(): void;
}
