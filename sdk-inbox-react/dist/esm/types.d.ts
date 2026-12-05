import type { InboxClient, InboxConfig, InboxSnapshot } from '@espresso-notify/core/inbox';
/** The inbox client the screens use: the core client without the two calls the provider (or the SDK) makes for you. `push.inbox` of the web SDK has this shape. */
export type InboxClientLike = Omit<InboxClient, 'setUser' | 'destroy'>;
/** What `useInbox` returns: the snapshot of the core, the client to call, and the two facts the screens branch on. */
export interface InboxContextValue extends InboxSnapshot {
    /** The client, or null before it exists (the first render, a server render). */
    readonly client: InboxClientLike | null;
    /** False when no user is identified: the client has nobody to ask for. */
    readonly identified: boolean;
    /** The settings of the project (tabs, what the bell counts), or null until they arrive or when they could not be read. */
    readonly config: InboxConfig | null;
    /** What the bell counts: the `badge` the app set on the provider, else the setting of the project, else unseen. */
    readonly badgeMode: 'unseen' | 'unread';
    /** True when the project has the inbox off (403 `inbox_disabled`): the screens render nothing. */
    readonly unavailable: boolean;
}
