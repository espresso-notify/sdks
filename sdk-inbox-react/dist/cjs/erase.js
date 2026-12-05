"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.eraseInbox = eraseInbox;
const inbox_1 = require("@espresso-notify/core/inbox");
const webDefaults_1 = require("./webDefaults");
/**
 * Erases what the inbox of the project stored on this device (the copy of the lists and the actions waiting offline). Call it at the sign out when
 * no provider stays mounted to receive `userId={null}`: the screens unmount, or the page was opened again with nobody signed in.
 */
async function eraseInbox(options) {
    const storage = options.storage || (0, webDefaults_1.webDefaults)().storage;
    if (storage)
        await (0, inbox_1.eraseInboxStorage)({ projectKey: options.projectKey, storage });
}
