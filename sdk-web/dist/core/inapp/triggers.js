"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseUrl = exports.matchPathPattern = exports.matchSingleRule = exports.matchUrlRule = void 0;
exports.matchFilter = matchFilter;
exports.evaluate = evaluate;
exports.conditionHolds = conditionHolds;
exports.createDelayRunner = createDelayRunner;
const urlRules_1 = require("./urlRules");
var urlRules_2 = require("./urlRules");
Object.defineProperty(exports, "matchUrlRule", { enumerable: true, get: function () { return urlRules_2.matchUrlRule; } });
Object.defineProperty(exports, "matchSingleRule", { enumerable: true, get: function () { return urlRules_2.matchSingleRule; } });
Object.defineProperty(exports, "matchPathPattern", { enumerable: true, get: function () { return urlRules_2.matchPathPattern; } });
Object.defineProperty(exports, "parseUrl", { enumerable: true, get: function () { return urlRules_2.parseUrl; } });
// ---- Filters of a custom event (IAM-06.2, IAM-13.1): evaluated over the properties of that call only ----
function asNumber(v) {
    if (typeof v === 'number')
        return Number.isFinite(v) ? v : null;
    if (typeof v === 'string' && v.trim() !== '') {
        const n = Number(v);
        return Number.isFinite(n) ? n : null;
    }
    return null;
}
/** Same type compares strictly; a number and a numeric string compare as numbers; a boolean and "true"/"false" compare as booleans. */
function looseEquals(a, b) {
    if (typeof a === typeof b)
        return a === b;
    const na = asNumber(a);
    const nb = asNumber(b);
    if (na !== null && nb !== null && (typeof a === 'number' || typeof b === 'number'))
        return na === nb;
    if (typeof a === 'boolean' && typeof b === 'string')
        return String(a) === b;
    if (typeof b === 'boolean' && typeof a === 'string')
        return String(b) === a;
    return false;
}
function matchFilter(filter, properties) {
    const has = !!properties && Object.prototype.hasOwnProperty.call(properties, filter.property) && properties[filter.property] !== undefined && properties[filter.property] !== null;
    const actual = has ? properties[filter.property] : undefined;
    switch (filter.op) {
        case 'exists':
            return has;
        case 'eq':
            return has && looseEquals(actual, filter.value);
        case 'neq':
            return !has || !looseEquals(actual, filter.value);
        case 'gt':
        case 'gte':
        case 'lt':
        case 'lte': {
            const a = asNumber(actual);
            const b = asNumber(filter.value);
            if (!has || a === null || b === null)
                return false;
            if (filter.op === 'gt')
                return a > b;
            if (filter.op === 'gte')
                return a >= b;
            if (filter.op === 'lt')
                return a < b;
            return a <= b;
        }
        case 'contains':
            if (!has)
                return false;
            if (Array.isArray(actual))
                return actual.some((x) => looseEquals(x, filter.value));
            return typeof actual === 'string' && typeof filter.value !== 'undefined' && actual.includes(String(filter.value));
        default:
            return false;
    }
}
function triggerMatches(trigger, event, ctx) {
    switch (trigger.type) {
        case 'session_start':
            return event.type === 'session_start';
        case 'push_open':
            return event.type === 'push_open' && (!trigger.category || trigger.category === event.category);
        case 'screen_view':
            return event.type === 'screen_view' && event.screen === trigger.screen;
        case 'custom_event':
            return event.type === 'custom_event' && event.name === trigger.name && (trigger.filters || []).every((f) => matchFilter(f, event.properties));
        case 'url_rule':
            return event.type === 'url_change' && ctx.platform === 'web' && (0, urlRules_1.matchUrlRule)(trigger, event.url);
        default:
            return false;
    }
}
/**
 * Every campaign with a trigger that the event fires (IAM-13.1). Triggers combine by OR: a campaign matches once, by its first matching trigger.
 * The caller has already kept only the eligible campaigns.
 */
function evaluate(event, campaigns, ctx) {
    const out = [];
    for (const item of campaigns) {
        const triggers = item.triggers || [];
        for (let i = 0; i < triggers.length; i++) {
            if (triggerMatches(triggers[i], event, ctx)) {
                out.push({ item, triggerIndex: i, trigger: triggers[i], delaySeconds: Math.max(0, triggers[i].delay_seconds || 0) });
                break;
            }
        }
    }
    return out;
}
/** Whether the screen or URL condition of a trigger still holds (IAM-08.1): the queue drops what no longer holds. */
function conditionHolds(trigger, ctx) {
    if (trigger.type === 'screen_view')
        return ctx.screen === trigger.screen;
    if (trigger.type === 'url_rule')
        return ctx.platform === 'web' && !!ctx.url && (0, urlRules_1.matchUrlRule)(trigger, ctx.url);
    return true;
}
function createDelayRunner(opts) {
    let entries = [];
    let foreground = opts.foreground;
    function start(entry) {
        entry.startedAt = opts.ports.now();
        entry.handle = opts.ports.setTimer(() => {
            entries = entries.filter((e) => e !== entry);
            opts.fire(entry.match);
        }, entry.remainingMs);
    }
    function stop(entry) {
        if (entry.handle !== null)
            opts.ports.clearTimer(entry.handle);
        if (entry.startedAt !== null)
            entry.remainingMs = Math.max(0, entry.remainingMs - (opts.ports.now() - entry.startedAt));
        entry.handle = null;
        entry.startedAt = null;
    }
    return {
        schedule(match) {
            if (match.delaySeconds <= 0) {
                opts.fire(match);
                return;
            }
            const entry = { match, remainingMs: match.delaySeconds * 1000, startedAt: null, handle: null };
            entries.push(entry);
            if (foreground)
                start(entry);
        },
        pause() {
            foreground = false;
            for (const entry of entries)
                stop(entry);
        },
        resume() {
            foreground = true;
            for (const entry of entries)
                if (entry.handle === null)
                    start(entry);
        },
        cancelAll() {
            for (const entry of entries)
                stop(entry);
            entries = [];
        },
        cancelScreenTriggers() {
            for (const entry of entries.filter((e) => e.match.trigger.type === 'screen_view'))
                stop(entry);
            entries = entries.filter((e) => e.match.trigger.type !== 'screen_view');
        },
        pending: () => entries.length,
    };
}
