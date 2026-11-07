import type { ShowRequest } from '../core/inapp-render';
/**
 * Where the engine puts the message to draw and where `InAppHost` reads it: one request at a time, `null` when nothing is on the screen. The engine
 * works with no host mounted; the message then waits here (and the engine gives up on it after the render watchdog).
 * @internal
 */
export interface HostStore {
    get(): ShowRequest | null;
    set(request: ShowRequest | null): void;
    subscribe(listener: () => void): () => void;
    /** True from the first `set` with a request until the host mounts (it calls `mounted()`). */
    waitingSince(): number | null;
    mounted(): void;
    unmounted(): void;
    isMounted(): boolean;
}
export declare function createHostStore(now: () => number): HostStore;
