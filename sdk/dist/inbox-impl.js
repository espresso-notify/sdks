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
exports.eraseStored = eraseStored;
exports.createInboxImpl = createInboxImpl;
// The inbox of the client, loaded the first time `client.inbox` is used (src/inbox.ts is the small part an app always carries).
// The calls go out through the transport of the SDK like every other call (the key, the SDK header, the consent gate, request signing). The token comes
// from the identity token provider and its single renewal; it is asked for every call and never stored, logged or queued here.
const inbox_1 = require("./core/inbox");
const erase_1 = require("./core/inbox/erase");
const storage_1 = require("./core/storage");
const network_1 = require("./inapp/network");
const ORIGIN_HELP = 'origin_not_allowed: add the origin of this app to the allowed origins of the project in the dashboard.';
const CALLS = 'refresh loadMore summary counts markSeen markRead markUnread archive unarchive remove click markAllSeen markAllRead archiveRead archiveAll removeAll getConfig hint'.split(' ');
/** Erases the stored inbox of every person but `keep`, with or without a client. */
function eraseStored(storage, projectKey, keep) {
    return __awaiter(this, void 0, void 0, function* () {
        if (storage && typeof storage.getItem === 'function' && typeof storage.setItem === 'function')
            yield (0, erase_1.eraseDeviceInbox)(storage, projectKey, [keep]);
    });
}
function createInboxImpl(options) {
    var _a;
    const c = options.client;
    // The person the inbox shows: the identified user, when the app can prove it (a provider, or a token passed to identify).
    const user = () => {
        const id = c.devices._currentExternalId();
        return id && (c.devices._identityTokenProvider !== null || c.devices._identityTokenOf()) ? id : undefined;
    };
    const storage = options.asyncStorage();
    const state = options.appState();
    // The person the inbox was given last. `setUser(null)` is a sign out and erases what is stored, so it goes only after a person: an app that has
    // identified nobody yet since it opened says nothing.
    let given = (_a = user()) !== null && _a !== void 0 ? _a : null;
    const follow = () => {
        var _a;
        const next = (_a = user()) !== null && _a !== void 0 ? _a : null;
        if (next === null && given === null)
            return;
        given = next;
        client.setUser(next);
    };
    const client = (0, inbox_1.createInboxClient)({
        baseUrl: c.baseURL,
        projectKey: c.projectId,
        fetch: (0, network_1.apiFetch)(c._transport, c.baseURL),
        tokenSource: {
            get: () => __awaiter(this, void 0, void 0, function* () {
                const id = user();
                if (!id)
                    return null;
                const kept = c.devices._identityTokenOf();
                if (kept)
                    return kept;
                try {
                    return yield c.devices._renewIdentityTokenForInApp();
                }
                catch (_a) {
                    return null;
                }
            }),
            renew: () => c.devices._renewIdentityTokenForInApp(),
        },
        user: given,
        storage: storage && typeof storage.getItem === 'function' && typeof storage.setItem === 'function' ? (0, storage_1.createStorageAdapter)(storage) : undefined,
        lifecycle: (handlers) => {
            if (!state || typeof state.addEventListener !== 'function')
                return () => undefined;
            let previous = state.currentState || 'active';
            const subscription = state.addEventListener('change', (next) => {
                if (next === 'active' && previous !== 'active')
                    handlers.foreground();
                else if (next !== 'active' && previous === 'active')
                    handlers.background();
                previous = next;
            });
            return () => {
                if (subscription && typeof subscription.remove === 'function')
                    subscription.remove();
            };
        },
    });
    // A push received with the app open tells the core that fresh data may be waiting; the client cleans it up with its other listeners.
    try {
        c._trackingUnsubscribes.push(c._displayAdapter.onReceived(() => void client.hint('push_received')));
    }
    catch (_b) {
        // An adapter that cannot listen leaves the foreground hint.
    }
    // Every change of the user of the client goes through this hook (`Devices._inApp` in src/index.ts): register, identify, unregister, forgetDevice, wipeLocalData.
    const hook = c.devices._inApp;
    if (hook) {
        const identityChanged = hook.identityChanged;
        hook.identityChanged = (externalId, incoming) => {
            identityChanged.call(hook, externalId, incoming);
            follow();
        };
    }
    const api = { subscribe: client.subscribe, getSnapshot: client.getSnapshot };
    for (const name of CALLS) {
        api[name] = (...args) => __awaiter(this, void 0, void 0, function* () {
            follow();
            try {
                return yield client[name](...args);
            }
            catch (error) {
                // The one 403 whose fix is on the integrator's side says so; the `code` stays what the API sent.
                if (error && error.code === 'origin_not_allowed')
                    error.message = ORIGIN_HELP;
                throw error;
            }
        });
    }
    return api;
}
