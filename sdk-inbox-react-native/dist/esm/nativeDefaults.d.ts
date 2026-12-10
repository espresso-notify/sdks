import type { StorageLike } from '@espresso-notify/core';
import type { LifecycleHooks, StorageAdapter } from '@espresso-notify/core/inbox';
/** What the app gives the inbox core: where the cache lives and when the app comes back to the foreground. */
export interface NativeDefaults {
    storage?: StorageAdapter;
    lifecycle?: LifecycleHooks;
}
/**
 * The adapter over `AsyncStorage` for the cache and the offline queue. Pass the module (or any object with `getItem`, `setItem` and
 * `removeItem`); a storage that throws never reaches the app, the cache falls back to memory (INB-19.5).
 */
export declare function asyncStorageAdapter(storage: StorageLike): StorageAdapter;
/** The `AsyncStorage` of the app when it is installed, or null: the package does not require it. */
export declare function findAsyncStorage(): StorageLike | null;
/**
 * The pieces the app gives the inbox: `AsyncStorage` when it is installed (memory otherwise) and `AppState` for the foreground and background
 * hints. Nothing runs when the module is imported; call it from the provider, after mount.
 */
export declare function nativeDefaults(): NativeDefaults;
