import type { ReactElement, ReactNode } from 'react';
import type { StyleProp, ViewProps, ViewStyle } from 'react-native';
import type { InboxMessage } from '@espresso-notify/core/inbox';
import type { Insets } from './safeArea';
import type { Dictionary, Translator } from './i18n';
import type { ColorMode, InboxTheme, InboxThemeOverride } from './theme';
/** What the provider tells every screen about looks and words. */
export interface InboxUi {
    colorMode: ColorMode;
    /** The scheme in use after the color mode and the system are read. */
    scheme: 'light' | 'dark';
    theme: InboxTheme;
    translator: Translator;
    /** `rtl` mirrors the layout of the screens (rows, swipe and alignment). */
    direction: 'ltr' | 'rtl';
    /** The app owns the navigation when a row is activated (see `onAction` of the provider). */
    onAction?: (message: InboxMessage) => void;
    /** The safe area the fixed bars and the sheet keep clear of. */
    insets: Insets;
}
export interface InboxUiProps {
    /** `light`, `dark` or `system` (the default): the theme follows the setting of the device. */
    colorMode?: ColorMode;
    /** Colors, radius and size of the screens, with the names of the web tokens. One set, or one for `light` and one for `dark`. */
    theme?: InboxThemeOverride;
    /** A language tag (`pt-BR`, `es`), or `auto` (the default) to follow the device. English is the fallback. */
    language?: string;
    /** Texts that replace the built-in ones, in the language in use. The content of a message is never translated. */
    messages?: Partial<Dictionary>;
    /** Overrides the direction taken from the language. */
    dir?: 'ltr' | 'rtl';
    /** Called when a row is activated. The UI still sends `click`; with this set it opens no link and the app decides where to go. */
    onAction?: (message: InboxMessage) => void;
    /** The safe area, when the app knows it better than `react-native-safe-area-context` (which is used when installed). Zero when neither. */
    safeAreaInsets?: Insets;
}
/** The language of the device, or undefined when the engine does not say. */
export declare function deviceLanguage(): string | undefined;
/**
 * The direction of the screens: the `dir` of the app, else the one of the language. With the language following the device (`auto`) and nothing
 * saying otherwise, the app's own `I18nManager` decides (an app already mirrored for Arabic mirrors the inbox, too).
 */
export declare function resolveDirection(options: {
    dir?: 'ltr' | 'rtl';
    language: string;
    translatorDir: 'ltr' | 'rtl';
    mirrored: boolean;
}): 'ltr' | 'rtl';
/** Builds the look-and-words context. */
export declare function useUiValue(props: InboxUiProps): InboxUi;
export declare const InboxUiProvider: import("react").Provider<InboxUi>;
/** The words, numbers and theme the screens use. Works without a provider (English, light theme), so a part can be used on its own. */
export declare function useInboxUi(): InboxUi;
/** The view that carries the theme and the direction. Every screen of the package renders inside one. */
export declare function InboxRoot(props: ViewProps & {
    children?: ReactNode;
    style?: StyleProp<ViewStyle>;
}): ReactElement;
