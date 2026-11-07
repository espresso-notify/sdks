"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.storageScope = storageScope;
exports.scopeStorage = scopeStorage;
exports.createCleanup = createCleanup;
/** The prefix of the keys of one person: derived from the project and the user, never from a token (INB-19.3). */
function storageScope(namespace, projectKey, userId) {
    return namespace + ':' + encodeURIComponent(projectKey) + ':' + encodeURIComponent(userId) + ':';
}
function scopeStorage(inner, prefix, names) {
    // After a clear the scope is closed for good: a write still in flight from the person who left must not bring a key back.
    let closed = false;
    const allowed = (key) => !closed && names.indexOf(key) >= 0;
    return {
        get: async (key) => (allowed(key) ? inner.get(prefix + key) : null),
        set: async (key, value) => {
            if (allowed(key))
                await inner.set(prefix + key, value);
        },
        remove: async (key) => {
            if (allowed(key))
                await inner.remove(prefix + key);
        },
        clear: async () => {
            closed = true;
            for (const name of names)
                await inner.remove(prefix + name);
        },
    };
}
function createCleanup() {
    let hooks = [];
    return {
        add: (hook) => void hooks.push(hook),
        async run() {
            const now = hooks;
            hooks = [];
            for (const hook of now) {
                try {
                    await hook();
                }
                catch (_a) {
                    /* the others still run */
                }
            }
        },
    };
}
