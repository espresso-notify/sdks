import type { ChannelFactory, LifecycleHooks, StorageAdapter } from '@espresso-notify/core/inbox';
/** What the browser gives the inbox core: where the cache lives, how tabs talk, and when the page comes back to the foreground. */
export interface WebDefaults {
    storage?: StorageAdapter;
    broadcast?: ChannelFactory;
    lifecycle?: LifecycleHooks;
}
/**
 * The browser pieces for the inbox: `localStorage` for the cache and the offline queue, `BroadcastChannel` to share state between tabs, and
 * `visibilitychange` and `online` for the foreground hints. Nothing is read when the module is imported: the globals are touched only here, when
 * this function runs in a browser. In a server render (no `window`) it returns `{}` and the inbox works from memory.
 */
export declare function webDefaults(win?: Window): WebDefaults;
