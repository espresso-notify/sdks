"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createInboxImpl = createInboxImpl;
// The inbox of the web client, loaded the first time `push.inbox` is used (src/inbox.ts is the small part a page always carries).
// The page client feeds it the user of the last `identify`, the identity token source it already has and the hints (a push that reached the page,
// the page becoming visible again). The token is asked of the source for every call and never stored, logged or queued here.
const inbox_1 = require("./core/inbox");
const storage_1 = require("./core/storage");
const ORIGIN_HELP = "origin_not_allowed: add the origin of this page to the allowed web origins of the project in the dashboard, then reload the page.";
const CALLS = "refresh loadMore summary counts markSeen markRead markUnread archive unarchive remove click markAllSeen markAllRead archiveRead archiveAll removeAll getConfig hint".split(" ");
function createInboxImpl(options) {
    var _a;
    const c = options.client;
    // The person the inbox shows: the identified user, when the page can prove it (a provider, or a token passed to identify).
    const user = () => {
        const id = c.identifiedExternalId;
        return id && (c.identityTokens.provider !== undefined || c.identityTokens.tokenOf(id)) ? id : undefined;
    };
    const win = options.win || globalThis.window;
    const doc = win && win.document;
    let local = null;
    try {
        local = (win && win.localStorage) || null;
    }
    catch (_b) {
        local = null;
    }
    const BroadcastChannelCtor = win && win.BroadcastChannel;
    // The person the inbox was given last. `setUser(null)` is a sign out and erases what is stored, so it goes only after a person: a page that has
    // identified nobody yet (a session still loading) says nothing.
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
        baseUrl: options.apiUrl,
        projectKey: c.projectId,
        tokenSource: {
            get: async () => {
                var _a;
                const id = user();
                return id ? (_a = c.identityTokens.tokenOf(id)) !== null && _a !== void 0 ? _a : (await c.identityTokens.renewFor(id)) : null;
            },
            renew: async () => {
                const id = user();
                const fresh = id && (await c.identityTokens.renewFor(id));
                if (!fresh)
                    throw new Error("identity_token_unavailable");
                return fresh;
            },
        },
        user: given,
        storage: local ? (0, storage_1.createStorageAdapter)(local) : undefined,
        broadcast: BroadcastChannelCtor ? (name) => new BroadcastChannelCtor(name) : undefined,
        headers: { "X-Espresso-SDK": `web/${options.version}` },
        lifecycle: doc
            ? (handlers) => {
                const onVisibility = () => (doc.visibilityState === "hidden" ? handlers.background() : handlers.foreground());
                const onOnline = () => handlers.online();
                doc.addEventListener("visibilitychange", onVisibility);
                win.addEventListener("online", onOnline);
                return () => {
                    doc.removeEventListener("visibilitychange", onVisibility);
                    win.removeEventListener("online", onOnline);
                };
            }
            : undefined,
    });
    // A push that reached the page (forwarded by the service worker) tells the core that fresh data may be waiting.
    try {
        const worker = win && win.navigator && win.navigator.serviceWorker;
        if (worker) {
            worker.addEventListener("message", (event) => {
                if (event.data && event.data.type === "espresso:push")
                    void client.hint("push_received");
            });
        }
    }
    catch (_c) {
        // A page without a service worker has no push to hint with; the visibility hint still works.
    }
    const api = { subscribe: client.subscribe, getSnapshot: client.getSnapshot };
    for (const name of CALLS) {
        api[name] = async (...args) => {
            follow();
            try {
                return await client[name](...args);
            }
            catch (error) {
                // The one 403 whose fix is on the integrator's side says so; the `code` stays what the API sent.
                if (error && error.code === "origin_not_allowed")
                    error.message = ORIGIN_HELP;
                throw error;
            }
        };
    }
    return { api: api, userChanged: follow };
}
