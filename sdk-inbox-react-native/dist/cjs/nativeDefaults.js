"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.asyncStorageAdapter = asyncStorageAdapter;
exports.findAsyncStorage = findAsyncStorage;
exports.nativeDefaults = nativeDefaults;
const core_1 = require("@espresso-notify/core");
const react_native_1 = require("react-native");
/**
 * The adapter over `AsyncStorage` for the cache and the offline queue. Pass the module (or any object with `getItem`, `setItem` and
 * `removeItem`); a storage that throws never reaches the app, the cache falls back to memory (INB-19.5).
 */
function asyncStorageAdapter(storage) {
    return (0, core_1.createStorageAdapter)(storage);
}
/** The `AsyncStorage` of the app when it is installed, or null: the package does not require it. */
function findAsyncStorage() {
    try {
        // An optional peer: Metro leaves a `require` inside `try` alone when the package is not installed.
        const mod = require('@react-native-async-storage/async-storage');
        const storage = (mod && (mod.default || mod));
        return storage && typeof storage.getItem === 'function' ? storage : null;
    }
    catch {
        return null;
    }
}
/**
 * The pieces the app gives the inbox: `AsyncStorage` when it is installed (memory otherwise) and `AppState` for the foreground and background
 * hints. Nothing runs when the module is imported; call it from the provider, after mount.
 */
function nativeDefaults() {
    const out = {};
    const found = findAsyncStorage();
    if (found)
        out.storage = asyncStorageAdapter(found);
    out.lifecycle = (handlers) => {
        const subscription = react_native_1.AppState.addEventListener('change', (state) => (state === 'active' ? handlers.foreground() : handlers.background()));
        return () => subscription.remove();
    };
    return out;
}
