import type { InboxClient } from "./core/inbox";
/** What you read and call on `push.inbox`: the inbox client of the core, without the two calls the SDK makes for you (`setUser`, `destroy`). */
export type InboxApi = Omit<InboxClient, "setUser" | "destroy">;
export type { InboxBulkFilter, InboxConfig, InboxCount, InboxCounts, InboxFeedState, InboxFeedStatus, InboxFilter, InboxMessage, InboxNamedFilter, InboxSeverity, InboxSnapshot, InboxState, InboxSummary, } from "./core/inbox";
export interface ClientView {
    projectId: string;
    identifiedExternalId: string | undefined;
    identityTokens: {
        tokenOf(id: string | undefined): string | undefined;
        renewFor(id: string): Promise<string | null>;
        provider: unknown;
    };
}
export interface WebInboxOptions {
    client: ClientView;
    apiUrl: string;
    version: string;
    win?: Window;
}
export interface WebInbox {
    api: InboxApi;
    userChanged(): void;
}
type Patched = {
    prototype: {
        identify(...a: unknown[]): Promise<void>;
        forgetDevice(...a: unknown[]): Promise<void>;
        unsubscribe(...a: unknown[]): Promise<void>;
    };
};
/** Adds `inbox` to the page client, and tells it when `identify`, `forgetDevice` and `unsubscribe` (every call that changes the identified user) change the user. */
export declare function attachInbox(client: Patched, env: {
    apiUrl: string;
    version: string;
}): void;
