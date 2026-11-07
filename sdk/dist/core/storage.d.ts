/**
 * Storage by injection: the host gives the core an adapter over `localStorage`, IndexedDB, `AsyncStorage` or memory. Values are strings
 * (JSON the core encodes). A storage that throws (quota, private window, blocked) never reaches the app: the core falls back to memory.
 */
export interface StorageAdapter {
    get(key: string): Promise<string | null>;
    set(key: string, value: string): Promise<void>;
    remove(key: string): Promise<void>;
}
export declare function createMemoryStorage(): StorageAdapter;
/** Wraps an adapter so that a failure of the underlying storage keeps working in memory and never throws (INB-19.5). */
export declare function resilientStorage(inner: StorageAdapter): StorageAdapter;
/** A storage object shaped like `Storage` (sync) or `AsyncStorage` (async). */
export interface StorageLike {
    getItem(key: string): string | null | Promise<string | null>;
    setItem(key: string, value: string): void | Promise<void>;
    removeItem(key: string): void | Promise<void>;
}
export declare function createStorageAdapter(like: StorageLike): StorageAdapter;
