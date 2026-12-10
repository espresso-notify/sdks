import type { ReactElement } from 'react';
import type { InboxTab } from './tabs';
import type { InboxSlots } from './slots';
export interface InboxTabsProps extends Pick<InboxSlots, 'renderTabs'> {
    tabs: InboxTab[];
    /** The id of the selected tab. */
    value: string;
    onChange: (id: string) => void;
}
/** The tab on Android is at least 48 dp tall, as the platform asks; on iOS it is 44 (INB-22.9). */
export declare const tabHeight: () => number;
/**
 * The tab bar: one tab per tab of the project with its count, in a row that scrolls inside its own container when the tabs do not fit. It is not
 * drawn when there is one tab. A count that failed shows no number (INB-22.2).
 */
export declare function InboxTabs(props: InboxTabsProps): ReactElement | null;
