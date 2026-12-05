import type { HTMLAttributes, ReactElement, ReactNode } from 'react';
import type { InboxMessage } from '@espresso-notify/core/inbox';
import type { Dictionary, Translator } from './i18n';
import type { ColorMode } from './tokens';
/** What the provider tells every screen about looks and words. */
export interface InboxUi {
    colorMode: ColorMode;
    translator: Translator;
    /** The app owns the navigation when a row is activated (see `onAction` of the provider). */
    onAction?: (message: InboxMessage) => void;
    /** How a row opens its link; the page navigates in the same tab by default. A single-page app passes its router here. */
    navigate?: (url: string) => void;
}
export interface InboxUiProps {
    /** `light`, `dark` or `system` (the default): the theme follows the preference of the system. */
    colorMode?: ColorMode;
    /** A language tag (`pt-BR`, `es`), or `auto` (the default) to follow the browser after mount. English is the fallback. */
    language?: string;
    /** Texts that replace the built-in ones, in the language in use. The content of a message is never translated. */
    messages?: Partial<Dictionary>;
    /** Overrides the direction taken from the language. */
    dir?: 'ltr' | 'rtl';
    /** Called when a row is activated. The UI still sends `click`; with this set it opens no link and the app decides where to go. */
    onAction?: (message: InboxMessage) => void;
    /** How a row opens its link; the page navigates in the same tab by default. A single-page app passes its router here. */
    navigate?: (url: string) => void;
}
/** Builds the look-and-words context. `auto` reads the browser language only after mount, so a server render and the first client render agree. */
export declare function useUiValue(props: InboxUiProps): InboxUi;
export declare const InboxUiProvider: import("react").Provider<InboxUi>;
/** The words, numbers and theme the screens use. Works without a provider (English, system theme), so a part can be used on its own. */
export declare function useInboxUi(): InboxUi;
/** The element that carries the theme: the class the stylesheet scopes to, the color mode, the language and the direction. */
export declare function InboxRoot(props: HTMLAttributes<HTMLDivElement> & {
    children?: ReactNode;
    as?: 'div' | 'section' | 'span';
}): ReactElement;
