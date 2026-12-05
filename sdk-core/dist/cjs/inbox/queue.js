"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DropBatch = exports.QUEUE_KEY = exports.QUEUE_MAX = void 0;
exports.createEntryQueue = createEntryQueue;
const batch_queue_1 = require("../batch-queue");
Object.defineProperty(exports, "DropBatch", { enumerable: true, get: function () { return batch_queue_1.DropBatch; } });
exports.QUEUE_MAX = 50;
exports.QUEUE_KEY = 'queue';
/**
 * The entries wait here, in order, until the API takes them: the generic batch queue with one entry per request and 50 at most, kept in the
 * storage adapter so a restart sends what was left (INB-19.2). `send` throws to try again later (the network), or `DropBatch` to drop an entry the
 * API refused for good. The oldest entry goes when the 51st arrives.
 */
function createEntryQueue(opts) {
    const queue = (0, batch_queue_1.createBatchQueue)({
        ports: opts.ports,
        storage: opts.storage,
        storageKey: exports.QUEUE_KEY,
        maxBatch: 1,
        flushSize: 1,
        flushMs: 1000,
        maxQueue: exports.QUEUE_MAX,
        send: (items) => opts.send(items[0]),
        onDropped: (items, reason) => {
            if (reason === 'overflow' && opts.onOverflow)
                opts.onOverflow(items);
        },
    });
    return queue;
}
