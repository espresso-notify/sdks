import type { BundleKit, DeviceFacts, DismissReason, InAppDocument } from '../inapp/types';
import type { FrameDismissReason, FrameMessage } from './bridge';
import type { RenderedMessage } from './render';
/**
 * What the two hosts (web iframe, React Native WebView) share: the request to show a message, the sink the host reports to, the preparation of the
 * frame, the rules for what a frame may ask for, and the object handed to a custom renderer (IAM-14.8). The hosts only draw and wire events.
 */
/** Everything a host needs to show one message. The wiring builds it from the request of the scheduler and the cache. */
export interface ShowRequest {
    /** The document of the message (named `content` as in the request of the scheduler: the import guard of the core reserves the word `document`). */
    content: InAppDocument;
    kit?: BundleKit;
    campaignName?: string;
    /** The images of the document as `data:` addresses, by asset id; a missing one is `render_timeout` (IAM-14.5). */
    images: Record<string, string>;
    variables?: Record<string, unknown>;
    event?: Record<string, unknown>;
    device: DeviceFacts;
    /** The theme the app forces (`colorScheme`); the system's otherwise. */
    colorScheme?: 'light' | 'dark';
    /** Seconds until the message closes by itself, or 0; the scheduler runs the timer. */
    autoDismissSeconds?: number;
}
/** What a host tells the engine. The scheduler implements all of it, `runButton` is the action executor. */
export interface HostSink {
    reportDisplayed(): void;
    reportRenderFailed(code: string): void;
    reportError(code: string): void;
    dismiss(reason: DismissReason): void;
    setInteraction(active: boolean): void;
    setScreenReader(on: boolean): void;
    runButton(buttonId: string): void;
}
/** The host cannot show the message; `code` is what the `error` event carries. */
export declare class HostRefusal extends Error {
    readonly code: string;
    constructor(code: string, detail?: string);
}
export interface PreparedFrame {
    rendered: RenderedMessage;
    nonce: string;
    html: string;
}
/**
 * Renders the message and builds the page of its frame with a nonce made for this frame. An image that is not in the cache is `render_timeout` (the
 * message is never shown half-drawn, IAM-14.5); a document the renderer refuses is `render_invalid`.
 */
export declare function prepareFrame(request: ShowRequest, random: () => number, options?: {
    reducedMotion?: boolean;
}): PreparedFrame;
/** Whether the message allows this dismissal: the close control always, Escape and the swipe only when the document says so. */
export declare function frameDismissAllowed(reason: FrameDismissReason, rendered: RenderedMessage): boolean;
/**
 * The messages that act on the engine: a button the card drew is run, a dismissal the message allows is reported. `ready`, `size` and `focus_edge`
 * belong to the host. Returns whether the engine was told.
 */
export declare function routeFrameMessage(message: FrameMessage, rendered: RenderedMessage, sink: HostSink): boolean;
/** The height of the frame: the content, but never more than 90% of the window (the card scrolls inside itself beyond it, IAM-15.5). */
export declare function cappedHeight(contentHeight: number, viewportHeight: number): number;
export interface CustomRenderPayload {
    /** The document with the language chosen and the variables filled in (plain text, not escaped: the renderer of the app draws it). */
    'document': InAppDocument;
    /** The value each variable took, by `name` or `event.name`. */
    variables: Record<string, string>;
    /** The tokens of the kit, `{light, dark}` by name, with the product default for what the kit does not carry. */
    kit: {
        tokens: Record<string, {
            light: string;
            dark: string;
        }>;
        radius?: number;
        font_stack?: string;
        theme_mode?: string;
    };
    /** The `data` of the document. */
    data: Record<string, unknown> | null;
}
/** What the renderer of the app calls to tell the engine what happened on its screen. */
export interface CustomRenderControls {
    /** The message is on the screen: the impression is recorded. */
    displayed(): void;
    /** A button was activated: its action runs. */
    action(buttonId: string): void;
    /** The message is gone (default reason: `programmatic`). */
    dismiss(reason?: DismissReason): void;
}
export type CustomRenderer = (payload: CustomRenderPayload, controls: CustomRenderControls) => void;
/**
 * Hands the message to the renderer of the app instead of a frame. Returns false when no renderer is registered (the host draws its own), true when
 * the renderer took it; a renderer that throws, or a document that cannot be resolved, is `render_invalid` and the message is not shown.
 */
export declare function runCustomRenderer(renderer: CustomRenderer | null | undefined, request: ShowRequest, sink: HostSink): boolean;
/** The object a renderer registered with `registerRenderer(fn)` receives instead of a frame. Throws `RenderInvalid` like the renderer does. */
export declare function customRenderPayload(request: ShowRequest): CustomRenderPayload;
