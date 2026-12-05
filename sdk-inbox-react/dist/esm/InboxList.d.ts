import type { ReactElement } from 'react';
import type { InboxBulkFilter, InboxFilter, InboxMessage } from '@espresso-notify/core/inbox';
import type { InboxSlots } from './slots';
import type { InboxTab } from './tabs';
export interface InboxListProps extends InboxSlots {
    /** The feed of the core to show (the id of a tab, or `all`). */
    feed?: string;
    /** The query that fills the feed, when it does not exist yet (the filter of the tab). */
    filter?: InboxFilter;
    /** The tab the list shows, for the empty slot. */
    tab?: InboxTab | null;
    /** The categories and severities the bulk actions are limited to (those of the tab). */
    bulkFilter?: InboxBulkFilter;
    /** Shows the bar of bulk actions and the selection mode (the full page does; the dropdown does not). */
    bulkActions?: boolean;
    onAction?: (message: InboxMessage) => void;
    /** The element that scrolls; found by looking up the tree when absent, and the window when none scrolls. */
    scrollParent?: () => HTMLElement | Window | null;
    id?: string;
    className?: string;
}
/** The next page is asked for when the end of the list is this close to the end of the screen. */
export declare const NEAR_END_PX = 320;
/**
 * The messages of one feed: infinite scroll with a "Load more" button as the accessible alternative, windowing above 100 rows, and, on the full
 * page, the bar of bulk actions with the selection mode.
 */
export declare function InboxList(props: InboxListProps): ReactElement | null;
