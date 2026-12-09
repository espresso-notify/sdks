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
exports.createInboxClient = createInboxClient;
const http_1 = require("../http");
const ports_1 = require("../ports");
const session_1 = require("../session");
const session_user_1 = require("../session-user");
const storage_1 = require("../storage");
const storage_scoped_1 = require("../storage-scoped");
const sync_1 = require("../sync");
const transport_1 = require("../transport");
const actions_1 = require("./actions");
const erase_1 = require("./erase");
const feeds_1 = require("./feeds");
const queue_1 = require("./queue");
const refresh_1 = require("./refresh");
const store_1 = require("./store");
const types_1 = require("./types");
function createInboxClient(options) {
    const base = (0, ports_1.defaultPorts)();
    const ports = Object.assign(Object.assign(Object.assign({}, base), (options.clock || {})), { fetch: options.fetch || base.fetch });
    const store = (0, store_1.createInboxStore)({ badge: options.badge });
    const binding = (0, session_user_1.createUserBinding)();
    const session = (0, session_1.createSession)({ ports, rule: { kind: 'web', inactivityMs: session_1.WEB_SESSION_INACTIVITY_MS }, lifecycle: options.lifecycle });
    const transport = options.transport || (0, transport_1.createDefaultTransport)(ports);
    const http = (0, http_1.createHttp)({
        baseUrl: options.baseUrl,
        ports,
        headers: () => (Object.assign(Object.assign({}, (options.headers || {})), { Authorization: 'Bearer ' + options.projectKey })),
        tokenSource: options.tokenSource,
    });
    const storage = options.storage ? (0, storage_1.resilientStorage)(options.storage) : undefined;
    const pageSize = options.pageSize || 20;
    let scope = null;
    let generation = 0;
    let destroyed = false;
    const alive = () => {
        const mine = generation;
        return () => mine === generation;
    };
    const need = () => {
        if (!scope || destroyed)
            throw new types_1.InboxError('inbox_not_identified', 0);
        return scope;
    };
    /**
     * The storage of this person. Taking it erases what any other person left, also in an earlier run, and notes them in the index of the project; a
     * write notes them again, so a copy erased from elsewhere (another tab) and written back is still found.
     */
    function personStorage(inner, user, stillMine) {
        const projectKey = options.projectKey;
        const own = (0, storage_scoped_1.scopeStorage)(inner, (0, storage_scoped_1.storageScope)(erase_1.INBOX_NAMESPACE, projectKey, user), erase_1.INBOX_NAMES);
        void (0, erase_1.eraseInboxStorage)({ projectKey, storage: inner, keep: [user] }).catch(() => undefined);
        const remember = () => void (0, erase_1.rememberInboxUser)(inner, projectKey, user).catch(() => undefined);
        remember();
        return Object.assign(Object.assign({}, own), { set: (key, value) => __awaiter(this, void 0, void 0, function* () {
                yield own.set(key, value);
                if (stillMine())
                    remember();
            }) });
    }
    function setup(user) {
        const cleanup = (0, storage_scoped_1.createCleanup)();
        const stillMine = alive();
        const scoped = storage ? personStorage(storage, user, stillMine) : undefined;
        const sync = (0, sync_1.createBroadcastSync)({ factory: options.broadcast, name: (0, storage_scoped_1.storageScope)(erase_1.INBOX_NAMESPACE, options.projectKey, user), ports, visible: session.isForeground() });
        const holder = {};
        const persist = () => {
            if (scoped && stillMine())
                void scoped.set('cache', JSON.stringify(store.toCache())).catch(() => undefined);
        };
        const share = () => {
            if (stillMine())
                sync.post('state', { record: store.toCache(), at: ports.now() });
        };
        const feeds = (0, feeds_1.createFeeds)({ http, store, pageSize, alive });
        const refresh = (0, refresh_1.createRefresh)({
            ports,
            store,
            feeds,
            isVisible: () => session.isForeground(),
            isLeader: () => sync.isLeader(),
            alive,
            onFresh: () => {
                persist();
                share();
            },
        });
        const actions = (0, actions_1.createActions)({
            http,
            store,
            ports,
            queue: () => holder.queue,
            onEntry: (entry) => sync.post('apply', entry),
            onSettled: () => {
                persist();
                share();
            },
            reconcile: () => void feeds.summary().catch(() => undefined),
        });
        const queue = (0, queue_1.createEntryQueue)({
            ports,
            storage: scoped,
            send: actions.send,
            onOverflow: () => options.onWarning && options.onWarning('queue_overflow'),
        });
        holder.queue = queue;
        sync.onMessage((type, payload) => {
            if (!stillMine())
                return;
            if (type === 'apply')
                actions.applyRemote(payload);
            else if (type === 'state') {
                const m = payload;
                store.hydrate(m.record, true);
                refresh.markFresh(m.at);
            }
        });
        store.reset();
        store.ensureFeed(feeds_1.DEFAULT_FEED, { state: 'active' });
        scope = {
            feeds,
            actions,
            queue,
            refresh,
            sync,
            stop() {
                actions.stop();
                queue.stop();
                sync.close();
            },
            wipe: cleanup,
        };
        if (scoped) {
            cleanup.add(() => queue.clear());
            cleanup.add(() => scoped.clear());
        }
        transport.start(refresh);
        if (scoped) {
            // The cache first, then what the queue still owes the server on top of it: an action taken offline stays done on the screen after a restart.
            void Promise.all([scoped.get('cache').catch(() => null), queue.load().catch(() => undefined)]).then(([raw]) => {
                if (!stillMine())
                    return;
                if (raw)
                    store.hydrate(JSON.parse(raw));
                queue.pending().forEach((entry) => actions.applyRemote(entry));
            }).catch(() => undefined);
        }
    }
    /** Drops the person: `wipe` is for logout and a change of user, not for a client that is merely closed (the data stays for the next start). */
    function teardown(wipe) {
        generation += 1;
        const gone = scope;
        scope = null;
        transport.stop();
        if (gone) {
            gone.stop();
            if (wipe)
                void gone.wipe.run();
        }
        store.reset();
    }
    session.events.on('foreground', () => {
        if (!scope)
            return;
        scope.sync.setVisible(true);
        void transport.hint('foreground');
    });
    session.events.on('background', () => scope && scope.sync.setVisible(false));
    session.events.on('online', () => scope && void scope.queue.nudge());
    (0, session_user_1.bindSessionToUser)(binding, session);
    binding.onChange((next) => {
        teardown(true);
        if (next !== null && !destroyed)
            setup(next);
    });
    if (options.user)
        binding.set(options.user);
    const ids = (run) => (list) => __awaiter(this, void 0, void 0, function* () { return run(need(), list); });
    const bulk = (action) => (filter) => __awaiter(this, void 0, void 0, function* () { return need().actions.bulk(action, filter); });
    const bulkDone = (action) => (filter) => __awaiter(this, void 0, void 0, function* () { return void (yield need().actions.bulk(action, filter)); });
    return {
        refresh(feed, filter) {
            return __awaiter(this, void 0, void 0, function* () {
                var _a;
                const s = need();
                if (!feed)
                    return s.refresh.all();
                store.ensureFeed(feed, filter || ((_a = store.feed(feed)) === null || _a === void 0 ? void 0 : _a.filter) || { state: 'active' });
                yield Promise.all([s.feeds.refresh(feed), s.feeds.summary()]);
            });
        },
        loadMore(feed) {
            return __awaiter(this, void 0, void 0, function* () {
                yield need().feeds.loadMore(feed || feeds_1.DEFAULT_FEED);
            });
        },
        summary() {
            return __awaiter(this, void 0, void 0, function* () {
                return need().feeds.summary();
            });
        },
        counts(filters) {
            return __awaiter(this, void 0, void 0, function* () {
                return need().feeds.counts(filters);
            });
        },
        markSeen: ids((s, l) => s.actions.ids('seen', l)),
        markRead: ids((s, l) => s.actions.ids('read', l)),
        markUnread: ids((s, l) => s.actions.ids('unread', l)),
        archive: ids((s, l) => s.actions.ids('archive', l)),
        unarchive: ids((s, l) => __awaiter(this, void 0, void 0, function* () {
            // An id the screen never loaded (a bulk archive reaches the whole inbox) comes back on the server only: the feeds are asked again.
            const unknown = (typeof l === 'string' ? [l] : l).some((id) => !store.get(id));
            yield s.actions.ids('unarchive', l);
            if (unknown)
                void s.refresh.all().catch(() => undefined);
        })),
        remove: ids((s, l) => s.actions.ids('delete', l)),
        click: ids((s, l) => s.actions.ids('click', l)),
        markAllSeen: bulkDone('seen_all'),
        markAllRead: bulkDone('read_all'),
        archiveRead: bulk('archive_read'),
        archiveAll: bulk('archive_all'),
        removeAll(o) {
            return __awaiter(this, void 0, void 0, function* () {
                yield need().actions.bulk('delete_all', o && o.filter, o && o.confirm);
            });
        },
        getConfig() {
            return __awaiter(this, void 0, void 0, function* () {
                const config = yield need().feeds.config();
                if (!options.badge)
                    store.setBadge(config.badge);
                return config;
            });
        },
        hint(hint) {
            return __awaiter(this, void 0, void 0, function* () {
                if (scope && !destroyed)
                    yield transport.hint(hint);
            });
        },
        setUser(externalId) {
            if (destroyed)
                return;
            binding.set(externalId);
            // A sign out also reaches what an earlier run stored, when this client never knew that person.
            if (externalId === null && storage)
                void (0, erase_1.eraseInboxStorage)({ projectKey: options.projectKey, storage }).catch(() => undefined);
        },
        subscribe: store.subscribe,
        getSnapshot: store.getSnapshot,
        destroy() {
            if (destroyed)
                return;
            destroyed = true;
            teardown(false);
            session.stop();
        },
    };
}
