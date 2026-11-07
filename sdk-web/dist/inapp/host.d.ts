import type { Ports } from '../core/ports';
import type { CustomRenderer, HostSink, ShowRequest } from '../core/inapp-render';
export interface WebHostOptions {
    ports: Ports;
    sink: HostSink;
    /** The window to draw in; the global one by default. */
    window?: Window;
    /** The renderer of the app, read at every message: when set, no frame is created (IAM-14.8). */
    renderer?: () => CustomRenderer | null | undefined;
}
/** True when the page itself sits in a frame of another site: nothing is drawn there (an attacker's page could cover a button of ours). */
export declare function framedByOtherSite(win: Window): boolean;
export declare class InAppWebHost {
    private readonly options;
    private active;
    private readonly win;
    constructor(options: WebHostOptions);
    isShowing(): boolean;
    /** The frame of the message on the screen, for tests and for the host of the focus. */
    frameElement(): HTMLIFrameElement | null;
    show(request: ShowRequest): void;
    hide(): void;
    /** The message goes out softly, or at once when the person asked for no motion (or the browser cannot say) (IAM-15.4). */
    private remove;
    destroy(): void;
    /** True unless the browser says the person is fine with motion: a browser that cannot say gets none. */
    private reducedMotion;
    private lockScroll;
    private applyLayout;
    private applyHeight;
    private onNoReady;
    private onLoad;
    private onMessage;
}
