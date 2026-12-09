import { StorageAdapter, StorageLike } from '../storage';
export declare const INBOX_NAMESPACE = "espresso:inbox:v1";
export declare const INBOX_NAMES: string[];
export interface InboxEraseOptions {
    /** The public key (`pk_...`) of the project. */
    projectKey: string;
    /** The storage the inbox clients of the project were given. */
    storage: StorageAdapter;
    /** External ids whose copy stays; absent: nobody's. */
    keep?: string[];
}
/** Notes that the storage holds a copy for this person. */
export declare function rememberInboxUser(storage: StorageAdapter, projectKey: string, userId: string): Promise<void>;
/**
 * Erases the stored inbox (the copy of the lists and the actions waiting offline) of every person of the project but the ones in `keep`, with or
 * without a client: the logout of an app that has none alive, also after a restart.
 */
export declare function eraseInboxStorage(options: InboxEraseOptions): Promise<void>;
/** The erase for an SDK, over the storage of its platform: the people in `keep` stay, the empty entries of the list count for nobody. */
export declare function eraseDeviceInbox(like: StorageLike, projectKey: string, keep?: Array<string | null | undefined>): Promise<void>;
