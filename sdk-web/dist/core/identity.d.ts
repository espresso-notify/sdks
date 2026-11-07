/**
 * The identity token contract (AD-232): the app gives the core a source that hands out the current token and, optionally, a fresh one. The core
 * asks `get` for every request and calls `renew` at most once after a 401 `identity_token_expired` (see http.ts). The token is never stored,
 * logged or queued by the core.
 */
export interface TokenSource {
    get(): Promise<string | null | undefined>;
    renew?(): Promise<string>;
}
export declare const IDENTITY_TOKEN_EXPIRED = "identity_token_expired";
