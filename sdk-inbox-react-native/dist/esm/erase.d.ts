import type { StorageAdapter } from '@espresso-notify/core/inbox';
export interface EraseInboxOptions {
    /** The public key (`pk_...`) of the project. */
    projectKey: string;
    /** The `storage` you gave the provider; absent: the `AsyncStorage` of the app, which the provider uses by default. */
    storage?: StorageAdapter;
}
/**
 * Erases what the inbox of the project stored on this device (the copy of the lists and the actions waiting offline). Call it at the sign out when
 * no provider stays mounted to receive `userId={null}`: the screens unmount, or the app was opened again with nobody signed in.
 */
export declare function eraseInbox(options: EraseInboxOptions): Promise<void>;
