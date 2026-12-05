/**
 * The outside world the core needs, handed in by the host SDK. The core never reads `window`, `document`, `navigator` or any storage
 * global: time, timers, randomness and the network all come through these ports, so one engine runs on the web, in React Native and in tests.
 */
export type TimerHandle = unknown;
export interface FetchInit {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
}
export interface FetchResponse {
    status: number;
    headers: {
        get(name: string): string | null;
    };
    text(): Promise<string>;
}
export type FetchLike = (url: string, init?: FetchInit) => Promise<FetchResponse>;
export interface Ports {
    /** Milliseconds since the epoch. */
    now(): number;
    setTimer(fn: () => void, ms: number): TimerHandle;
    clearTimer(handle: TimerHandle): void;
    /** A number in [0, 1). */
    random(): number;
    /** A new RFC 4122 version 4 uuid. */
    uuid(): string;
    fetch: FetchLike;
}
/** The ports built from the globals of the running environment. Only the SDK entry points call this. */
export declare function defaultPorts(): Ports;
