import type { InboxClient } from './core/inbox';
/** What you read and call on `client.inbox`: the inbox client of the core, without the two calls the SDK makes for you (`setUser`, `destroy`). */
export type InboxApi = Omit<InboxClient, 'setUser' | 'destroy'>;
export type { InboxBulkFilter, InboxConfig, InboxCount, InboxCounts, InboxFeedState, InboxFeedStatus, InboxFilter, InboxMessage, InboxNamedFilter, InboxSeverity, InboxSnapshot, InboxState, InboxSummary, } from './core/inbox';
/** The private members of the client the inbox reads. */
export interface ClientView {
    projectId: string;
    baseURL: string;
    _transport: {
        request(path: string, options?: {
            method?: string;
            headers?: Record<string, string>;
            body?: string;
        }): Promise<unknown>;
    };
    _displayAdapter: {
        onReceived(handler: (info: unknown) => void): () => void;
    };
    _trackingUnsubscribes: Array<() => void>;
    devices: {
        _currentExternalId(): string | undefined;
        _identityTokenOf(): string | undefined;
        _renewIdentityTokenForInApp(): Promise<string>;
        _identityTokenProvider: unknown;
        _inApp: {
            identityChanged(externalId: string | null, incoming?: string): void;
        } | null;
    };
}
interface AsyncStorageLike {
    getItem(key: string): Promise<string | null>;
    setItem(key: string, value: string): Promise<void>;
    removeItem(key: string): Promise<void>;
}
export interface InboxEnv {
    /** `react-native`'s `AppState`, or null outside a React Native runtime. */
    appState(): {
        currentState?: string;
        addEventListener(name: string, listener: (state: string) => void): {
            remove?: () => void;
        } | undefined;
    } | null;
    /** The `AsyncStorage` of the app, when it has one; without it the cache lives in memory. */
    asyncStorage(): AsyncStorageLike | null | undefined;
}
export interface NativeInboxOptions extends InboxEnv {
    client: ClientView;
}
/** Erases what the inbox stored for every person but `keep`, also in an app that never read `client.inbox`. The code loads here, with the call. @internal */
export declare function eraseStoredInbox(storage: AsyncStorageLike | null | undefined, projectKey: string, keep?: string | null): Promise<void>;
/** Adds `inbox` to the client class. */
export declare function attachInbox(client: {
    prototype: object;
}, env: InboxEnv): void;
