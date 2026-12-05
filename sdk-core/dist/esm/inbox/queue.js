import { DropBatch, createBatchQueue } from '../batch-queue';
export const QUEUE_MAX = 50;
export const QUEUE_KEY = 'queue';
/**
 * The entries wait here, in order, until the API takes them: the generic batch queue with one entry per request and 50 at most, kept in the
 * storage adapter so a restart sends what was left (INB-19.2). `send` throws to try again later (the network), or `DropBatch` to drop an entry the
 * API refused for good. The oldest entry goes when the 51st arrives.
 */
export function createEntryQueue(opts) {
    const queue = createBatchQueue({
        ports: opts.ports,
        storage: opts.storage,
        storageKey: QUEUE_KEY,
        maxBatch: 1,
        flushSize: 1,
        flushMs: 1000,
        maxQueue: QUEUE_MAX,
        send: (items) => opts.send(items[0]),
        onDropped: (items, reason) => {
            if (reason === 'overflow' && opts.onOverflow)
                opts.onOverflow(items);
        },
    });
    return queue;
}
export { DropBatch };
