"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createIndexedDbStorage = createIndexedDbStorage;
const storage_1 = require("../core/storage");
/**
 * The cache of the in-app messages in IndexedDB (the bundle, the documents and the images as data addresses can be a few megabytes, more than the
 * `localStorage` of a page holds). One database, one store of key and string pairs. A browser that cannot open it (a private window, blocked site data)
 * falls back to memory through `resilientStorage`, so the messages still work for that page.
 */
const DB_NAME = "espresso-notify-inapp";
const STORE = "kv";
function createIndexedDbStorage(factory) {
    const idb = factory === undefined ? globalThis.indexedDB : factory;
    let opened = null;
    function open() {
        if (!idb)
            return Promise.reject(new Error("no_indexeddb"));
        if (!opened) {
            opened = new Promise((resolve, reject) => {
                const request = idb.open(DB_NAME, 1);
                request.onupgradeneeded = () => {
                    try {
                        request.result.createObjectStore(STORE);
                    }
                    catch (_a) {
                        /* already there */
                    }
                };
                request.onsuccess = () => resolve(request.result);
                request.onerror = () => reject(request.error || new Error("open_failed"));
                request.onblocked = () => reject(new Error("blocked"));
            });
        }
        return opened;
    }
    function run(mode, work) {
        return open().then((db) => new Promise((resolve, reject) => {
            const tx = db.transaction(STORE, mode);
            const request = work(tx.objectStore(STORE));
            tx.oncomplete = () => resolve(request ? request.result : undefined);
            tx.onerror = () => reject(tx.error || new Error("tx_failed"));
            tx.onabort = () => reject(tx.error || new Error("tx_aborted"));
        }));
    }
    return (0, storage_1.resilientStorage)({
        async get(key) {
            const value = await run("readonly", (store) => store.get(key));
            return typeof value === "string" ? value : null;
        },
        async set(key, value) {
            await run("readwrite", (store) => store.put(value, key));
        },
        async remove(key) {
            await run("readwrite", (store) => store.delete(key));
        },
    });
}
