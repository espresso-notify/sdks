import type { FetchResponse, Ports } from './ports';
import { TokenSource } from './identity';
/** An error that carries the machine-readable `code` and the HTTP `status` (0 for the network) and never a user-facing text. */
export declare class CoreError extends Error {
    readonly code: string;
    readonly status: number;
    /** Seconds the server asked to wait (Retry-After), when it sent one. */
    readonly retryAfterSeconds?: number;
    constructor(code: string, status: number, retryAfterSeconds?: number);
}
export interface HttpOptions {
    baseUrl: string;
    ports: Ports;
    /** Headers on every request (the public key, the SDK version, the device id). */
    headers?: () => Record<string, string> | Promise<Record<string, string>>;
    tokenSource?: TokenSource;
}
export interface HttpRequest {
    method: 'GET' | 'POST';
    path: string;
    /** Query values, appended in order. They never carry a device id, token or external id. */
    query?: Record<string, string>;
    headers?: Record<string, string>;
    body?: unknown;
}
export interface HttpResult {
    status: number;
    headers: FetchResponse['headers'];
    body: any;
}
export interface Http {
    /** Resolves for 2xx and 304; rejects with a CoreError for everything else, the network included. */
    request(req: HttpRequest): Promise<HttpResult>;
}
export declare function createHttp(options: HttpOptions): Http;
