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
exports.attachInbox = attachInbox;
const EMPTY = { feeds: {}, unseen: 0, unread: 0, badge: 0, capped: false, counts: {}, status: "idle", error: null };
const CALLS = "refresh loadMore summary counts markSeen markRead markUnread archive unarchive remove click markAllSeen markAllRead archiveRead archiveAll removeAll getConfig hint".split(" ");
/** Adds `inbox` to the page client, and tells it when `identify`, `forgetDevice` and `unsubscribe` (every call that changes the identified user) change the user. */
function attachInbox(client, env) {
    const made = new WeakMap();
    Object.defineProperty(client.prototype, "inbox", {
        configurable: true,
        get() {
            return (made.get(this) || (made.set(this, facade(Object.assign({ client: this }, env))), made.get(this))).api;
        },
    });
    for (const name of ["identify", "forgetDevice", "unsubscribe"]) {
        const original = client.prototype[name];
        client.prototype[name] = async function (...args) {
            try {
                return await original.apply(this, args);
            }
            finally {
                const inbox = made.get(this);
                if (inbox)
                    inbox.userChanged();
            }
        };
    }
}
function facade(options) {
    let impl = null;
    let loading = null;
    const load = () => loading ||
        (loading = Promise.resolve().then(() => __importStar(require("./inbox-impl"))).then((m) => (impl = m.createInboxImpl(options)), (error) => {
            loading = null;
            throw error;
        }));
    const api = {
        subscribe(listener) {
            let off;
            load().then((i) => {
                if (off === undefined) {
                    off = i.api.subscribe(listener);
                    listener();
                }
            }, () => undefined);
            return () => {
                if (off)
                    off();
                off = null;
            };
        },
        getSnapshot: () => (impl ? impl.api.getSnapshot() : EMPTY),
    };
    for (const name of CALLS)
        api[name] = (...args) => load().then((i) => i.api[name](...args));
    return { api: api, userChanged: () => impl && impl.userChanged() };
}
