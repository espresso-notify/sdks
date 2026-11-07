import type { FetchLike } from '../core/ports';
import type { FetchBinary } from '../core/inapp/loader';
/**
 * The two ways the in-app messages reach the network, kept in this file so the guard that counts them sees both.
 *
 * `apiFetch` sends the calls to the Espresso Notify API through the transport of the SDK, like every other call: the key, the SDK header, the consent gate,
 * request signing and the native module all apply. The transport answers with the parsed body or throws the HTTP error; this turns both back into the
 * answer the core reads, with the `ETag` the `fetch` transport noted and the `Retry-After` of the error.
 *
 * `resourceFetch` reads the documents and images of the messages from their public, content-addressed addresses. They are on another host and carry no key,
 * so they cannot go through the transport (which adds the key to every call); this is the only place that uses the global.
 * @internal
 */
export interface ApiTransport {
    request(path: string, options?: {
        method?: string;
        headers?: Record<string, string>;
        body?: string;
    }): Promise<unknown>;
}
export declare function apiFetch(transport: ApiTransport, baseUrl: string): FetchLike;
export declare function resourceFetch(): FetchBinary;
