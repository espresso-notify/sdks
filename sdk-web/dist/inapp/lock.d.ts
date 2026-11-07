import type { Ports } from "../core/ports";
import type { StorageLike } from "./device";
/**
 * One message at a time across the tabs of a browser (IAM-13, 10 seconds). The scheduler asks for the lock when it is about to show a message and
 * releases it when the message ends; the lock itself expires after `ttlMs`, so a tab that was closed or crashed frees it, and this adapter renews it while
 * the message is on the screen. The record lives in `localStorage`, shared by the tabs of the origin; a browser without it gives every tab its own lock.
 */
export interface TabLock {
    acquire(ttlMs: number): boolean;
    release(): void;
}
export declare function createTabLock(options: {
    key: string;
    storage: StorageLike | null;
    ports: Ports;
}): TabLock;
