import type { StorageAdapter, TokenSource } from '@espresso-notify/core/inbox';
import type { ChannelFactory, LifecycleHooks } from '@espresso-notify/core/inbox';
import type { ReactElement, ReactNode } from 'react';
import type { InboxClientLike, InboxContextValue } from './types';
import type { InboxUiProps } from './ui';
import type { WebDefaults } from './webDefaults';
export interface InboxProviderProps extends InboxUiProps {
    /** A client the app already has (`push.inbox` of the web SDK). With it the provider creates nothing and the options below are ignored. */
    client?: InboxClientLike;
    /** With `client`: whether a user is identified. Default true. */
    identified?: boolean;
    /** The API address, for example `https://api.espressonotify.com`. */
    baseUrl?: string;
    /** The public key (`pk_...`) of the project. */
    projectKey?: string;
    /** The identity token of the signed-in user: `get` for every request, `renew` once after a 401. */
    tokenSource?: TokenSource;
    /** The external id of the signed-in user. Null or absent: nobody is identified and the client asks for nothing. */
    userId?: string | null;
    /** Where the cache lives; the browser pieces (`webDefaults()`) when absent. Pass `false` to `defaults` to keep everything in memory. */
    storage?: StorageAdapter;
    broadcast?: ChannelFactory;
    lifecycle?: LifecycleHooks;
    /** The browser pieces. Default `webDefaults()`, read in the browser after mount; `false` for none. */
    defaults?: WebDefaults | false;
    pageSize?: number;
    /** What the bell counts. Set it on the client the provider makes; with a `client` of your own, pass here the `badge` you gave it. Absent: the setting of the project. */
    badge?: 'unseen' | 'unread';
    /** Headers sent on every request. */
    headers?: Record<string, string>;
    children?: ReactNode;
}
/** Gives the screens the inbox client and its snapshot. Create it once, high in the tree; everything below reads it with `useInbox`. */
export declare function InboxProvider(props: InboxProviderProps): ReactElement;
/** The inbox client and its snapshot. It re-renders once per change of the snapshot. */
export declare function useInbox(): InboxContextValue;
