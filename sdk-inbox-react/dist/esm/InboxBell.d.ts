import type { InboxSlots } from './slots';
/** The most the badge writes; above it the badge says `99+`. */
export declare const BADGE_MAX = 99;
/** The live region says "new notification" at most once in this time (INB-21.8). */
export declare const ANNOUNCE_EVERY_MS = 5000;
export interface InboxBellProps extends Pick<InboxSlots, 'renderBell'> {
    /** Called when the bell is pressed (the popover opens its panel here; an app can navigate to its inbox page). */
    onPress?: () => void;
    /** False renders no badge and no count in the name. Default true. */
    showBadge?: boolean;
    /** With nobody identified the bell is hidden (`hide`, the default) or shown and inert (`inert`). */
    whenUnidentified?: 'hide' | 'inert';
    /** The state of the panel the bell opens, for `aria-expanded`. */
    expanded?: boolean;
    controls?: string;
    /** `dialog` when the bell opens a panel. */
    hasPopup?: 'dialog' | 'menu';
    /** Shows the badge as zero without waiting for the snapshot (the panel is open and the messages are being marked seen). */
    zeroBadge?: boolean;
    className?: string;
}
/**
 * The bell: a button with the badge (unseen or unread, by the setting, `99+` above 99) and the name "Notifications, 3 unseen". It renders nothing when the
 * inbox is unavailable, and by default nothing when nobody is identified.
 */
export declare const InboxBell: import("react").ForwardRefExoticComponent<InboxBellProps & import("react").RefAttributes<HTMLButtonElement>>;
