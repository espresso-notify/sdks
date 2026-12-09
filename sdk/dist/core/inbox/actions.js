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
exports.MAX_IDS = exports.COALESCE_MS = void 0;
exports.createActions = createActions;
const batch_queue_1 = require("../batch-queue");
const feeds_1 = require("./feeds");
const store_1 = require("./store");
const types_1 = require("./types");
exports.COALESCE_MS = 250;
exports.MAX_IDS = 100;
/** The most ids a bulk archive lists: the cap of messages per user. */
const MAX_LISTED = 500;
const FIELDS = ['seen', 'seenAt', 'read', 'readAt', 'clicked', 'clickedAt', 'archived'];
function transform(action, m, now) {
    const seen = { seen: true, seenAt: m.seenAt || now };
    switch (action) {
        case 'seen':
            return m.seen ? m : Object.assign(Object.assign({}, m), seen);
        case 'read':
            return m.read && m.seen ? m : Object.assign(Object.assign(Object.assign({}, m), seen), { read: true, readAt: m.readAt || now });
        case 'unread':
            return Object.assign(Object.assign({}, m), { read: false, readAt: null });
        case 'archive':
            return Object.assign(Object.assign({}, m), { archived: true });
        case 'unarchive':
            return Object.assign(Object.assign({}, m), { archived: false });
        case 'click':
            return Object.assign(Object.assign(Object.assign({}, m), seen), { read: true, readAt: m.readAt || now, clicked: true, clickedAt: m.clickedAt || now });
        default:
            return null;
    }
}
const BULK_ACTION = { seen_all: 'seen', read_all: 'read', archive_all: 'archive', archive_read: 'archive', delete_all: 'delete' };
function createActions(deps) {
    const { store, ports } = deps;
    const ops = new Map();
    // True from a request that failed on the network until one that went through: new entries wait behind the first, so they are answered as queued.
    let offline = false;
    const buffers = { seen: null, read: null };
    function apply(action, ids) {
        const change = { before: new Map(), after: new Map() };
        const now = new Date(ports.now()).toISOString();
        store.batch(() => {
            for (const id of ids) {
                const m = store.get(id);
                if (!m)
                    continue;
                const next = transform(action, m, now);
                store.replace(id, next);
                change.before.set(id, m);
                change.after.set(id, store.get(id));
                store.adjust(store.deltaOf(m, store.get(id)), 1);
            }
        });
        return change;
    }
    /**
     * Puts back what the change did to these ids: the fields it set, and only where they still hold the value it gave them. A later change of the
     * same message (a click after a failed archive) stays.
     */
    function revert(change, only) {
        store.batch(() => {
            change.before.forEach((before, id) => {
                if (only && !only.has(id))
                    return;
                const made = change.after.get(id);
                const current = store.get(id);
                let next;
                if (!made)
                    next = current ? undefined : before;
                else if (current) {
                    const patch = {};
                    FIELDS.forEach((k) => {
                        if (current[k] === made[k] && made[k] !== before[k])
                            patch[k] = before[k];
                    });
                    next = Object.keys(patch).length ? Object.assign(Object.assign({}, current), patch) : undefined;
                }
                if (!next)
                    return;
                store.replace(id, next);
                store.adjust(store.deltaOf(current, store.get(id)), 1);
            });
        });
    }
    function localBulk(action, filter) {
        const f = Object.assign({ state: 'active' }, (filter || {}));
        const ids = store.all().filter((m) => (0, store_1.counted)(f, m) && (action !== 'archive_read' || m.read)).map((m) => m.id);
        return apply(BULK_ACTION[action], ids);
    }
    // The ids the API listed for a bulk archive that went through, by entry, until the call that asked reads them.
    const archived = new Map();
    function post(entry) {
        if ('ids' in entry)
            return deps.http.request({ method: 'POST', path: '/v1/inbox/messages/actions', body: { action: entry.action, ids: entry.ids } });
        const body = { action: entry.action };
        if (entry.filter && (entry.filter.category || entry.filter.severity))
            body.filter = entry.filter;
        if (entry.confirm)
            body.confirm = true;
        return deps.http.request({ method: 'POST', path: '/v1/inbox/messages/bulk', body });
    }
    function send(entry) {
        return __awaiter(this, void 0, void 0, function* () {
            const settle = ops.get(entry.id);
            try {
                const answer = yield post(entry);
                if (!('ids' in entry) && (entry.action === 'archive_all' || entry.action === 'archive_read')) {
                    const body = answer ? answer.body : undefined;
                    const listed = body && typeof body === 'object' ? body.ids : undefined;
                    if (Array.isArray(listed))
                        archived.set(entry.id, listed.filter((id) => typeof id === 'string').slice(0, MAX_LISTED));
                }
            }
            catch (e) {
                const err = (0, feeds_1.toInboxError)(e);
                // The network is down: the entry stays in the queue and the change stays on the screen; the call that asked is answered at once.
                if (err.status === 0) {
                    offline = true;
                    if (settle)
                        settle('queued');
                    throw err;
                }
                offline = false;
                ops.delete(entry.id);
                if (settle)
                    settle(err);
                if (deps.onSettled)
                    deps.onSettled(entry, err);
                throw new batch_queue_1.DropBatch();
            }
            offline = false;
            ops.delete(entry.id);
            if (settle)
                settle('ok');
            if (!('ids' in entry) && deps.reconcile)
                deps.reconcile();
            if (deps.onSettled)
                deps.onSettled(entry, 'ok');
        });
    }
    /** A message the API says is gone leaves the screen, and the numbers are asked again. */
    function gone(entry) {
        if ('ids' in entry)
            entry.ids.forEach((id) => store.replace(id, null));
        if (deps.reconcile)
            deps.reconcile();
    }
    function enqueue(entry) {
        if (deps.onEntry)
            deps.onEntry(entry);
        void deps.queue().add(entry).then(() => {
            if (offline && ops.has(entry.id))
                ops.get(entry.id)('queued');
        });
    }
    function track(entry, change, only) {
        return new Promise((resolve, reject) => {
            let done = false;
            ops.set(entry.id, (o) => {
                if (o instanceof types_1.InboxError) {
                    revert(change, only);
                    if (o.status === 404 && o.code === 'message_not_found')
                        gone(entry);
                }
                if (done)
                    return;
                done = true;
                if (o instanceof types_1.InboxError)
                    reject(o);
                else
                    resolve();
            });
            enqueue(entry);
        });
    }
    const unique = (ids) => Array.from(new Set(typeof ids === 'string' ? [ids] : ids));
    function chunks(ids) {
        const out = [];
        for (let i = 0; i < ids.length; i += exports.MAX_IDS)
            out.push(ids.slice(i, i + exports.MAX_IDS));
        return out;
    }
    function flushBuffer(action) {
        const buf = buffers[action];
        buffers[action] = null;
        if (!buf)
            return;
        ports.clearTimer(buf.timer);
        const parts = chunks(Array.from(buf.ids));
        buf.calls.forEach((call) => (call.left = parts.filter((part) => part.some((id) => call.ids.has(id))).length));
        parts.forEach((part) => {
            const entry = { id: ports.uuid(), action, ids: part };
            const set = new Set(part);
            let first = true;
            ops.set(entry.id, (o) => {
                const failed = o instanceof types_1.InboxError;
                if (failed) {
                    buf.calls.forEach((call) => revert(call.change, set));
                    if (o.status === 404 && o.code === 'message_not_found')
                        gone(entry);
                }
                // A chunk answers its calls once: 'queued' and then 'ok' must not count twice.
                if (!first)
                    return;
                first = false;
                buf.calls.forEach((call) => {
                    if (call.done || !part.some((id) => call.ids.has(id)))
                        return;
                    if (failed)
                        call.error = call.error || o;
                    call.left -= 1;
                    if (call.left <= 0) {
                        call.done = true;
                        if (call.error)
                            call.reject(call.error);
                        else
                            call.resolve();
                    }
                });
            });
            enqueue(entry);
        });
    }
    function coalesce(action, ids) {
        // What the screen already shows as done needs no request.
        const todo = ids.filter((id) => {
            const m = store.get(id);
            return !m || (action === 'seen' ? !m.seen : !m.read || !m.seen);
        });
        if (!todo.length)
            return Promise.resolve();
        const change = apply(action, todo);
        return new Promise((resolve, reject) => {
            const buf = buffers[action] || (buffers[action] = { calls: [], ids: new Set(), timer: ports.setTimer(() => flushBuffer(action), exports.COALESCE_MS) });
            buf.calls.push({ ids: new Set(todo), change, left: 0, error: null, done: false, resolve, reject });
            todo.forEach((id) => buf.ids.add(id));
            if (buf.ids.size >= exports.MAX_IDS)
                flushBuffer(action);
        });
    }
    return {
        ids(action, ids) {
            const list = unique(ids);
            if (!list.length)
                return Promise.resolve();
            if (action === 'seen' || action === 'read')
                return coalesce(action, list);
            const change = apply(action, list);
            const parts = chunks(list);
            if (parts.length === 1)
                return track({ id: ports.uuid(), action, ids: parts[0] }, change, new Set(parts[0])).then(() => undefined);
            // More than 100 ids: one request after the other, in order, and the first refusal stops the rest. What the refused request and the ones
            // after it would have changed goes back on the screen, and the error says how many ids were left.
            return (() => __awaiter(this, void 0, void 0, function* () {
                for (let i = 0; i < parts.length; i++) {
                    try {
                        yield track({ id: ports.uuid(), action, ids: parts[i] }, change, new Set(parts[i]));
                    }
                    catch (e) {
                        const rest = parts.slice(i + 1).flat();
                        if (rest.length)
                            revert(change, new Set(rest));
                        if (e instanceof types_1.InboxError)
                            e.remaining = parts.slice(i).flat().length;
                        throw e;
                    }
                }
            }))();
        },
        bulk(action, filter, confirm) {
            if (action === 'delete_all' && confirm !== true)
                return Promise.reject(new types_1.InboxError('confirmation_required', 0));
            const entry = { id: ports.uuid(), action, filter, confirm: confirm === true ? true : undefined };
            const change = localBulk(action, filter);
            return track(entry, change).then(() => {
                const listed = archived.get(entry.id);
                archived.delete(entry.id);
                if (action !== 'archive_all' && action !== 'archive_read')
                    return [];
                // Queued offline: the API has not answered, so the ids are the ones this screen archived.
                return listed || Array.from(change.before.keys());
            });
        },
        send,
        applyRemote(entry) {
            if ('ids' in entry)
                apply(entry.action, entry.ids);
            else
                localBulk(entry.action, entry.filter);
        },
        flush() {
            flushBuffer('seen');
            flushBuffer('read');
        },
        stop() {
            for (const action of ['seen', 'read']) {
                const buf = buffers[action];
                if (buf)
                    ports.clearTimer(buf.timer);
                buffers[action] = null;
            }
            ops.clear();
        },
    };
}
