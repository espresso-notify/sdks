import type { Ports } from './ports';
import { StorageAdapter } from './storage';
/** Thrown by `send` when the server refused the whole batch for good (a 4xx that a retry cannot fix): the batch is dropped, not retried. */
export declare class DropBatch extends Error {
    constructor();
}
export interface BatchQueueOptions<T extends {
    id: string;
}> {
    ports: Ports;
    storage?: StorageAdapter;
    storageKey: string;
    /** Items per request (100). */
    maxBatch: number;
    /** A queue this long is sent at once (20). */
    flushSize: number;
    /** A queued item waits this long at most before the send (30 s). */
    flushMs: number;
    /** The queue keeps this many items; the oldest go first (500). */
    maxQueue: number;
    /**
     * Sends one batch. Resolve when the server took it (items it rejected are the caller's to count), throw to retry with backoff, throw
     * `DropBatch` to discard the batch for good.
     */
    send(items: T[]): Promise<void>;
    onDropped?(items: T[], reason: 'refused' | 'overflow'): void;
}
/**
 * A generic queue of items with an idempotent `id`: joins by size and time, retries with exponential backoff, keeps itself in the storage
 * adapter so a restart sends what was left, and never holds an id twice (INB-19.2, IAM-11, IAM-12.3).
 */
export interface BatchQueue<T extends {
    id: string;
}> {
    load(): Promise<void>;
    add(item: T): Promise<void>;
    /** Sends now, batch after batch, until the queue is empty or a batch fails. Safe to call while a send is running. */
    flush(): Promise<void>;
    /** Called when the network returns: forgets the backoff and sends now. */
    nudge(): Promise<void>;
    pending(): T[];
    size(): number;
    /** Empties the queue and the storage. */
    clear(): Promise<void>;
    /** Stops the timers; the items stay in the storage. */
    stop(): void;
}
export declare function createBatchQueue<T extends {
    id: string;
}>(opts: BatchQueueOptions<T>): BatchQueue<T>;
