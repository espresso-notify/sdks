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
export const SILENT_QUEUE_MAX = 10;
export const SILENT_QUEUE_TTL_MS = 60000;
/** Ids remembered for the dedup at most (a safety bound; the contract is the time window). */
const SEEN_MAX = 100;

/** What `onSilentPush` hands to the app. */
export interface SilentPushEvent {
  /** The id of the Espresso Notify message; undefined when the push carried none. */
  notificationId?: string | number;
  /** The data of the push. */
  data: Record<string, unknown>;
}

export type SilentPushListener = (event: SilentPushEvent) => void;

interface Queued { event: SilentPushEvent; at: number; }

export class SilentPushHub {
  private listeners: SilentPushListener[] = [];
  private queue: Queued[] = [];
  private seen = new Map<string, number>();

  /** A silent push arrived: gives it to the listeners, or keeps it for the first one. */
  push(event: SilentPushEvent): void {
    const now = Date.now();
    const key = event.notificationId === undefined ? undefined : String(event.notificationId);
    if (key !== undefined) {
      for (const [id, at] of this.seen) {
        if (now - at > SILENT_QUEUE_TTL_MS) this.seen.delete(id); else break;
      }
      if (this.seen.has(key)) return;
      this.seen.set(key, now);
      while (this.seen.size > SEEN_MAX) this.seen.delete(this.seen.keys().next().value as string);
    }
    if (this.listeners.length === 0) {
      this.queue.push({ event, at: now });
      while (this.queue.length > SILENT_QUEUE_MAX) this.queue.shift();
      return;
    }
    this.call(event);
  }

  /** Registers a listener; the first one gets what waits (younger than the ttl). Returns the function that removes it. */
  subscribe(listener: SilentPushListener): () => void {
    if (typeof listener !== 'function') return () => { /* nothing to remove */ };
    const first = this.listeners.length === 0;
    this.listeners.push(listener);
    if (first) {
      const now = Date.now();
      const waiting = this.queue.filter((q) => now - q.at <= SILENT_QUEUE_TTL_MS);
      this.queue = [];
      for (const q of waiting) this.call(q.event, [listener]);
    }
    return () => { this.listeners = this.listeners.filter((l) => l !== listener); };
  }

  private call(event: SilentPushEvent, only?: SilentPushListener[]): void {
    for (const l of (only ?? this.listeners.slice())) {
      try { l(event); } catch { /* the app's error never reaches the SDK */ }
    }
  }
}

/** The one hub of the process (the background task runs before any client exists). */
export const silentPushHub = new SilentPushHub();

/**
 * True for an expo-notifications notification that is a data-only push: no title, no body, and a push trigger that says
 * the system had nothing to show (`remoteMessage.notification` empty on Android, `content-available` without an alert on
 * iOS). A notification without trigger information is never taken as silent, so it keeps its normal tracking.
 */
export function isSilentNotification(n: any): boolean {
  const content = n?.request?.content;
  const empty = (v: unknown) => v === undefined || v === null || v === '';
  if (!content || !empty(content.title) || !empty(content.body)) return false;
  const trigger = n?.request?.trigger;
  if (!trigger || trigger.type !== 'push') return false;
  if (trigger.remoteMessage) return !trigger.remoteMessage.notification;
  const aps = trigger.payload?.aps;
  if (aps) return (aps['content-available'] === 1 || aps['content-available'] === '1') && !aps.alert;
  return false;
}
