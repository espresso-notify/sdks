import type { ReactElement, ReactNode } from 'react';
import type { InboxMessage } from '@espresso-notify/core/inbox';
import type { InboxSlots } from './slots';
/** The sheet is this share of the height of the window (INB-22.3). */
export declare const SHEET_HEIGHT = 0.9;
/** A drag down past this share of the height of the sheet closes it. */
export declare const SHEET_CLOSE_DRAG = 0.3;
/** On a tablet the sheet is at most this wide, centered (INB-22.9). */
export declare const SHEET_MAX_WIDTH = 640;
export interface InboxSheetProps extends InboxSlots {
    open: boolean;
    onClose: () => void;
    /** The feed whose messages are marked seen when the sheet opens. Default: the feed of the selected tab. */
    feed?: string;
    /** The app owns the navigation when a row is activated: `click` is still sent, no link is opened. */
    onAction?: (message: InboxMessage) => void;
    /** What the sheet shows under its header. Absent: the tabs and the list of the inbox. */
    children?: ReactNode;
    testID?: string;
}
/**
 * The inbox as a bottom sheet over a `Modal` (INB-22.3): 90% of the window, closed by a drag past 30% of its height, by the back action of the system
 * and by the backdrop. It respects the safe area, rises above the keyboard, stays under 640 dp wide on a tablet, and marks the messages in view as
 * seen, in one request, when it opens.
 */
export declare function InboxSheet(props: InboxSheetProps): ReactElement | null;
