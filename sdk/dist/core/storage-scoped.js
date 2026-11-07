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
        get: (key) => __awaiter(this, void 0, void 0, function* () { return (allowed(key) ? inner.get(prefix + key) : null); }),
        set: (key, value) => __awaiter(this, void 0, void 0, function* () {
            if (allowed(key))
                yield inner.set(prefix + key, value);
        }),
        remove: (key) => __awaiter(this, void 0, void 0, function* () {
            if (allowed(key))
                yield inner.remove(prefix + key);
        }),
        clear: () => __awaiter(this, void 0, void 0, function* () {
            closed = true;
            for (const name of names)
                yield inner.remove(prefix + name);
        }),
    };
}
function createCleanup() {
    let hooks = [];
    return {
        add: (hook) => void hooks.push(hook),
        run() {
            return __awaiter(this, void 0, void 0, function* () {
                const now = hooks;
                hooks = [];
                for (const hook of now) {
                    try {
                        yield hook();
                    }
                    catch (_a) {
                        /* the others still run */
                    }
                }
            });
        },
    };
}
