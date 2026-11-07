import type { Ports } from '../core/ports';
import type { FocusEdge, HostSink, RenderedMessage } from '../core/inapp-render';
export interface A11yArgs {
    win: Window;
    root: HTMLElement;
    frame: HTMLIFrameElement;
    rendered: RenderedMessage;
    nonce: string;
    sink: HostSink;
    ports: Ports;
}
export interface A11yHandle {
    /** The frame said ready: the focus goes to the title (or the first control) of a dialog. */
    onReady(): void;
    /** Tab left the last control or Shift+Tab the first: the focus comes around. */
    onEdge(edge: FocusEdge): void;
    detach(): void;
}
export declare function isDialog(format: RenderedMessage['format']): boolean;
export declare function attachA11y(args: A11yArgs): A11yHandle;
