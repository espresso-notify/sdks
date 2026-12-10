export interface Insets {
    top: number;
    bottom: number;
    left: number;
    right: number;
}
export declare const NO_INSETS: Insets;
/**
 * The safe area the screens keep clear of. The app's own `safeAreaInsets` (provider prop) win; then the insets of `react-native-safe-area-context`
 * when it is installed and has a provider; otherwise zero, which is right for a screen that sits inside the app's own safe area.
 */
export declare function useInsets(own?: Insets): Insets;
