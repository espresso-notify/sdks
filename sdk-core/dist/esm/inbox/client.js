import { createHttp } from '../http';
import { defaultPorts } from '../ports';
import { createSession, WEB_SESSION_INACTIVITY_MS } from '../session';
import { bindSessionToUser, createUserBinding } from '../session-user';
import { resilientStorage } from '../storage';
import { createCleanup, scopeStorage, storageScope } from '../storage-scoped';
import { createBroadcastSync } from '../sync';
import { createDefaultTransport } from '../transport';
import { createActions } from './actions';
import { INBOX_NAMES, INBOX_NAMESPACE, eraseInboxStorage, rememberInboxUser } from './erase';
import { DEFAULT_FEED, createFeeds } from './feeds';
import { createEntryQueue } from './queue';
import { createRefresh } from './refresh';
import { createInboxStore } from './store';
import { InboxError } from './types';
export function createInboxClient(options) {
    const base = defaultPorts();
    const ports = { ...base, ...(options.clock || {}), fetch: options.fetch || base.fetch };
    const store = createInboxStore({ badge: options.badge });
    const binding = createUserBinding();
    const session = createSession({ ports, rule: { kind: 'web', inactivityMs: WEB_SESSION_INACTIVITY_MS }, lifecycle: options.lifecycle });
    const transport = options.transport || createDefaultTransport(ports);
    const http = createHttp({
        baseUrl: options.baseUrl,
        ports,
        headers: () => ({ ...(options.headers || {}), Authorization: 'Bearer ' + options.projectKey }),
        tokenSource: options.tokenSource,
    });
    const storage = options.storage ? resilientStorage(options.storage) : undefined;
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
            throw new InboxError('inbox_not_identified', 0);
        return scope;
    };
    /**
     * The storage of this person. Taking it erases what any other person left, also in an earlier run, and notes them in the index of the project; a
     * write notes them again, so a copy erased from elsewhere (another tab) and written back is still found.
     */
    function personStorage(inner, user, stillMine) {
        const projectKey = options.projectKey;
        const own = scopeStorage(inner, storageScope(INBOX_NAMESPACE, projectKey, user), INBOX_NAMES);
        void eraseInboxStorage({ projectKey, storage: inner, keep: [user] }).catch(() => undefined);
        const remember = () => void rememberInboxUser(inner, projectKey, user).catch(() => undefined);
        remember();
        return {
            ...own,
            set: async (key, value) => {
                await own.set(key, value);
                if (stillMine())
                    remember();
            },
        };
    }
    function setup(user) {
        const cleanup = createCleanup();
        const stillMine = alive();
        const scoped = storage ? personStorage(storage, user, stillMine) : undefined;
        const sync = createBroadcastSync({ factory: options.broadcast, name: storageScope(INBOX_NAMESPACE, options.projectKey, user), ports, visible: session.isForeground() });
        const holder = {};
        const persist = () => {
            if (scoped && stillMine())
                void scoped.set('cache', JSON.stringify(store.toCache())).catch(() => undefined);
        };
        const share = () => {
            if (stillMine())
                sync.post('state', { record: store.toCache(), at: ports.now() });
        };
        const feeds = createFeeds({ http, store, pageSize, alive });
        const refresh = createRefresh({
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
        const actions = createActions({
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
        const queue = createEntryQueue({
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
        store.ensureFeed(DEFAULT_FEED, { state: 'active' });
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
    bindSessionToUser(binding, session);
    binding.onChange((next) => {
        teardown(true);
        if (next !== null && !destroyed)
            setup(next);
    });
    if (options.user)
        binding.set(options.user);
    const ids = (run) => async (list) => run(need(), list);
    const bulk = (action) => async (filter) => need().actions.bulk(action, filter);
    const bulkDone = (action) => async (filter) => void (await need().actions.bulk(action, filter));
    return {
        async refresh(feed, filter) {
            var _a;
            const s = need();
            if (!feed)
                return s.refresh.all();
            store.ensureFeed(feed, filter || ((_a = store.feed(feed)) === null || _a === void 0 ? void 0 : _a.filter) || { state: 'active' });
            await Promise.all([s.feeds.refresh(feed), s.feeds.summary()]);
        },
        async loadMore(feed) {
            await need().feeds.loadMore(feed || DEFAULT_FEED);
        },
        async summary() {
            return need().feeds.summary();
        },
        async counts(filters) {
            return need().feeds.counts(filters);
        },
        markSeen: ids((s, l) => s.actions.ids('seen', l)),
        markRead: ids((s, l) => s.actions.ids('read', l)),
        markUnread: ids((s, l) => s.actions.ids('unread', l)),
        archive: ids((s, l) => s.actions.ids('archive', l)),
        unarchive: ids(async (s, l) => {
            // An id the screen never loaded (a bulk archive reaches the whole inbox) comes back on the server only: the feeds are asked again.
            const unknown = (typeof l === 'string' ? [l] : l).some((id) => !store.get(id));
            await s.actions.ids('unarchive', l);
            if (unknown)
                void s.refresh.all().catch(() => undefined);
        }),
        remove: ids((s, l) => s.actions.ids('delete', l)),
        click: ids((s, l) => s.actions.ids('click', l)),
        markAllSeen: bulkDone('seen_all'),
        markAllRead: bulkDone('read_all'),
        archiveRead: bulk('archive_read'),
        archiveAll: bulk('archive_all'),
        async removeAll(o) {
            await need().actions.bulk('delete_all', o && o.filter, o && o.confirm);
        },
        async getConfig() {
            const config = await need().feeds.config();
            if (!options.badge)
                store.setBadge(config.badge);
            return config;
        },
        async hint(hint) {
            if (scope && !destroyed)
                await transport.hint(hint);
        },
        setUser(externalId) {
            if (destroyed)
                return;
            binding.set(externalId);
            // A sign out also reaches what an earlier run stored, when this client never knew that person.
            if (externalId === null && storage)
                void eraseInboxStorage({ projectKey: options.projectKey, storage }).catch(() => undefined);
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
