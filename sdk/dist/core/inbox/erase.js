"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.INBOX_NAMES = exports.INBOX_NAMESPACE = void 0;
exports.rememberInboxUser = rememberInboxUser;
exports.eraseInboxStorage = eraseInboxStorage;
exports.eraseDeviceInbox = eraseDeviceInbox;
const storage_1 = require("../storage");
const storage_scoped_1 = require("../storage-scoped");
exports.INBOX_NAMESPACE = 'espresso:inbox:v1';
exports.INBOX_NAMES = ['cache', 'queue'];
/** The people whose copy is in the storage, by project: what lets a process that never saw them find it. */
const indexKey = (projectKey) => exports.INBOX_NAMESPACE + ':' + encodeURIComponent(projectKey) + ':users';
// One change of an index at a time: each one reads the list and writes it back.
const turns = new Map();
function inTurn(key, run) {
    const next = (turns.get(key) || Promise.resolve()).then(run);
    turns.set(key, next.catch(() => undefined));
    return next;
}
function readUsers(storage, key) {
    return __awaiter(this, void 0, void 0, function* () {
        const raw = yield storage.get(key);
        if (!raw)
            return [];
        try {
            const list = JSON.parse(raw);
            return Array.isArray(list) ? list.filter((user) => typeof user === 'string') : [];
        }
        catch (_a) {
            return [];
        }
    });
}
/** Notes that the storage holds a copy for this person. */
function rememberInboxUser(storage, projectKey, userId) {
    const key = indexKey(projectKey);
    return inTurn(key, () => __awaiter(this, void 0, void 0, function* () {
        const users = yield readUsers(storage, key);
        if (users.indexOf(userId) < 0)
            yield storage.set(key, JSON.stringify(users.concat(userId)));
    }));
}
/**
 * Erases the stored inbox (the copy of the lists and the actions waiting offline) of every person of the project but the ones in `keep`, with or
 * without a client: the logout of an app that has none alive, also after a restart.
 */
function eraseInboxStorage(options) {
    const { storage, projectKey } = options;
    const keep = options.keep || [];
    const key = indexKey(projectKey);
    return inTurn(key, () => __awaiter(this, void 0, void 0, function* () {
        const users = yield readUsers(storage, key);
        const stay = users.filter((user) => keep.indexOf(user) >= 0);
        if (stay.length === users.length)
            return;
        for (const user of users)
            if (keep.indexOf(user) < 0)
                yield (0, storage_scoped_1.scopeStorage)(storage, (0, storage_scoped_1.storageScope)(exports.INBOX_NAMESPACE, projectKey, user), exports.INBOX_NAMES).clear();
        if (stay.length)
            yield storage.set(key, JSON.stringify(stay));
        else
            yield storage.remove(key);
    }));
}
/** The erase for an SDK, over the storage of its platform: the people in `keep` stay, the empty entries of the list count for nobody. */
function eraseDeviceInbox(like, projectKey, keep = []) {
    return eraseInboxStorage({ projectKey, storage: (0, storage_1.createStorageAdapter)(like), keep: keep.filter((user) => !!user) });
}
