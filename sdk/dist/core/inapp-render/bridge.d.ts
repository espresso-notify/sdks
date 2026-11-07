import type { Ports } from '../ports';
/**
 * The bridge between a frame and the host (IAM-14.4): a closed list of five messages from the frame to the host, each carrying the version of the
 * protocol and the nonce of the instance, and one command from the host to the frame to move the focus. Anything else is ignored: an unknown type, an
 * extra field, a field of the wrong type, a wrong nonce or version, a source that is not the frame the host created.
 *
 *   frame -> host   ready                          the card is drawn
 *                   action {button_id}             a button was activated
 *                   dismiss {reason}               close_button | escape | swipe (the backdrop and the back button belong to the host)
 *                   size {height}                  the content height in CSS pixels
 *                   focus_edge {edge}              Tab left the last control (end) or Shift+Tab left the first (start)
 *   host -> frame   focus {where}                  initial | first | last
 *
 * In a React Native WebView the frame has no parent window: it posts the same messages as JSON strings through `ReactNativeWebView`, and the host
 * sends the focus command as a JSON string. Both carry the version and the nonce like on the web.
 */
export declare const BRIDGE_VERSION = 1;
export type FrameDismissReason = 'close_button' | 'escape' | 'swipe';
export type FocusEdge = 'start' | 'end';
export type FocusTarget = 'initial' | 'first' | 'last';
export type FrameMessage = {
    t: 'ready';
} | {
    t: 'action';
    button_id: string;
} | {
    t: 'dismiss';
    reason: FrameDismissReason;
} | {
    t: 'size';
    height: number;
} | {
    t: 'focus_edge';
    edge: FocusEdge;
};
export interface HostCommand {
    v: number;
    n: string;
    t: 'focus';
    where: FocusTarget;
}
/** The message of a frame, or `null` when it is not exactly one of the five. The source is checked apart, by `isFromFrame`. */
export declare function parseFrameMessage(data: unknown, nonce: string): FrameMessage | null;
/** True only for the window of the frame the host created: a message from the page, another frame or an extension is not the frame's. */
export declare function isFromFrame(source: unknown, frameWindow: unknown): boolean;
/** The command that moves the focus inside the frame. */
export declare function focusCommand(nonce: string, where: FocusTarget): HostCommand;
/**
 * The script of the frame: the only code that runs inside the sandbox. It reads the card it sits in, reports clicks, the keys that leave the dialog, the
 * height and the swipe, and obeys `focus`. It makes no request and builds no code: a scan test fails when the text holds a network or code-building API.
 */
export declare function frameScript(nonce: string): string;
export interface ReadyWatchdog {
    /** The frame answered `ready`. False when the time was already over (a late answer is ignored). */
    ready(): boolean;
    /** The frame was removed for another reason. */
    cancel(): void;
}
/** If `ready` does not arrive in 2 seconds the host removes the frame and reports `render_timeout`, with no impression (IAM-14.5). */
export declare function createReadyWatchdog(ports: Pick<Ports, 'setTimer' | 'clearTimer'>, onTimeout: () => void, seconds?: number): ReadyWatchdog;
