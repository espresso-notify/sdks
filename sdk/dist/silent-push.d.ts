/**
 * Silent pushes (data only, no title and no body) handed to the app.
 *
 * While no listener exists the hub keeps at most `SILENT_QUEUE_MAX` pushes for at most `SILENT_QUEUE_TTL_MS` in memory
 * (never on disk), and the first listener that registers gets them in arrival order. A message id is delivered at most
 * once while its id is remembered: an id is forgotten `SILENT_QUEUE_TTL_MS` after it arrived (strictly older), the same
 * window as on Android and iOS. A silent push is never reported as `received`.
 * @internal
 */
/** Same numbers as `silent_push.queue_max` and `silent_push.queue_ttl_ms` in `sdk-parity/constants.json`. */
export declare const SILENT_QUEUE_MAX = 10;
export declare const SILENT_QUEUE_TTL_MS = 60000;
/** What `onSilentPush` hands to the app. */
export interface SilentPushEvent {
    /** The id of the Espresso Notify message; undefined when the push carried none. */
    notificationId?: string | number;
    /** The data of the push. */
    data: Record<string, unknown>;
}
export type SilentPushListener = (event: SilentPushEvent) => void;
export declare class SilentPushHub {
    private listeners;
    private queue;
    private seen;
    /** A silent push arrived: gives it to the listeners, or keeps it for the first one. */
    push(event: SilentPushEvent): void;
    /** Registers a listener; the first one gets what waits (younger than the ttl). Returns the function that removes it. */
    subscribe(listener: SilentPushListener): () => void;
    private call;
}
/** The one hub of the process (the background task runs before any client exists). */
export declare const silentPushHub: SilentPushHub;
/**
 * True for an expo-notifications notification that is a data-only push: no title, no body, and a push trigger that says
 * the system had nothing to show (`remoteMessage.notification` empty on Android, `content-available` without an alert on
 * iOS). A notification without trigger information is never taken as silent, so it keeps its normal tracking.
 */
export declare function isSilentNotification(n: any): boolean;
