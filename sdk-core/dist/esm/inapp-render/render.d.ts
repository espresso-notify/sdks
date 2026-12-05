import type { BundleKit, DeviceFacts, InAppDocument } from '../inapp/types';
/**
 * The one pure function that turns a document into markup (IAM-14.1, IAM-15, IAM-26): `renderMessage(document, kit, env)`. The web host, the React
 * Native host and the preview of the dashboard all call it, so a message looks the same in the three (IAM-05.5). It reads no global, draws no random
 * value and reads no clock: the same arguments give the same bytes.
 *
 * What it produces is the card of the message, not the page that holds it: a fragment (`css` plus `body`). The page (the Content-Security-Policy,
 * the script that talks to the host) is built by `buildFrameDocument`. The backdrop, the position on the screen and the animation of the frame are
 * the host's.
 *
 * Every piece of text goes through `escapeText`; the only classes, ids and attributes written are made of constants, of a block id that matched
 * the id pattern and of a colour token that is one of the nine.
 */
/** The host never lets a message grow past this share of the window height; the card scrolls inside itself beyond it (IAM-15.5). */
export declare const INAPP_MAX_HEIGHT_RATIO = 0.9;
/** Below this width of the container the two columns stack (IAM-15.6). */
export declare const INAPP_COLUMNS_STACK_PX = 420;
/** The width of a card when the document does not say (the modal of the mockups, S-IAM-23). */
export declare const INAPP_DEFAULT_MAX_WIDTH = 480;
export type ThemeChoice = 'light' | 'dark' | 'auto';
export interface RenderEnv {
    /** BCP-47 tag of the device, e.g. `pt-BR`. */
    locale?: string;
    /**
     * The theme the app or the system asks for. `auto` (the default) lets the frame follow the system through `prefers-color-scheme`. The `theme_mode`
     * of the kit wins over it when it is `light` or `dark` (IAM-03.9).
     */
    theme?: ThemeChoice;
    /** Reduce motion: no entrance animation is written at all (IAM-15.4). */
    reducedMotion?: boolean;
    /** The name of the campaign: the accessible name of a message with no title (IAM-15.1). */
    campaignName?: string;
    /** What the buttons depend on: a permission already granted hides its button, a denied one changes its label (IAM-16). */
    device?: DeviceFacts;
    /** Image bytes by asset id, as `data:` addresses. */
    images?: Record<string, string>;
    /** `fail` (default) refuses a message whose image is not in `images`; `placeholder` draws an empty box (the preview of an unsent image). */
    onMissingImage?: 'fail' | 'placeholder';
    /** Values of the `{{name|"fallback"}}` variables (IAM-05.3): a string, a number or a boolean; anything else counts as no value. */
    variables?: Record<string, unknown>;
    /** Values of the `{{event.name|"fallback"}}` variables. */
    event?: Record<string, unknown>;
}
export interface RenderedMessage {
    format: InAppDocument['format'];
    /** The language of the texts that were drawn, and its direction. */
    lang: string;
    dir: 'ltr' | 'rtl';
    css: string;
    body: string;
    /** The width of the card in CSS pixels (the host sizes the frame with it). */
    maxWidth: number;
    /** 0 to 1: how dark the backdrop behind a modal or a sheet is. */
    backdropOpacity: number;
    /** The id of the first title, or `null` when the card is named by the campaign. */
    labelledBy: string | null;
    /** The theme that was resolved for the frame: a forced one or `auto`. */
    theme: ThemeChoice;
    /** What the message allows, for the host to wire. */
    dismiss: {
        mode: 'dismissible' | 'blocking';
        backdrop: boolean;
        escape: boolean;
        swipe: boolean;
    };
    /** The ids of the buttons that were drawn, in reading order. */
    buttons: string[];
    /** The accessible name of the card when it has no title (already escaped), else empty. */
    label: string;
    /** The text of the first title, or the name of the campaign (already escaped): the `<title>` of the page that holds the card. */
    title: string;
}
/** The tag of `locales` that fits the device: the exact tag first, then the first with the same language (in sorted order), else `null`. */
export declare function pickLocale(locales: InAppDocument['locales'] | undefined, deviceLocale: string | undefined): string | null;
export declare function renderMessage(doc: InAppDocument, kit: BundleKit | undefined, env?: RenderEnv): RenderedMessage;
/** The fragment as one string: the stylesheet and the card. What the golden fixtures compare and what the preview of the dashboard injects. */
export declare function renderToString(rendered: RenderedMessage): string;
