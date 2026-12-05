import type { ReactElement } from 'react';
import type { InboxMessage } from '@espresso-notify/core/inbox';
export interface InboxItemProps {
    message: InboxMessage;
    /**
     * The app owns what happens when a row is activated: the UI still sends `click`, but opens no link (INB-21.6). Falls back to the `onAction`
     * of the provider.
     */
    onAction?: (message: InboxMessage) => void;
    /** In selection mode: the row shows a checkbox and activating it toggles the selection instead of opening the message. */
    selection?: {
        selected: boolean;
        onToggle: () => void;
    };
    /** Place in the list, for a screen reader when the rows in view are only part of the list. */
    position?: {
        index: number;
        size: number;
    };
    /** Renders a `div` instead of a `li`, to be placed inside a row of your own (`renderDefault` of the item slot). */
    bare?: boolean;
}
/** One message of the inbox: unread dot, severity, image, title, body, time and the actions menu. Place it in a `<ul>`. */
export declare function InboxItem(props: InboxItemProps): ReactElement;
