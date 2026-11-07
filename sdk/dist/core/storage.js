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
exports.createMemoryStorage = createMemoryStorage;
exports.resilientStorage = resilientStorage;
exports.createStorageAdapter = createStorageAdapter;
function createMemoryStorage() {
    const map = new Map();
    return {
        get(key) {
            return __awaiter(this, void 0, void 0, function* () {
                return map.has(key) ? map.get(key) : null;
            });
        },
        set(key, value) {
            return __awaiter(this, void 0, void 0, function* () {
                map.set(key, value);
            });
        },
        remove(key) {
            return __awaiter(this, void 0, void 0, function* () {
                map.delete(key);
            });
        },
    };
}
/** Wraps an adapter so that a failure of the underlying storage keeps working in memory and never throws (INB-19.5). */
function resilientStorage(inner) {
    const memory = createMemoryStorage();
    let broken = false;
    return {
        get(key) {
            return __awaiter(this, void 0, void 0, function* () {
                if (!broken) {
                    try {
                        return yield inner.get(key);
                    }
                    catch (_a) {
                        broken = true;
                    }
                }
                return memory.get(key);
            });
        },
        set(key, value) {
            return __awaiter(this, void 0, void 0, function* () {
                if (!broken) {
                    try {
                        yield inner.set(key, value);
                        return;
                    }
                    catch (_a) {
                        broken = true;
                    }
                }
                yield memory.set(key, value);
            });
        },
        remove(key) {
            return __awaiter(this, void 0, void 0, function* () {
                if (!broken) {
                    try {
                        yield inner.remove(key);
                    }
                    catch (_a) {
                        broken = true;
                    }
                }
                yield memory.remove(key);
            });
        },
    };
}
function createStorageAdapter(like) {
    return resilientStorage({
        get(key) {
            return __awaiter(this, void 0, void 0, function* () {
                var _a;
                return (_a = (yield like.getItem(key))) !== null && _a !== void 0 ? _a : null;
            });
        },
        set(key, value) {
            return __awaiter(this, void 0, void 0, function* () {
                yield like.setItem(key, value);
            });
        },
        remove(key) {
            return __awaiter(this, void 0, void 0, function* () {
                yield like.removeItem(key);
            });
        },
    });
}
