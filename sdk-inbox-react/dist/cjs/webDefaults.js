"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.webDefaults = webDefaults;
const core_1 = require("@espresso-notify/core");
/**
 * The browser pieces for the inbox: `localStorage` for the cache and the offline queue, `BroadcastChannel` to share state between tabs, and
 * `visibilitychange` and `online` for the foreground hints. Nothing is read when the module is imported: the globals are touched only here, when
 * this function runs in a browser. In a server render (no `window`) it returns `{}` and the inbox works from memory.
 */
function webDefaults(win) {
    const w = win || (typeof window === 'undefined' ? undefined : window);
    if (!w)
        return {};
    const out = {};
    try {
        if (w.localStorage)
            out.storage = (0, core_1.createStorageAdapter)(w.localStorage);
    }
    catch {
        // Blocked site data: the core falls back to memory.
    }
    const Channel = w.BroadcastChannel;
    if (Channel)
        out.broadcast = (name) => new Channel(name);
    const doc = w.document;
    if (doc) {
        out.lifecycle = (handlers) => {
            const onVisibility = () => (doc.visibilityState === 'hidden' ? handlers.background() : handlers.foreground());
            const onOnline = () => handlers.online();
            doc.addEventListener('visibilitychange', onVisibility);
            w.addEventListener('online', onOnline);
            return () => {
                doc.removeEventListener('visibilitychange', onVisibility);
                w.removeEventListener('online', onOnline);
            };
        };
    }
    return out;
}
