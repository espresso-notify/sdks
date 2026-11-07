import type { StorageAdapter } from './storage';
/** The storage of one person of one project: fixed names under a prefix, wiped together on a change of user or on logout (INB-19.4). */
export interface ScopedStorage extends StorageAdapter {
    clear(): Promise<void>;
}
/** The prefix of the keys of one person: derived from the project and the user, never from a token (INB-19.3). */
export declare function storageScope(namespace: string, projectKey: string, userId: string): string;
export declare function scopeStorage(inner: StorageAdapter, prefix: string, names: readonly string[]): ScopedStorage;
/** Hooks that run when the person goes away (logout, another user). One that throws never stops the others. */
export interface Cleanup {
    add(hook: () => void | Promise<void>): void;
    run(): Promise<void>;
}
export declare function createCleanup(): Cleanup;
