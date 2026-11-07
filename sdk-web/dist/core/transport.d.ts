import type { Ports } from './ports';
/** Why the client may need fresh data: a push arrived, the app came back, the screen opened, the user asked, the server said so. */
export type Hint = 'push_received' | 'foreground' | 'reopen' | 'manual' | 'server_event';
/** What the client gives a transport: how to refresh, when it last did, and whether it may ask now. */
export interface TransportHandlers {
    refresh(): Promise<void>;
    /** Milliseconds since the epoch of the last successful refresh, or 0. */
    lastRefreshAt(): number;
    /** False while the page is hidden or the app is in the background: no request leaves then (INB-18.4). */
    isVisible(): boolean;
}
/**
 * How hints turn into refreshes. The default turns the first four; a transport by server-sent events (wave 2) implements the same
 * interface, calling `handlers.refresh` on its own events and delegating the rest, and the client does not change (INB-18.7).
 */
export interface Transport {
    start(handlers: TransportHandlers): void;
    stop(): void;
    /** Resolves when the refresh the hint caused is done, or at once when it caused none. Never rejects. */
    hint(hint: Hint): Promise<void>;
}
export declare const THROTTLE_MS = 5000;
export declare const PUSH_DELAY_MAX_MS = 3000;
export declare const REOPEN_STALE_MS = 60000;
export declare function createDefaultTransport(ports: Pick<Ports, 'now' | 'setTimer' | 'clearTimer' | 'random'>): Transport;
