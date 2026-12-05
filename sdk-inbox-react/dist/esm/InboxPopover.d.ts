import type { ReactElement, ReactNode } from 'react';
import type { InboxMessage } from '@espresso-notify/core/inbox';
import type { InboxBellProps } from './InboxBell';
import type { InboxSlots } from './slots';
export interface InboxPopoverProps extends InboxSlots, Pick<InboxBellProps, 'showBadge' | 'whenUnidentified' | 'className'> {
    /** The app owns the navigation when a row is activated. */
    onAction?: (message: InboxMessage) => void;
    open?: boolean;
    defaultOpen?: boolean;
    onOpenChange?: (open: boolean) => void;
    /** The footer link "View all" is shown when the app gives where it goes. */
    viewAllHref?: string;
    onViewAll?: () => void;
    /** On a phone the sheet closes with the back action of the browser (default true). */
    closeOnBack?: boolean;
    /** Replaces the list of the panel. */
    children?: ReactNode;
}
/**
 * The bell with its panel. Under 640 px the panel is a full-height sheet with dialog semantics, a focus trap and safe-area padding; above it
 * is a dropdown anchored to the bell. Opening it shows the badge at zero at once and marks the visible messages seen in one request.
 */
export declare function InboxPopover(props: InboxPopoverProps): ReactElement | null;
