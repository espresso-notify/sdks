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
exports.compareVersions = compareVersions;
exports.localeMatches = localeMatches;
exports.createScheduler = createScheduler;
const constants_1 = require("./constants");
const triggers_1 = require("./triggers");
const usability_1 = require("./usability");
const RANK = { critical: 0, high: 1, normal: 2, low: 3 };
/** Compares two app versions of 1 to 3 numeric components by component (a missing one is 0). Mirror of CompareInAppVersions. */
function compareVersions(a, b) {
    const pa = a.split('.');
    const pb = b.split('.');
    for (let i = 0; i < 3; i++) {
        const x = parseInt(pa[i] || '0', 10) || 0;
        const y = parseInt(pb[i] || '0', 10) || 0;
        if (x !== y)
            return x < y ? -1 : 1;
    }
    return 0;
}
/** A campaign locale such as `pt` matches the device locale `pt`, `pt-BR` and `pt_BR`; `pt-BR` matches only `pt-BR`. */
function localeMatches(wanted, device) {
    if (wanted.length === 0)
        return true;
    if (!device)
        return false;
    const d = device.toLowerCase().replace(/_/g, '-');
    return wanted.some((w) => {
        const l = w.toLowerCase().replace(/_/g, '-');
        return d === l || d.startsWith(l + '-');
    });
}
const EMPTY_STATE = () => ({ shown: {}, grants: {}, lastDismissAt: 0, day: '', dayCount: 0 });
function createScheduler(deps) {
    const { ports } = deps;
    let local = EMPTY_STATE();
    let campaigns = [];
    let grants = [];
    let settings = { paused: false, min_interval_seconds: constants_1.INAPP_DEFAULT_MIN_INTERVAL_SECONDS, daily_cap: null };
    let ready = false;
    let held = [];
    let heldTimer = null;
    let queue = [];
    let current = null;
    const holds = new Set();
    const ctx = { platform: deps.facts().platform, screen: null, url: null };
    let wake = null;
    let pumping = false;
    let again = false;
    let deferred = new Set();
    let lockHeld = false;
    let destroyed = false;
    const runner = (0, triggers_1.createDelayRunner)({
        ports,
        foreground: deps.session ? deps.session.isForeground() : true,
        fire: (match) => enqueue(match),
    });
    if (deps.session) {
        deps.session.events.on('sessionEnd', () => runner.cancelAll());
        deps.session.events.on('background', () => runner.pause());
        deps.session.events.on('foreground', () => {
            runner.resume();
            void pump();
        });
        deps.session.events.on('sessionStart', () => scheduler.trigger({ type: 'session_start' }));
    }
    // ---- helpers ----
    const day = () => new Date(deps.serverNow()).toISOString().slice(0, 10);
    function persist() {
        return __awaiter(this, void 0, void 0, function* () {
            try {
                yield deps.state.set('local', JSON.stringify(local));
            }
            catch (_a) {
                /* the in-memory state keeps working */
            }
        });
    }
    function refOf(item, grantId, doc) {
        const ref = { campaignId: item.id, version: item.version, variant: item.variant, data: doc && doc.data ? doc.data : null };
        if (grantId)
            ref.grantId = grantId;
        return ref;
    }
    const keyOf = (item, grantId) => (grantId ? 'g:' + grantId : 'c:' + item.id);
    const minIntervalMs = () => Math.max(0, settings.min_interval_seconds) * 1000;
    const isCritical = (item) => item.priority === 'critical';
    function rankOf(e) {
        var _a;
        return [(_a = RANK[e.item.priority]) !== null && _a !== void 0 ? _a : 2, -e.item.version, e.triggeredAt];
    }
    function sorted() {
        return queue.slice().sort((a, b) => {
            const x = rankOf(a);
            const y = rankOf(b);
            return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
        });
    }
    function paused() {
        return settings.paused || holds.size > 0;
    }
    /** The static rules of this device: schedule (server clock), platform, version, locale. */
    function staticBlock(item) {
        const t = item.targeting || {};
        const now = deps.serverNow();
        if (t.starts_at && Date.parse(t.starts_at) > now)
            return 'not_started';
        if (t.ends_at && Date.parse(t.ends_at) <= now)
            return 'ended';
        return null;
    }
    function targetingBlock(item) {
        const t = item.targeting || {};
        const facts = deps.facts();
        if (t.platforms && t.platforms.length > 0 && !t.platforms.includes(facts.platform))
            return 'targeting_platform';
        const range = t.app_version;
        if (range && (range.min || range.max)) {
            if (!facts.appVersion)
                return 'targeting_version';
            if (range.min && compareVersions(facts.appVersion, range.min) < 0)
                return 'targeting_version';
            if (range.max && compareVersions(facts.appVersion, range.max) > 0)
                return 'targeting_version';
        }
        if (!localeMatches(t.locales || [], facts.locale))
            return 'targeting_locale';
        return null;
    }
    function shownInfo(item) {
        const server = item.state;
        const mine = local.shown[item.id];
        const count = Math.max(server ? server.shown_count : 0, mine ? mine.count : 0);
        let since = Number.POSITIVE_INFINITY;
        if (server && server.last_shown_at) {
            const at = Date.parse(server.last_shown_at);
            if (Number.isFinite(at))
                since = Math.min(since, deps.serverNow() - at);
        }
        if (mine && mine.lastAt > 0)
            since = Math.min(since, ports.now() - mine.lastAt);
        return { count, sinceLastMs: since };
    }
    function frequencyBlocks(item, grantId) {
        var _a, _b;
        if (grantId)
            return !!local.grants[grantId];
        const freq = item.controls.frequency || { mode: 'once' };
        const info = shownInfo(item);
        switch (freq.mode) {
            case 'every_trigger':
                return false;
            case 'limit': {
                if (isCritical(item))
                    return false; // a critical message ignores the limit mode (IAM-08.5)
                if (info.count >= ((_a = freq.max_count) !== null && _a !== void 0 ? _a : 0))
                    return true;
                return info.count > 0 && info.sinceLastMs < ((_b = freq.interval_seconds) !== null && _b !== void 0 ? _b : 0) * 1000;
            }
            default:
                return info.count > 0;
        }
    }
    function dailyCapBlocks(item) {
        if (isCritical(item) || settings.daily_cap === null)
            return false;
        return local.day === day() && local.dayCount >= settings.daily_cap;
    }
    function intervalWaitMs(item) {
        if (isCritical(item) || local.lastDismissAt <= 0)
            return 0;
        return Math.max(0, local.lastDismissAt + minIntervalMs() - ports.now());
    }
    function releaseLock() {
        if (lockHeld && deps.tabLock)
            deps.tabLock.release();
        lockHeld = false;
    }
    function suppressed(entry, reason) {
        deps.emit('suppressed', Object.assign(Object.assign({}, refOf(entry.item, entry.grantId)), { reason }));
    }
    // ---- queue ----
    function enqueue(match) {
        const item = match.item;
        const reason = staticBlock(item) || targetingBlock(item);
        if (reason) {
            deps.emit('suppressed', Object.assign(Object.assign({}, refOf(item)), { reason }));
            return;
        }
        add({ key: keyOf(item), item, match, triggeredAt: ports.now() });
    }
    function add(entry) {
        const existing = queue.findIndex((e) => e.key === entry.key);
        if (existing >= 0)
            queue.splice(existing, 1);
        if (queue.length >= constants_1.INAPP_QUEUE_MAX) {
            const worst = sorted()[queue.length - 1];
            const a = rankOf(entry);
            const b = rankOf(worst);
            const outranks = a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
            if (!outranks) {
                suppressed(entry, 'queue_full');
                return;
            }
            queue = queue.filter((e) => e !== worst);
            suppressed(worst, 'queue_full');
        }
        queue.push(entry);
        // Every match of one event joins the queue before the best one is picked (IAM-13.2).
        void Promise.resolve().then(pump);
    }
    function dropStale() {
        const now = ports.now();
        const keep = [];
        for (const entry of queue) {
            // A grant is not a trigger: it waits for its turn at the next sync, not for 120 seconds.
            if (!entry.grantId && now - entry.triggeredAt > constants_1.INAPP_STALE_TRIGGER_SECONDS * 1000)
                suppressed(entry, 'stale');
            else if (entry.match && !(0, triggers_1.conditionHolds)(entry.match.trigger, ctx))
                suppressed(entry, 'condition_lost');
            else
                keep.push(entry);
        }
        queue = keep;
    }
    function schedulePump(ms) {
        if (wake !== null)
            ports.clearTimer(wake);
        wake = ports.setTimer(() => {
            wake = null;
            void pump();
        }, Math.max(1, ms));
    }
    function pump() {
        return __awaiter(this, void 0, void 0, function* () {
            if (pumping) {
                again = true;
                return;
            }
            pumping = true;
            deferred = new Set();
            try {
                do {
                    again = false;
                    yield pumpOnce();
                } while (again && !destroyed);
            }
            finally {
                pumping = false;
            }
        });
    }
    function pumpOnce() {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            if (!ready || current || destroyed)
                return;
            for (;;) {
                dropStale();
                if (paused() || queue.length === 0)
                    return;
                const entry = sorted().find((e) => !deferred.has(e.key));
                if (!entry)
                    return;
                const item = entry.item;
                const wait = intervalWaitMs(item);
                if (wait > 0) {
                    // The next message waits for the interval; the 120 s rule may drop it first.
                    const stale = queue.filter((e) => !e.grantId).map((e) => e.triggeredAt + constants_1.INAPP_STALE_TRIGGER_SECONDS * 1000 - ports.now() + 1);
                    schedulePump(Math.min(wait, ...stale));
                    return;
                }
                if (dailyCapBlocks(item)) {
                    queue = queue.filter((e) => e !== entry);
                    suppressed(entry, 'daily_cap');
                    continue;
                }
                if (frequencyBlocks(item, entry.grantId)) {
                    queue = queue.filter((e) => e !== entry);
                    suppressed(entry, 'frequency');
                    continue;
                }
                if (!(yield deps.store.isReady(item))) {
                    queue = queue.filter((e) => e !== entry);
                    deps.emit('error', Object.assign(Object.assign({}, refOf(item, entry.grantId)), { code: 'content_unavailable' }));
                    continue;
                }
                const message = item.control ? null : yield deps.store.getDocument(item);
                if (!item.control && !message) {
                    queue = queue.filter((e) => e !== entry);
                    deps.emit('error', Object.assign(Object.assign({}, refOf(item, entry.grantId)), { code: 'content_unavailable' }));
                    continue;
                }
                const ref = refOf(item, entry.grantId, message);
                const autoSeconds = message ? ((_a = message.dismiss) === null || _a === void 0 ? void 0 : _a.auto_dismiss_seconds) || item.controls.auto_dismiss_seconds || 0 : 0;
                if (message && (0, usability_1.assessActions)(message, deps.facts(), item.kit, autoSeconds) === 'no_actions_left') {
                    queue = queue.filter((e) => e !== entry);
                    deps.emit('error', Object.assign(Object.assign({}, ref), { code: 'no_actions_left' }));
                    continue;
                }
                if (item.control) {
                    queue = queue.filter((e) => e !== entry);
                    deps.record({ type: 'control_eligible', campaignId: item.id, version: item.version, variant: item.variant || undefined, conversion: item.conversion });
                    count(item);
                    yield persist();
                    continue;
                }
                if (deps.tabLock && !lockHeld) {
                    if (!(yield deps.tabLock.acquire(constants_1.INAPP_TAB_LOCK_SECONDS * 1000))) {
                        schedulePump(1000);
                        return;
                    }
                    lockHeld = true;
                }
                const decision = deps.beforeDisplay ? yield deps.beforeDisplay(ref) : 'show';
                if (decision !== 'show') {
                    releaseLock();
                    if (decision === 'defer') {
                        deferred.add(entry.key);
                        continue;
                    }
                    queue = queue.filter((e) => e !== entry);
                    if (typeof decision === 'object' && decision.countAgainstFrequency) {
                        count(item, entry.grantId);
                        yield persist();
                    }
                    continue;
                }
                if (current || paused()) {
                    // A hold or a message appeared while the hook was thinking: the entry stays queued.
                    releaseLock();
                    return;
                }
                queue = queue.filter((e) => e !== entry);
                current = {
                    entry,
                    ref,
                    content: message,
                    displayed: false,
                    autoSeconds,
                    autoRemainingMs: autoSeconds * 1000,
                    autoStartedAt: null,
                    autoHandle: null,
                    interacting: false,
                    screenReader: false,
                };
                deps.emit('willDisplay', ref);
                deps.display({ ref, item, content: message, autoDismissSeconds: autoSeconds });
                return;
            }
        });
    }
    /** Counts an occasion (a display, a control occasion, a discard that counts) for the frequency rule. */
    function count(item, grantId) {
        const now = ports.now();
        if (grantId) {
            local.grants[grantId] = true;
            return;
        }
        const mine = local.shown[item.id] || { count: 0, lastAt: 0 };
        local.shown[item.id] = { count: mine.count + 1, lastAt: now };
    }
    // ---- automatic dismissal ----
    function syncAuto() {
        const c = current;
        if (!c || !c.displayed || c.autoSeconds <= 0)
            return;
        const shouldRun = !c.interacting && !c.screenReader;
        if (shouldRun && c.autoHandle === null) {
            c.autoStartedAt = ports.now();
            c.autoHandle = ports.setTimer(() => {
                c.autoHandle = null;
                c.autoStartedAt = null;
                if (current === c && !c.interacting && !c.screenReader)
                    scheduler.dismiss('timeout');
            }, Math.max(1, c.autoRemainingMs));
        }
        else if (!shouldRun && c.autoHandle !== null) {
            ports.clearTimer(c.autoHandle);
            c.autoHandle = null;
            if (c.autoStartedAt !== null)
                c.autoRemainingMs = Math.max(1, c.autoRemainingMs - (ports.now() - c.autoStartedAt));
            c.autoStartedAt = null;
        }
    }
    function endCurrent() {
        const c = current;
        if (!c)
            return;
        if (c.autoHandle !== null)
            ports.clearTimer(c.autoHandle);
        current = null;
        releaseLock();
    }
    // ---- triggers ----
    function eligible() {
        return campaigns;
    }
    function process(event) {
        for (const match of (0, triggers_1.evaluate)(event, eligible(), ctx))
            runner.schedule(match);
    }
    function flushHeld() {
        if (heldTimer !== null)
            ports.clearTimer(heldTimer);
        heldTimer = null;
        const cutoff = ports.now() - constants_1.INAPP_HOLD_BEFORE_SYNC_SECONDS * 1000;
        const events = held.filter((h) => h.at >= cutoff);
        held = [];
        for (const h of events)
            process(h.event);
    }
    function queueGrants() {
        const now = deps.serverNow();
        for (const grant of grants) {
            if (grant.expires_at && Date.parse(grant.expires_at) <= now)
                continue;
            const key = 'g:' + grant.grant_id;
            if (local.grants[grant.grant_id] || queue.some((e) => e.key === key) || (current && current.entry.key === key))
                continue;
            add({ key, item: grant, grantId: grant.grant_id, match: null, triggeredAt: ports.now() });
        }
    }
    const scheduler = {
        init() {
            return __awaiter(this, void 0, void 0, function* () {
                try {
                    const raw = yield deps.state.get('local');
                    if (raw) {
                        const parsed = JSON.parse(raw);
                        local = Object.assign(Object.assign({}, EMPTY_STATE()), parsed);
                    }
                }
                catch (_a) {
                    local = EMPTY_STATE();
                }
            });
        },
        setBundle(bundle) {
            return __awaiter(this, void 0, void 0, function* () {
                campaigns = bundle.campaigns;
                grants = bundle.grants;
                settings = bundle.settings;
                const listed = new Set(campaigns.map((c) => 'c:' + c.id));
                for (const g of grants)
                    listed.add('g:' + g.grant_id);
                queue = queue.filter((e) => listed.has(e.key));
                const first = !ready;
                ready = true;
                if (first)
                    flushHeld();
                queueGrants();
                yield pump();
            });
        },
        markReady() {
            ready = true;
            flushHeld();
            void pump();
        },
        trigger(event) {
            if (destroyed)
                return;
            if (event.type === 'screen_view') {
                if (ctx.screen !== event.screen)
                    runner.cancelScreenTriggers();
                ctx.screen = event.screen;
                if (deps.onScreenChange)
                    deps.onScreenChange(event.screen);
            }
            if (event.type === 'url_change')
                ctx.url = event.url;
            if (deps.session)
                deps.session.activity();
            if (!ready) {
                held.push({ event, at: ports.now() });
                if (heldTimer === null) {
                    heldTimer = ports.setTimer(() => {
                        heldTimer = null;
                        const events = held;
                        held = [];
                        for (const h of events)
                            process(h.event);
                    }, constants_1.INAPP_HOLD_BEFORE_SYNC_SECONDS * 1000);
                }
                return;
            }
            process(event);
            void pump();
        },
        setHold(reason, isHeld) {
            if (isHeld)
                holds.add(reason);
            else
                holds.delete(reason);
            if (!isHeld)
                void pump();
        },
        evaluateQueue() {
            return __awaiter(this, void 0, void 0, function* () {
                yield pump();
            });
        },
        reportDisplayed() {
            const c = current;
            if (!c || c.displayed)
                return;
            c.displayed = true;
            count(c.entry.item, c.entry.grantId);
            if (local.day !== day()) {
                local.day = day();
                local.dayCount = 0;
            }
            local.dayCount += 1;
            void persist();
            const item = c.entry.item;
            deps.record({ type: 'impression', campaignId: item.id, version: item.version, variant: item.variant || undefined, grantId: c.entry.grantId, conversion: item.conversion });
            deps.emit('didDisplay', Object.assign(Object.assign({}, c.ref), { timing_ms: Math.max(0, ports.now() - c.entry.triggeredAt) }));
            syncAuto();
        },
        reportRenderFailed(code) {
            const c = current;
            if (!c)
                return;
            deps.emit('error', Object.assign(Object.assign({}, c.ref), { code }));
            endCurrent();
            deps.hide();
            void pump();
        },
        reportClick(buttonId, action, extra) {
            const c = current;
            if (!c)
                return;
            const item = c.entry.item;
            deps.record({ type: 'click', campaignId: item.id, version: item.version, variant: item.variant || undefined, grantId: c.entry.grantId, buttonId });
            deps.emit('click', Object.assign(Object.assign(Object.assign({}, c.ref), { button_id: buttonId, action }), (extra || {})));
        },
        dismiss(reason) {
            const c = current;
            if (!c)
                return;
            const item = c.entry.item;
            const wasDisplayed = c.displayed;
            endCurrent();
            if (wasDisplayed) {
                deps.record({ type: 'dismiss', campaignId: item.id, version: item.version, variant: item.variant || undefined, grantId: c.entry.grantId, reason });
                local.lastDismissAt = ports.now();
                void persist();
            }
            deps.hide();
            if (wasDisplayed)
                deps.emit('didDismiss', Object.assign(Object.assign({}, c.ref), { reason }));
            void pump();
        },
        reportError(code) {
            if (current)
                deps.emit('error', Object.assign(Object.assign({}, current.ref), { code }));
        },
        setInteraction(active) {
            if (!current)
                return;
            current.interacting = active;
            syncAuto();
        },
        setScreenReader(on) {
            if (!current)
                return;
            current.screenReader = on;
            syncAuto();
        },
        explain(campaignId) {
            const item = campaigns.find((c) => c.id === campaignId) || grants.find((g) => g.id === campaignId);
            if (!item)
                return 'no_trigger_yet';
            if (current && current.entry.item.id === campaignId)
                return null;
            const early = staticBlock(item);
            if (early)
                return early;
            if (paused())
                return 'paused';
            const target = targetingBlock(item);
            if (target)
                return target;
            if (frequencyBlocks(item) || dailyCapBlocks(item))
                return 'frequency';
            const queued = queue.some((e) => e.item.id === campaignId);
            if (intervalWaitMs(item) > 0)
                return 'min_interval';
            if (queued || current)
                return 'queue_wait';
            return 'no_trigger_yet';
        },
        current: () => (current ? current.ref : null),
        queued: () => sorted().map((e) => e.item.id),
        destroy() {
            destroyed = true;
            runner.cancelAll();
            if (wake !== null)
                ports.clearTimer(wake);
            if (heldTimer !== null)
                ports.clearTimer(heldTimer);
            endCurrent();
            queue = [];
            held = [];
        },
    };
    return scheduler;
}
