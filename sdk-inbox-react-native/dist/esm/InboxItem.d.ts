import type { ReactElement } from 'react';
import type { InboxMessage } from '@espresso-notify/core/inbox';
/** The swipe is let go for good at this share of the width of the row (INB-22.8). */
export declare const SWIPE_RELEASE = 0.5;
/** A drag counts as a swipe once it is this far sideways and clearly more sideways than vertical. */
export declare const SWIPE_START_PX = 12;
export interface InboxItemProps {
    message: InboxMessage;
    /** The app owns what happens when a row is activated: the UI still sends `click`, but opens no link (INB-22.6). Falls back to the `onAction` of the provider. */
    onAction?: (message: InboxMessage) => void;
    /** In selection mode: the row shows a checkbox and activating it toggles the selection instead of opening the message. */
    selection?: {
        selected: boolean;
        onToggle: () => void;
    };
    /** Turns the swipe off (the list does it while it selects). Default on. */
    swipe?: boolean;
}
/** One message of the inbox: unread dot, severity, image, title, body and time, with swipe to archive and the same actions for a screen reader. */
export declare function InboxItem(props: InboxItemProps): ReactElement;
