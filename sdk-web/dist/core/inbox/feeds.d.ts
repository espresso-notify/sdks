import { Http } from '../http';
import type { InboxStore } from './store';
import { InboxConfig, InboxCounts, InboxError, InboxFilter, InboxMessage, InboxNamedFilter, InboxSummary } from './types';
export declare function toInboxError(e: unknown): InboxError;
/** The message as the API sends it (snake_case), as the screens read it (camelCase). */
export declare function toMessage(r: any): InboxMessage;
export interface Feeds {
    refresh(feed: string, filter?: InboxFilter): Promise<void>;
    loadMore(feed: string): Promise<void>;
    summary(): Promise<InboxSummary>;
    counts(filters: InboxNamedFilter[]): Promise<InboxCounts>;
    config(): Promise<InboxConfig>;
}
export declare const DEFAULT_FEED = "all";
/**
 * Saved queries over the store: each feed is a filter, a cursor and a list of ids, so a message in two feeds is one object (INB-17.3). Answers
 * that come back after the user changed or the list was started over are dropped by the `alive` check.
 */
export declare function createFeeds(deps: {
    http: Http;
    store: InboxStore;
    pageSize: number;
    alive(): () => boolean;
}): Feeds;
