import type { InAppControl } from "../core/inapp/controller";
/**
 * What the page tells the in-app messages without the app calling anything (IAM-18.4, IAM-18.6): the address of the page when a single-page app changes
 * it (`pushState`, `replaceState`, `popstate`), the push the service worker hands over while a page is open, and the click on a notification.
 *
 * The history is wrapped, not replaced: the original method runs first and its result is returned, so a router that calls it is not affected. The
 * wrapper is taken off when the messages are cleared, unless another script wrapped it again meanwhile; then it only stops reporting.
 */
export interface WebWiringOptions {
    win: Window;
    control: Pick<InAppControl, "urlChanged" | "pushReceived" | "pushOpened">;
}
export declare function attachWebWiring(options: WebWiringOptions): () => void;
