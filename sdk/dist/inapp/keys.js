"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.IN_APP_KEY_PREFIX = void 0;
/**
 * The family of keys the in-app messages write in the storage of the app: the cache of the set, the documents, the images, the state and the queued
 * events (`esp.inapp.<project>.…`, named by the core) and the secret of the device (`esp.inapp.secret.<project>`). `RN_STORAGE_KEYS.inApp` is this prefix,
 * so `wipeLocalData` and its test see all of it.
 * @internal
 */
exports.IN_APP_KEY_PREFIX = 'esp.inapp.';
