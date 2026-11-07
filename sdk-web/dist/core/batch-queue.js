"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DropBatch = void 0;
exports.createBatchQueue = createBatchQueue;
const backoff_1 = require("./backoff");
const storage_1 = require("./storage");
/** Thrown by `send` when the server refused the whole batch for good (a 4xx that a retry cannot fix): the batch is dropped, not retried. */
class DropBatch extends Error {
    constructor() {
        super('drop_batch');
        this.name = 'DropBatch';
    }
}
exports.DropBatch = DropBatch;
function createBatchQueue(opts) {
    const storage = opts.storage || (0, storage_1.createMemoryStorage)();
    let items = [];
    let timer = null;
    let retryTimer = null;
    let attempt = 0;
    let running = null;
    let stopped = false;
    async function persist() {
        try {
            await storage.set(opts.storageKey, JSON.stringify(items));
        }
        catch (_a) {
            /* the in-memory queue keeps working */
        }
    }
    function clearTimers() {
        if (timer !== null)
            opts.ports.clearTimer(timer);
        if (retryTimer !== null)
            opts.ports.clearTimer(retryTimer);
        timer = null;
        retryTimer = null;
    }
    function schedule() {
        if (stopped || timer !== null || retryTimer !== null || items.length === 0)
            return;
        timer = opts.ports.setTimer(() => {
            timer = null;
            void flush();
        }, opts.flushMs);
    }
    async function runFlush() {
        if (timer !== null) {
            opts.ports.clearTimer(timer);
            timer = null;
        }
        while (items.length > 0 && !stopped) {
            const batch = items.slice(0, opts.maxBatch);
            try {
                await opts.send(batch);
            }
            catch (err) {
                if (err instanceof DropBatch) {
                    removeIds(batch);
                    await persist();
                    if (opts.onDropped)
                        opts.onDropped(batch, 'refused');
                    attempt = 0;
                    continue;
                }
                attempt += 1;
                if (retryTimer !== null)
                    opts.ports.clearTimer(retryTimer);
                retryTimer = opts.ports.setTimer(() => {
                    retryTimer = null;
                    void flush();
                }, (0, backoff_1.backoffDelayMs)(attempt, opts.ports));
                return;
            }
            attempt = 0;
            removeIds(batch);
            await persist();
        }
    }
    function removeIds(batch) {
        const gone = new Set(batch.map((item) => item.id));
        items = items.filter((item) => !gone.has(item.id));
    }
    function flush() {
        stopped = false; // an explicit flush after stop() sends again
        if (running)
            return running;
        running = runFlush().finally(() => {
            running = null;
            schedule();
        });
        return running;
    }
    return {
        async load() {
            stopped = false;
            let raw = null;
            try {
                raw = await storage.get(opts.storageKey);
            }
            catch (_a) {
                raw = null;
            }
            if (!raw)
                return;
            try {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) {
                    const seen = new Set(items.map((item) => item.id));
                    for (const item of parsed)
                        if (item && typeof item.id === 'string' && !seen.has(item.id))
                            items.push(item);
                }
            }
            catch (_b) {
                /* a damaged record is the same as an empty one */
            }
            schedule();
        },
        async add(item) {
            stopped = false;
            if (items.some((existing) => existing.id === item.id))
                return;
            items.push(item);
            if (items.length > opts.maxQueue) {
                const dropped = items.splice(0, items.length - opts.maxQueue);
                if (opts.onDropped)
                    opts.onDropped(dropped, 'overflow');
            }
            await persist();
            if (items.length >= opts.flushSize && retryTimer === null)
                void flush();
            else
                schedule();
        },
        flush,
        async nudge() {
            attempt = 0;
            if (retryTimer !== null) {
                opts.ports.clearTimer(retryTimer);
                retryTimer = null;
            }
            await flush();
        },
        pending: () => items.slice(),
        size: () => items.length,
        async clear() {
            items = [];
            clearTimers();
            attempt = 0;
            try {
                await storage.remove(opts.storageKey);
            }
            catch (_a) {
                /* nothing to clear */
            }
        },
        stop() {
            stopped = true;
            clearTimers();
        },
    };
}
