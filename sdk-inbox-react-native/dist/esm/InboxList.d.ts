import type { ReactElement } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import type { InboxBulkFilter, InboxFilter, InboxMessage } from '@espresso-notify/core/inbox';
import type { InboxSlots } from './slots';
import type { InboxTab } from './tabs';
export interface InboxListProps extends InboxSlots {
    /** The feed of the core to show (the id of a tab, or `all`). */
    feed?: string;
    /** The query that fills the feed, when it does not exist yet (the filter of the tab). */
    filter?: InboxFilter;
    /** The tab the list shows. */
    tab?: InboxTab | null;
    /** The categories and severities the bulk actions are limited to (those of the tab). */
    bulkFilter?: InboxBulkFilter;
    /** Shows the bar of bulk actions and the selection mode (the screen does; the sheet may not). Default false. */
    bulkActions?: boolean;
    onAction?: (message: InboxMessage) => void;
    style?: StyleProp<ViewStyle>;
}
/** How far from the end of the list, as a share of its height, the next page is asked for. */
export declare const END_REACHED_THRESHOLD = 0.6;
export declare const SKELETON_ROWS = 3;
/**
 * The messages of one feed: a virtualized `FlatList` with pull to refresh and the next page near the end, the states (loading, empty, error, out of
 * date, nobody identified), and, on the screen, the bar of bulk actions with the selection mode (INB-22.2, INB-22.10).
 */
export declare function InboxList(props: InboxListProps): ReactElement | null;
