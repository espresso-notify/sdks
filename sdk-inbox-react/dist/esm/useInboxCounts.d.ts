import type { InboxCount, InboxNamedFilter } from '@espresso-notify/core/inbox';
export interface InboxCountsResult {
    /** The numbers by filter name; empty while loading and when the request failed. */
    counts: Readonly<Record<string, InboxCount>>;
    loading: boolean;
    /** True when the counts request failed: show no number and no alarm, the list keeps working (INB-21.13). */
    failed: boolean;
}
/**
 * The numbers of the tabs, from one `counts` call for all the filters. It asks again when the totals of the bell change (a message arrived,
 * was read or archived). The key of the filters decides, so pass a stable list or a new array each render, both work.
 */
export declare function useInboxCounts(filters: InboxNamedFilter[]): InboxCountsResult;
