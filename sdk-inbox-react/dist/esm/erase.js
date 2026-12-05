import { eraseInboxStorage } from '@espresso-notify/core/inbox';
import { webDefaults } from './webDefaults';
/**
 * Erases what the inbox of the project stored on this device (the copy of the lists and the actions waiting offline). Call it at the sign out when
 * no provider stays mounted to receive `userId={null}`: the screens unmount, or the page was opened again with nobody signed in.
 */
export async function eraseInbox(options) {
    const storage = options.storage || webDefaults().storage;
    if (storage)
        await eraseInboxStorage({ projectKey: options.projectKey, storage });
}
