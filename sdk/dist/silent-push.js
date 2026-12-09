"use strict";
/**
 * Silent pushes (data only, no title and no body) handed to the app.
 *
 * While no listener exists the hub keeps at most `SILENT_QUEUE_MAX` pushes for at most `SILENT_QUEUE_TTL_MS` in memory
 * (never on disk), and the first listener that registers gets them in arrival order. A message id is delivered at most
 * once while its id is remembered: an id is forgotten `SILENT_QUEUE_TTL_MS` after it arrived (strictly older), the same
 * window as on Android and iOS. A silent push is never reported as `received`.
 * @internal
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.silentPushHub = exports.SilentPushHub = exports.SILENT_QUEUE_TTL_MS = exports.SILENT_QUEUE_MAX = void 0;
exports.isSilentNotification = isSilentNotification;
/** Same numbers as `silent_push.queue_max` and `silent_push.queue_ttl_ms` in `sdk-parity/constants.json`. */
exports.SILENT_QUEUE_MAX = 10;
exports.SILENT_QUEUE_TTL_MS = 60000;
/** Ids remembered for the dedup at most (a safety bound; the contract is the time window). */
const SEEN_MAX = 100;
class SilentPushHub {
    constructor() {
        this.listeners = [];
        this.queue = [];
        this.seen = new Map();
    }
    /** A silent push arrived: gives it to the listeners, or keeps it for the first one. */
    push(event) {
        const now = Date.now();
        const key = event.notificationId === undefined ? undefined : String(event.notificationId);
        if (key !== undefined) {
            for (const [id, at] of this.seen) {
                if (now - at > exports.SILENT_QUEUE_TTL_MS)
                    this.seen.delete(id);
                else
                    break;
            }
            if (this.seen.has(key))
                return;
            this.seen.set(key, now);
            while (this.seen.size > SEEN_MAX)
                this.seen.delete(this.seen.keys().next().value);
        }
        if (this.listeners.length === 0) {
            this.queue.push({ event, at: now });
            while (this.queue.length > exports.SILENT_QUEUE_MAX)
                this.queue.shift();
            return;
        }
        this.call(event);
    }
    /** Registers a listener; the first one gets what waits (younger than the ttl). Returns the function that removes it. */
    subscribe(listener) {
        if (typeof listener !== 'function')
            return () => { };
        const first = this.listeners.length === 0;
        this.listeners.push(listener);
        if (first) {
            const now = Date.now();
            const waiting = this.queue.filter((q) => now - q.at <= exports.SILENT_QUEUE_TTL_MS);
            this.queue = [];
            for (const q of waiting)
                this.call(q.event, [listener]);
        }
        return () => { this.listeners = this.listeners.filter((l) => l !== listener); };
    }
    call(event, only) {
        for (const l of (only !== null && only !== void 0 ? only : this.listeners.slice())) {
            try {
                l(event);
            }
            catch ( /* the app's error never reaches the SDK */_a) { /* the app's error never reaches the SDK */ }
        }
    }
}
exports.SilentPushHub = SilentPushHub;
/** The one hub of the process (the background task runs before any client exists). */
exports.silentPushHub = new SilentPushHub();
/**
 * True for an expo-notifications notification that is a data-only push: no title, no body, and a push trigger that says
 * the system had nothing to show (`remoteMessage.notification` empty on Android, `content-available` without an alert on
 * iOS). A notification without trigger information is never taken as silent, so it keeps its normal tracking.
 */
function isSilentNotification(n) {
    var _a, _b, _c;
    const content = (_a = n === null || n === void 0 ? void 0 : n.request) === null || _a === void 0 ? void 0 : _a.content;
    const empty = (v) => v === undefined || v === null || v === '';
    if (!content || !empty(content.title) || !empty(content.body))
        return false;
    const trigger = (_b = n === null || n === void 0 ? void 0 : n.request) === null || _b === void 0 ? void 0 : _b.trigger;
    if (!trigger || trigger.type !== 'push')
        return false;
    if (trigger.remoteMessage)
        return !trigger.remoteMessage.notification;
    const aps = (_c = trigger.payload) === null || _c === void 0 ? void 0 : _c.aps;
    if (aps)
        return (aps['content-available'] === 1 || aps['content-available'] === '1') && !aps.alert;
    return false;
}
