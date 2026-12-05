import type { ReactElement } from 'react';
import type { InboxMessage } from '@espresso-notify/core/inbox';
import type { InboxSlots } from './slots';
export interface InboxPageProps extends InboxSlots {
    /** The app owns the navigation when a row is activated: `click` is still sent, no link is opened. */
    onAction?: (message: InboxMessage) => void;
    /** The level of the title (default 1; use 2 when the page has its own title). */
    headingLevel?: 1 | 2 | 3;
    /** Replaces the title text. */
    title?: string;
    /** False takes the bar of bulk actions and the selection mode off (default true). */
    bulkActions?: boolean;
    className?: string;
}
/** The full inbox page: title, tabs, the bar of bulk actions and the list with its states. It renders nothing when the inbox is off for the project. */
export declare function InboxPage(props: InboxPageProps): ReactElement | null;
