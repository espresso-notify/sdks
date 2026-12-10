import type { ReactElement, ReactNode } from 'react';
import type { InboxMessage } from '@espresso-notify/core/inbox';
import type { InboxBellProps } from './InboxBell';
export interface InboxBellSheetProps extends Omit<InboxBellProps, 'onPress' | 'expanded' | 'zeroBadge'> {
    /** What the sheet shows under its header. Absent: the tabs and the list of the inbox. */
    children?: ReactNode;
    /** The app owns the navigation when a row is activated. */
    onAction?: (message: InboxMessage) => void;
    /** Called when the bell is pressed, before the sheet opens. */
    onOpen?: () => void;
}
/** The bell and the sheet it opens, wired together: the badge reads zero while the sheet is open and the messages are being marked seen. */
export declare function InboxBellSheet(props: InboxBellSheetProps): ReactElement;
