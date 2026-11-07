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
exports.DEFAULT_FEED = void 0;
exports.toInboxError = toInboxError;
exports.toMessage = toMessage;
exports.createFeeds = createFeeds;
const http_1 = require("../http");
const types_1 = require("./types");
function toInboxError(e) {
    if (e instanceof types_1.InboxError)
        return e;
    return e instanceof http_1.CoreError ? new types_1.InboxError(e.code, e.status, e.retryAfterSeconds) : new types_1.InboxError('unknown_error', 0);
}
/** The message as the API sends it (snake_case), as the screens read it (camelCase). */
function toMessage(r) {
    return {
        id: String(r.id),
        notificationId: typeof r.notification_id === 'number' ? r.notification_id : null,
        title: r.title || '',
        body: r.body || '',
        imageUrl: r.image_url || '',
        webUrl: r.web_url || '',
        data: r.data && typeof r.data === 'object' ? r.data : {},
        category: r.category || '',
        severity: (r.severity || 'none'),
        actions: Array.isArray(r.actions) ? r.actions : [],
        seen: !!r.seen,
        seenAt: r.seen_at || null,
        read: !!r.read,
        readAt: r.read_at || null,
        clicked: !!r.clicked,
        clickedAt: r.clicked_at || null,
        archived: !!r.archived,
        pinned: !!r.pinned,
        resolvedAction: r.resolved_action || null,
        createdAt: r.created_at || '',
        expiresAt: r.expires_at || '',
    };
}
function wireFilter(f) {
    const out = {};
    if (f.state)
        out.state = f.state;
    if (f.category && f.category.length)
        out.category = f.category;
    if (f.severity && f.severity.length)
        out.severity = f.severity;
    return out;
}
exports.DEFAULT_FEED = 'all';
/**
 * Saved queries over the store: each feed is a filter, a cursor and a list of ids, so a message in two feeds is one object (INB-17.3). Answers
 * that come back after the user changed or the list was started over are dropped by the `alive` check.
 */
function createFeeds(deps) {
    const { http, store } = deps;
    let etag = null;
    let last = null;
    let config = null;
    function call(fn) {
        return __awaiter(this, void 0, void 0, function* () {
            try {
                return yield fn();
            }
            catch (e) {
                throw toInboxError(e);
            }
        });
    }
    function page(feed, cursor) {
        const f = store.feed(feed);
        const query = { limit: String(deps.pageSize), state: f.filter.state || 'active' };
        if (f.filter.category && f.filter.category.length)
            query.category = f.filter.category.join(',');
        if (f.filter.severity && f.filter.severity.length)
            query.severity = f.filter.severity.join(',');
        if (cursor)
            query.cursor = cursor;
        return call(() => __awaiter(this, void 0, void 0, function* () {
            const res = yield http.request({ method: 'GET', path: '/v1/inbox/messages', query });
            const body = res.body || {};
            return { items: (Array.isArray(body.items) ? body.items : []).map(toMessage), next: typeof body.next_cursor === 'string' ? body.next_cursor : null };
        }));
    }
    return {
        refresh(feed, filter) {
            return __awaiter(this, void 0, void 0, function* () {
                var _a, _b, _c;
                const f = store.ensureFeed(feed, filter || ((_a = store.feed(feed)) === null || _a === void 0 ? void 0 : _a.filter) || { state: 'active' });
                const alive = deps.alive();
                const gen = f.gen;
                if (f.status !== 'ready')
                    store.setStatus(feed, 'loading');
                try {
                    const { items, next } = yield page(feed, null);
                    if (alive() && ((_b = store.feed(feed)) === null || _b === void 0 ? void 0 : _b.gen) === gen)
                        store.setPage(feed, items, next, false);
                }
                catch (e) {
                    if (alive())
                        store.setStatus(feed, ((_c = store.feed(feed)) === null || _c === void 0 ? void 0 : _c.ids.length) ? 'ready' : 'error');
                    throw e;
                }
            });
        },
        loadMore(feed) {
            return __awaiter(this, void 0, void 0, function* () {
                var _a;
                const f = store.feed(feed);
                if (!f || !f.hasMore || !f.cursor || f.status === 'loading' || f.status === 'loadingMore')
                    return;
                const alive = deps.alive();
                const gen = f.gen;
                store.setStatus(feed, 'loadingMore');
                try {
                    const { items, next } = yield page(feed, f.cursor);
                    if (alive() && ((_a = store.feed(feed)) === null || _a === void 0 ? void 0 : _a.gen) === gen)
                        store.setPage(feed, items, next, true);
                }
                catch (e) {
                    if (alive())
                        store.setStatus(feed, 'ready');
                    throw e;
                }
            });
        },
        summary() {
            return __awaiter(this, void 0, void 0, function* () {
                const alive = deps.alive();
                const res = yield call(() => http.request({ method: 'GET', path: '/v1/inbox/summary', headers: etag ? { 'If-None-Match': etag } : undefined }));
                if (res.status === 304 && last) {
                    if (alive())
                        store.setSummary(last.unseen, last.unread, last.capped);
                    return last;
                }
                const b = res.body || {};
                const out = { unseen: Number(b.unseen) || 0, unread: Number(b.unread) || 0, capped: !!b.capped };
                etag = res.headers.get('ETag');
                last = out;
                if (alive())
                    store.setSummary(out.unseen, out.unread, out.capped);
                return out;
            });
        },
        counts(filters) {
            return __awaiter(this, void 0, void 0, function* () {
                const alive = deps.alive();
                const res = yield call(() => http.request({ method: 'POST', path: '/v1/inbox/counts', body: { filters: filters.map((f) => (Object.assign({ name: f.name }, wireFilter(f)))) } }));
                const b = res.body || {};
                const counts = {};
                Object.keys(b.counts || {}).forEach((k) => {
                    const c = b.counts[k];
                    counts[k] = { unseen: Number(c.unseen) || 0, unread: Number(c.unread) || 0, total: Number(c.total) || 0 };
                });
                if (alive())
                    store.setCounts(filters, counts, !!b.capped);
                return { counts, capped: !!b.capped };
            });
        },
        config() {
            if (!config) {
                config = call(() => __awaiter(this, void 0, void 0, function* () {
                    var _a;
                    const b = (yield http.request({ method: 'GET', path: '/v1/inbox/config' })).body || {};
                    return {
                        badge: b.badge === 'unread' ? 'unread' : 'unseen',
                        pageSize: Number(b.page_size) || deps.pageSize,
                        retentionDays: Number(b.retention_days) || 0,
                        maxTabs: Number(b.max_tabs) || 0,
                        features: { realtime: !!(b.features && b.features.realtime), actions: !!(b.features && b.features.actions), pin: !!(b.features && b.features.pin) },
                        tabs: (Array.isArray(b.tabs) ? b.tabs : []).map((t) => { var _a, _b, _c; return ({ id: String(t.id), names: t.names || {}, filter: { state: (_a = t.filter) === null || _a === void 0 ? void 0 : _a.state, category: (_b = t.filter) === null || _b === void 0 ? void 0 : _b.category, severity: (_c = t.filter) === null || _c === void 0 ? void 0 : _c.severity } }); }),
                        appearance: (_a = b.appearance) !== null && _a !== void 0 ? _a : null,
                    };
                }));
                config.catch(() => (config = null));
            }
            return config;
        },
    };
}
