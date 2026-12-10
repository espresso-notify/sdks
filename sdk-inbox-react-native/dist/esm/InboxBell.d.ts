import type { ReactElement } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import type { InboxSlots } from './slots';
export { BADGE_MAX } from './primitives';
/** The screen reader says "new notification" at most once in this time. */
export declare const ANNOUNCE_EVERY_MS = 5000;
export interface InboxBellProps extends Pick<InboxSlots, 'renderBell'> {
    /** Called when the bell is pressed (open the sheet here, or navigate to the inbox screen of the app). */
    onPress?: () => void;
    /** False renders no badge and no count in the name. Default true. */
    showBadge?: boolean;
    /** With nobody identified the bell is hidden (`hide`, the default) or shown and inert (`inert`). */
    whenUnidentified?: 'hide' | 'inert';
    /** The state of the sheet the bell opens, for the accessibility state. */
    expanded?: boolean;
    /** Shows the badge as zero without waiting for the snapshot (the sheet is open and the messages are being marked seen). */
    zeroBadge?: boolean;
    style?: StyleProp<ViewStyle>;
    testID?: string;
}
/**
 * The bell: a 44 dp button with the badge (unseen or unread, by the setting, `99+` above 99) and the name "Notifications, 3 unseen". It renders nothing when
 * the inbox is unavailable, and by default nothing when nobody is identified.
 */
export declare function InboxBell(props: InboxBellProps): ReactElement | null;
