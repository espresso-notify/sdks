"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.eraseStoredInbox = eraseStoredInbox;
exports.attachInbox = attachInbox;
const EMPTY = { feeds: {}, unseen: 0, unread: 0, badge: 0, capped: false, counts: {}, status: 'idle', error: null };
const CALLS = 'refresh loadMore summary counts markSeen markRead markUnread archive unarchive remove click markAllSeen markAllRead archiveRead archiveAll removeAll getConfig hint'.split(' ');
/** Erases what the inbox stored for every person but `keep`, also in an app that never read `client.inbox`. The code loads here, with the call. @internal */
function eraseStoredInbox(storage, projectKey, keep) {
    return Promise.resolve().then(() => __importStar(require('./inbox-impl'))).then((m) => m.eraseStored(storage, projectKey, keep)).catch(() => undefined); // the call of the client keeps its own result
}
/** Adds `inbox` to the client class. */
function attachInbox(client, env) {
    const made = new WeakMap();
    Object.defineProperty(client.prototype, 'inbox', {
        configurable: true,
        get() {
            let api = made.get(this);
            if (!api)
                made.set(this, (api = facade(Object.assign({ client: this }, env))));
            return api;
        },
    });
}
function facade(options) {
    let impl = null;
    let loading = null;
    const load = () => loading || (loading = Promise.resolve().then(() => __importStar(require('./inbox-impl'))).then((m) => (impl = m.createInboxImpl(options))));
    const api = {
        subscribe(listener) {
            let off;
            load().then((i) => {
                if (off === undefined) {
                    off = i.subscribe(listener);
                    listener();
                }
            }, () => undefined);
            return () => {
                if (off)
                    off();
                off = null;
            };
        },
        getSnapshot: () => (impl ? impl.getSnapshot() : EMPTY),
    };
    for (const name of CALLS)
        api[name] = (...args) => load().then((i) => i[name](...args));
    return api;
}
