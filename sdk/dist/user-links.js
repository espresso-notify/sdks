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
exports.UserLinks = void 0;
/**
 * What the client keeps for a switch of user (native-parity NPA-57, NPA-58): two small values in its `KeyStore`.
 *
 *  - The LINKED USER: a fingerprint (a hash of the project id and the external id, never the id) of the user the device
 *    is linked to, so that a switch is still detected after a cold start or on a new client.
 *  - The UNLINK MARK: the push tokens that may still be linked to a previous user on the server, and nothing else. It is
 *    written ahead when a switch starts, so a process killed at any point of the switch still finds it.
 *
 * A write the store refuses is kept in memory for this client, which then reads it from there. With a `MemoryKeyStore`
 * both values live as long as the client. Nothing here throws.
 */
const registration_1 = require("./registration");
class UserLinks {
    constructor(_store, _markKey, _linkedKey, _projectId) {
        this._store = _store;
        this._markKey = _markKey;
        this._linkedKey = _linkedKey;
        this._projectId = _projectId;
        /** The values the store did not take: read from here until a write lands. An empty text is a removed value. */
        this._unsaved = new Map();
        this._chain = Promise.resolve();
    }
    fingerprint(externalId) {
        return (0, registration_1.hashText)(JSON.stringify([this._projectId, externalId]));
    }
    /** The fingerprint of the linked user, or null when none is kept. */
    linked() {
        return __awaiter(this, void 0, void 0, function* () {
            return (yield this._serial(() => this._read(this._linkedKey))) || null;
        });
    }
    remember(externalId) {
        return this._serial(() => this._write(this._linkedKey, this.fingerprint(externalId)));
    }
    forget() {
        return this._serial(() => this._write(this._linkedKey, ''));
    }
    /** The marked push tokens, in the order they were marked; empty while there is no mark. */
    marked() {
        return this._serial(() => this._tokens());
    }
    /** Marks the tokens; an empty one is left out and a marked one is not added twice. */
    mark(tokens) {
        return this._serial(() => __awaiter(this, void 0, void 0, function* () {
            const current = yield this._tokens();
            const next = [...current];
            for (const token of tokens)
                if (token && !next.includes(token))
                    next.push(token);
            if (next.length > current.length)
                yield this._write(this._markKey, JSON.stringify(next));
        }));
    }
    /** Ends the mark of one token. */
    unmark(token) {
        return this._serial(() => __awaiter(this, void 0, void 0, function* () {
            const current = yield this._tokens();
            if (!current.includes(token))
                return;
            const next = current.filter((t) => t !== token);
            yield this._write(this._markKey, next.length > 0 ? JSON.stringify(next) : '');
        }));
    }
    /** Ends the whole mark: the server confirmed the erase of the device. */
    clearMark() {
        return this._serial(() => this._write(this._markKey, ''));
    }
    _tokens() {
        return __awaiter(this, void 0, void 0, function* () {
            try {
                const list = JSON.parse((yield this._read(this._markKey)) || '[]');
                return Array.isArray(list) ? list.filter((t) => typeof t === 'string' && t !== '') : [];
            }
            catch (_a) {
                return [];
            }
        });
    }
    _read(key) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            const unsaved = this._unsaved.get(key);
            if (unsaved !== undefined)
                return unsaved;
            try {
                return (yield ((_a = this._store) === null || _a === void 0 ? void 0 : _a.getItem(key))) || '';
            }
            catch (_b) {
                return '';
            }
        });
    }
    _write(key, value) {
        return __awaiter(this, void 0, void 0, function* () {
            try {
                if (!this._store)
                    throw new Error('no store');
                if (value)
                    yield this._store.setItem(key, value);
                else if (yield this._store.getItem(key)) {
                    if (typeof this._store.removeItem === 'function')
                        yield this._store.removeItem(key);
                    else
                        yield this._store.setItem(key, '');
                }
                this._unsaved.delete(key);
            }
            catch (_a) {
                this._unsaved.set(key, value);
            }
        });
    }
    _serial(fn) {
        const run = this._chain.then(fn, fn);
        this._chain = run.then(() => undefined, () => undefined);
        return run;
    }
}
exports.UserLinks = UserLinks;
