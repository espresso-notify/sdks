import type { ReactElement } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import type { InboxMessage } from '@espresso-notify/core/inbox';
import type { InboxSlots } from './slots';
/** On a tablet the list is at most this wide, centered (INB-22.9). */
export declare const SCREEN_MAX_WIDTH = 720;
export interface InboxScreenProps extends InboxSlots {
    /** The app owns the navigation when a row is activated: `click` is still sent, no link is opened. */
    onAction?: (message: InboxMessage) => void;
    /** Replaces the title text. */
    title?: string;
    /** False takes the title off, for a screen that has its own header (a navigation bar). Default true. */
    showTitle?: boolean;
    /** False takes the bar of bulk actions and the selection mode off. Default true. */
    bulkActions?: boolean;
    /** False when the screen already sits inside the safe area of the app. Default true: the screen keeps clear of the insets itself. */
    safeArea?: boolean;
    style?: StyleProp<ViewStyle>;
}
/** The full inbox screen: title, tabs, the bar of bulk actions and the list with its states. It renders nothing when the inbox is off for the project. */
export declare function InboxScreen(props: InboxScreenProps): ReactElement | null;
