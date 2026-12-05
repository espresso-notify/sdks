import type { ReactElement } from 'react';
import type { InboxSlots } from './slots';
import type { InboxTab } from './tabs';
export interface InboxTabsProps extends Pick<InboxSlots, 'renderTabs'> {
    tabs: InboxTab[];
    /** The id of the selected tab. */
    value: string;
    onChange: (id: string) => void;
    /** The id of the element the tabs control (the list), for `aria-controls`. */
    controls?: string;
}
/**
 * The tab bar: one button per tab with its count, a roving focus moved by the arrow keys, and a row that scrolls inside its own container when the
 * tabs do not fit. It is not drawn when there is one tab. A count that failed shows no number (INB-21.13).
 */
export declare function InboxTabs(props: InboxTabsProps): ReactElement | null;
