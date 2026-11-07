"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createMemoryStorage = createMemoryStorage;
exports.resilientStorage = resilientStorage;
exports.createStorageAdapter = createStorageAdapter;
function createMemoryStorage() {
    const map = new Map();
    return {
        async get(key) {
            return map.has(key) ? map.get(key) : null;
        },
        async set(key, value) {
            map.set(key, value);
        },
        async remove(key) {
            map.delete(key);
        },
    };
}
/** Wraps an adapter so that a failure of the underlying storage keeps working in memory and never throws (INB-19.5). */
function resilientStorage(inner) {
    const memory = createMemoryStorage();
    let broken = false;
    return {
        async get(key) {
            if (!broken) {
                try {
                    return await inner.get(key);
                }
                catch (_a) {
                    broken = true;
                }
            }
            return memory.get(key);
        },
        async set(key, value) {
            if (!broken) {
                try {
                    await inner.set(key, value);
                    return;
                }
                catch (_a) {
                    broken = true;
                }
            }
            await memory.set(key, value);
        },
        async remove(key) {
            if (!broken) {
                try {
                    await inner.remove(key);
                }
                catch (_a) {
                    broken = true;
                }
            }
            await memory.remove(key);
        },
    };
}
function createStorageAdapter(like) {
    return resilientStorage({
        async get(key) {
            var _a;
            return (_a = (await like.getItem(key))) !== null && _a !== void 0 ? _a : null;
        },
        async set(key, value) {
            await like.setItem(key, value);
        },
        async remove(key) {
            await like.removeItem(key);
        },
    });
}
