import { Http } from '../http';
import type { Ports } from '../ports';
import type { Bundle, Platform } from './types';
export declare const BUNDLE_PATH = "/v1/in-app/bundle";
export declare const DEFAULT_RATE_LIMIT_WAIT_SECONDS = 60;
export interface BundleClientOptions {
    http: Http;
    ports: Ports;
    /** The id the server issued for this install; it goes in `X-Device-Id`, never in the URL. */
    deviceId: () => string;
    /** The secret issued once at registration, sent as `X-In-App-Device-Secret` so the bundle carries the grants bound to this device. */
    deviceSecret?: () => string | undefined;
    facts: () => {
        platform: Platform;
        appVersion?: string;
        locale?: string;
    };
    /** Every failure that is not a 304, with its code (the app sees it as the `error` event). */
    onError?: (code: string) => void;
}
export type SyncResult = {
    kind: 'updated';
    bundle: Bundle;
    etag: string | null;
} | {
    kind: 'not_modified';
} | {
    kind: 'skipped';
    until: number;
} | {
    kind: 'failed';
    code: string;
    status: number;
    until: number;
};
export interface BundleClient {
    /** Asks the server for the bundle with `If-None-Match`. `force` skips the 60 s spacing of automatic calls, never a Retry-After or a backoff. */
    sync(opts?: {
        force?: boolean;
    }): Promise<SyncResult>;
    /** A foreground syncs only when the last good sync is 15 minutes old or more. */
    syncOnForeground(): Promise<SyncResult>;
    etag(): string | null;
    /** Seeds the validator from the cache so the first call after a restart can be a 304. */
    restore(etag: string | null): void;
    /** Milliseconds to add to the device clock to get the server clock, from `server_time` of the last bundle. */
    serverOffsetMs(): number;
    serverNow(): number;
    /** The device must not call before this instant (rate limit or backoff); 0 when free. */
    blockedUntil(): number;
    reset(): void;
}
/** Reads the body of a 200 and gives every field a safe default. A body that is not a bundle throws `invalid_bundle`. */
export declare function parseBundle(raw: any): Bundle;
export declare function createBundleClient(opts: BundleClientOptions): BundleClient;
