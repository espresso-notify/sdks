import { StorageAdapter, resilientStorage } from "../core/storage";

/**
 * The cache of the in-app messages in IndexedDB (the bundle, the documents and the images as data addresses can be a few megabytes, more than the
 * `localStorage` of a page holds). One database, one store of key and string pairs. A browser that cannot open it (a private window, blocked site data)
 * falls back to memory through `resilientStorage`, so the messages still work for that page.
 */
const DB_NAME = "espresso-notify-inapp";
const STORE = "kv";

type IDBFactoryLike = { open(name: string, version: number): any };

export function createIndexedDbStorage(factory?: IDBFactoryLike | null): StorageAdapter {
  const idb = factory === undefined ? (globalThis as { indexedDB?: IDBFactoryLike }).indexedDB : factory;
  let opened: Promise<any> | null = null;

  function open(): Promise<any> {
    if (!idb) return Promise.reject(new Error("no_indexeddb"));
    if (!opened) {
      opened = new Promise((resolve, reject) => {
        const request = idb.open(DB_NAME, 1);
        request.onupgradeneeded = () => {
          try {
            request.result.createObjectStore(STORE);
          } catch {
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

  function run<T>(mode: "readonly" | "readwrite", work: (store: any) => any): Promise<T> {
    return open().then(
      (db) =>
        new Promise<T>((resolve, reject) => {
          const tx = db.transaction(STORE, mode);
          const request = work(tx.objectStore(STORE));
          tx.oncomplete = () => resolve(request ? (request.result as T) : (undefined as T));
          tx.onerror = () => reject(tx.error || new Error("tx_failed"));
          tx.onabort = () => reject(tx.error || new Error("tx_aborted"));
        }),
    );
  }

  return resilientStorage({
    async get(key) {
      const value = await run<unknown>("readonly", (store) => store.get(key));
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
