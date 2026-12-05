import type { InboxCount, InboxFeedStatus, InboxFilter, InboxMessage, InboxSnapshot } from './types';
/** Whether a message belongs in a feed: archived or not, the categories and the severities. unseen/unread/read re-apply at the next refresh. */
export declare function inFeed(f: InboxFilter, m: InboxMessage): boolean;
/** Whether the server counts the message for the filter: the strict state, as the counts route reads it. */
export declare function counted(f: InboxFilter, m: InboxMessage): boolean;
export interface Delta {
    unseen: number;
    unread: number;
    tabs: Record<string, InboxCount>;
}
export interface CacheRecord {
    v: 1;
    feeds: Record<string, {
        filter: InboxFilter;
        items: InboxMessage[];
        cursor: string | null;
    }>;
    unseen: number;
    unread: number;
    capped: boolean;
}
export declare const CACHE_MESSAGES = 50;
interface Feed {
    filter: InboxFilter;
    ids: string[];
    cursor: string | null;
    hasMore: boolean;
    status: InboxFeedStatus;
    stale: boolean;
    /** Raised by every reset of the list, so an answer that comes back late is dropped. */
    gen: number;
}
export interface InboxStore {
    subscribe(listener: () => void): () => void;
    getSnapshot(): InboxSnapshot;
    get(id: string): InboxMessage | undefined;
    all(): InboxMessage[];
    feed(id: string): Readonly<Feed> | undefined;
    feedIds(): string[];
    /** The feed under that name; a different filter starts the list over. */
    ensureFeed(id: string, filter: InboxFilter): Readonly<Feed>;
    setStatus(id: string, status: InboxFeedStatus): void;
    /** Puts a page into a feed: `append` adds after the loaded ones without repeating an id. */
    setPage(id: string, items: InboxMessage[], cursor: string | null, append: boolean): void;
    setSummary(unseen: number, unread: number, capped: boolean): void;
    setCounts(filters: Array<InboxFilter & {
        name: string;
    }>, counts: Record<string, InboxCount>, capped: boolean): void;
    countFilters(): Array<InboxFilter & {
        name: string;
    }>;
    setError(code: string | null): void;
    setStatusAll(status: InboxSnapshot['status']): void;
    setBadge(mode: 'unseen' | 'unread'): void;
    /** Replaces a message (or removes it with null) and returns the one that was there. */
    replace(id: string, next: InboxMessage | null): InboxMessage | undefined;
    /** What a change of one message does to the counts of the bell and of the tabs. */
    deltaOf(before: InboxMessage | undefined, after: InboxMessage | undefined): Delta;
    adjust(delta: Delta, sign: 1 | -1): void;
    batch(fn: () => void): void;
    toCache(): CacheRecord;
    /** Puts a cache record in: `fresh` for what another tab just fetched, otherwise it comes back as stale and only into feeds with nothing yet. */
    hydrate(record: CacheRecord, fresh?: boolean): void;
    reset(): void;
}
export declare function createInboxStore(options?: {
    badge?: 'unseen' | 'unread';
}): InboxStore;
export {};
