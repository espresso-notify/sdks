import type { ReactElement } from 'react';
import type { TextStyle, ViewStyle } from 'react-native';
/** The smallest touch target, in dp, on both platforms (INB-22.4). */
export declare const MIN_TARGET = 44;
/** The most the badge writes; above it the badge says `99+`. */
export declare const BADGE_MAX = 99;
/** The counter on the bell and on the tabs. The accessible name of the control carries the number, so the badge itself is hidden from a screen reader. */
export declare function Badge(props: {
    count: number;
    max?: number;
    style?: ViewStyle;
    textStyle?: TextStyle;
    testID?: string;
    maxFontSizeMultiplier?: number;
}): ReactElement;
/** The mark of an unread message. It is decoration: the row's label says "unread". */
export declare function UnreadDot(props: {
    style?: ViewStyle;
}): ReactElement;
