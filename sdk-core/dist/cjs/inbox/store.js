"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CACHE_MESSAGES = void 0;
exports.inFeed = inFeed;
exports.counted = counted;
exports.createInboxStore = createInboxStore;
/** Whether a message belongs in a feed: archived or not, the categories and the severities. unseen/unread/read re-apply at the next refresh. */
function inFeed(f, m) {
    if ((f.state === 'archived') !== m.archived)
        return false;
    return matchesTags(f, m);
}
function matchesTags(f, m) {
    if (f.category && f.category.length && f.category.indexOf(m.category) < 0)
        return false;
    return !(f.severity && f.severity.length && f.severity.indexOf(m.severity) < 0);
}
/** Whether the server counts the message for the filter: the strict state, as the counts route reads it. */
function counted(f, m) {
    const s = f.state || 'active';
    const ok = s === 'archived' ? m.archived : !m.archived && (s === 'active' || (s === 'unseen' ? !m.seen : s === 'unread' ? !m.read : m.read));
    return ok && matchesTags(f, m);
}
exports.CACHE_MESSAGES = 50;
const same = (a, b) => {
    const x = a;
    const y = b;
    for (const k of Object.keys(x)) {
        if (x[k] !== y[k] && (typeof x[k] !== 'object' || JSON.stringify(x[k]) !== JSON.stringify(y[k])))
            return false;
    }
    return Object.keys(x).length === Object.keys(y).length;
};
const EMPTY = { feeds: {}, unseen: 0, unread: 0, badge: 0, capped: false, counts: {}, status: 'idle', error: null };
function sameArray(a, b) {
    return a.length === b.length && a.every((v, i) => v === b[i]);
}
function createInboxStore(options = {}) {
    const messages = new Map();
    const feeds = new Map();
    const listeners = [];
    let snap = EMPTY;
    let unseen = 0;
    let unread = 0;
    let capped = false;
    let counts = {};
    let filters = [];
    let status = 'idle';
    let error = null;
    let badge = options.badge || 'unseen';
    let depth = 0;
    let gens = 0;
    function build() {
        const out = {};
        feeds.forEach((f, id) => {
            const items = f.ids.map((i) => messages.get(i)).filter((m) => !!m && inFeed(f.filter, m));
            const prev = snap.feeds[id];
            out[id] = prev && prev.hasMore === f.hasMore && prev.status === f.status && prev.stale === f.stale && sameArray(prev.items, items) ? prev : { items, hasMore: f.hasMore, status: f.status, stale: f.stale };
        });
        const ids = Object.keys(out);
        const feedsSame = ids.length === Object.keys(snap.feeds).length && ids.every((id) => snap.feeds[id] === out[id]);
        const keep = (k, c) => {
            const p = snap.counts[k];
            return p && p.unseen === c.unseen && p.unread === c.unread && p.total === c.total ? p : c;
        };
        const nextCounts = {};
        Object.keys(counts).forEach((k) => (nextCounts[k] = keep(k, counts[k])));
        const countKeys = Object.keys(nextCounts);
        const countsSame = countKeys.length === Object.keys(snap.counts).length && countKeys.every((k) => snap.counts[k] === nextCounts[k]);
        const shown = badge === 'unread' ? unread : unseen;
        if (feedsSame && countsSame && snap.unseen === unseen && snap.unread === unread && snap.badge === shown && snap.capped === capped && snap.status === status && snap.error === error)
            return snap;
        return { feeds: feedsSame ? snap.feeds : out, unseen, unread, badge: shown, capped, counts: countsSame ? snap.counts : nextCounts, status, error };
    }
    function commit() {
        if (depth > 0)
            return;
        const next = build();
        if (next === snap)
            return;
        snap = next;
        listeners.slice().forEach((l) => l());
    }
    function run(fn) {
        depth += 1;
        try {
            return fn();
        }
        finally {
            depth -= 1;
            commit();
        }
    }
    function gc() {
        const used = new Set();
        feeds.forEach((f) => f.ids.forEach((i) => used.add(i)));
        messages.forEach((_m, id) => {
            if (!used.has(id))
                messages.delete(id);
        });
    }
    function put(m) {
        const old = messages.get(m.id);
        if (!old || !same(old, m))
            messages.set(m.id, m);
    }
    const zero = () => ({ unseen: 0, unread: 0, total: 0 });
    return {
        subscribe(listener) {
            listeners.push(listener);
            return () => void listeners.splice(listeners.indexOf(listener) >>> 0, 1);
        },
        getSnapshot: () => snap,
        get: (id) => messages.get(id),
        all: () => Array.from(messages.values()),
        feed: (id) => feeds.get(id),
        feedIds: () => Array.from(feeds.keys()),
        ensureFeed(id, filter) {
            return run(() => {
                const old = feeds.get(id);
                if (old && JSON.stringify(old.filter) === JSON.stringify(filter))
                    return old;
                const feed = { filter, ids: [], cursor: null, hasMore: false, status: 'idle', stale: false, gen: ++gens };
                feeds.set(id, feed);
                gc();
                return feed;
            });
        },
        setStatus(id, next) {
            run(() => {
                const f = feeds.get(id);
                if (f)
                    f.status = next;
            });
        },
        setPage(id, items, cursor, append) {
            run(() => {
                const f = feeds.get(id);
                if (!f)
                    return;
                items.forEach(put);
                const ids = items.map((m) => m.id);
                f.ids = append ? f.ids.concat(ids.filter((i) => f.ids.indexOf(i) < 0)) : ids;
                f.cursor = cursor;
                f.hasMore = cursor !== null;
                f.stale = false;
                f.status = 'ready';
                if (!append) {
                    f.gen = ++gens;
                    gc();
                }
            });
        },
        setSummary(u, r, c) {
            run(() => {
                unseen = u;
                unread = r;
                capped = c;
            });
        },
        setCounts(next, result, c) {
            run(() => {
                filters = next;
                counts = result;
                capped = c;
            });
        },
        countFilters: () => filters,
        setError(code) {
            run(() => {
                error = code;
                if (code)
                    status = 'error';
                else if (status === 'error')
                    status = 'ready';
            });
        },
        setStatusAll(next) {
            run(() => {
                status = next;
                if (next === 'ready')
                    error = null;
            });
        },
        setBadge(mode) {
            run(() => {
                badge = mode;
            });
        },
        replace(id, next) {
            return run(() => {
                const old = messages.get(id);
                if (next)
                    put(next);
                else
                    messages.delete(id);
                return old;
            });
        },
        deltaOf(before, after) {
            const d = { unseen: 0, unread: 0, tabs: {} };
            const active = { state: 'active' };
            const n = (m, f, k) => (m && counted(f, m) && (k === 'seen' ? !m.seen : !m.read) ? 1 : 0);
            d.unseen = n(after, active, 'seen') - n(before, active, 'seen');
            d.unread = n(after, active, 'read') - n(before, active, 'read');
            filters.forEach((f) => {
                const total = (after && counted(f, after) ? 1 : 0) - (before && counted(f, before) ? 1 : 0);
                d.tabs[f.name] = { unseen: n(after, f, 'seen') - n(before, f, 'seen'), unread: n(after, f, 'read') - n(before, f, 'read'), total };
            });
            return d;
        },
        adjust(delta, sign) {
            run(() => {
                unseen = Math.max(0, unseen + sign * delta.unseen);
                unread = Math.max(0, unread + sign * delta.unread);
                const next = {};
                Object.keys(counts).forEach((k) => {
                    const c = counts[k];
                    const d = delta.tabs[k] || zero();
                    next[k] = { unseen: Math.max(0, c.unseen + sign * d.unseen), unread: Math.max(0, c.unread + sign * d.unread), total: Math.max(0, c.total + sign * d.total) };
                });
                counts = next;
            });
        },
        batch: run,
        toCache() {
            const out = { v: 1, feeds: {}, unseen, unread, capped };
            feeds.forEach((f, id) => {
                const items = f.ids.map((i) => messages.get(i)).filter((m) => !!m);
                if (!items.length)
                    return;
                const cut = items.length > exports.CACHE_MESSAGES;
                out.feeds[id] = { filter: f.filter, items: items.slice(0, exports.CACHE_MESSAGES), cursor: cut ? null : f.cursor };
            });
            return out;
        },
        hydrate(record, fresh) {
            run(() => {
                if (!record || record.v !== 1 || !record.feeds)
                    return;
                let loaded = false;
                Object.keys(record.feeds).forEach((id) => {
                    const f = feeds.get(id);
                    const saved = record.feeds[id];
                    if (!f || (!fresh && (f.ids.length || f.status === 'ready')) || JSON.stringify(f.filter) !== JSON.stringify(saved.filter))
                        return;
                    saved.items.forEach(put);
                    f.ids = saved.items.map((m) => m.id);
                    f.cursor = saved.cursor;
                    f.hasMore = saved.cursor !== null;
                    f.stale = !fresh;
                    if (fresh)
                        f.status = 'ready';
                    loaded = true;
                });
                if (loaded) {
                    unseen = record.unseen;
                    unread = record.unread;
                    capped = record.capped;
                }
            });
        },
        reset() {
            run(() => {
                messages.clear();
                feeds.clear();
                unseen = unread = 0;
                capped = false;
                counts = {};
                filters = [];
                status = 'idle';
                error = null;
            });
        },
    };
}
