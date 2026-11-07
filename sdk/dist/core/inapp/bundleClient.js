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
exports.DEFAULT_RATE_LIMIT_WAIT_SECONDS = exports.BUNDLE_PATH = void 0;
exports.parseBundle = parseBundle;
exports.createBundleClient = createBundleClient;
const backoff_1 = require("../backoff");
const http_1 = require("../http");
const constants_1 = require("./constants");
exports.BUNDLE_PATH = '/v1/in-app/bundle';
exports.DEFAULT_RATE_LIMIT_WAIT_SECONDS = 60;
const PRIORITIES = ['critical', 'high', 'normal', 'low'];
function asArray(v) {
    return Array.isArray(v) ? v : [];
}
function normalizeItem(raw) {
    var _a, _b, _c, _d, _e;
    const priority = PRIORITIES.includes(raw === null || raw === void 0 ? void 0 : raw.priority) ? raw.priority : ((_a = raw === null || raw === void 0 ? void 0 : raw.controls) === null || _a === void 0 ? void 0 : _a.priority) && PRIORITIES.includes(raw.controls.priority) ? raw.controls.priority : 'normal';
    return {
        id: String((_b = raw === null || raw === void 0 ? void 0 : raw.id) !== null && _b !== void 0 ? _b : ''),
        version: Number((_c = raw === null || raw === void 0 ? void 0 : raw.version) !== null && _c !== void 0 ? _c : 0),
        content_hash: String((_d = raw === null || raw === void 0 ? void 0 : raw.content_hash) !== null && _d !== void 0 ? _d : ''),
        content_url: String((_e = raw === null || raw === void 0 ? void 0 : raw.content_url) !== null && _e !== void 0 ? _e : ''),
        asset_urls: asArray(raw === null || raw === void 0 ? void 0 : raw.asset_urls),
        assets: (raw === null || raw === void 0 ? void 0 : raw.assets) && typeof raw.assets === 'object' ? raw.assets : {},
        kit: (raw === null || raw === void 0 ? void 0 : raw.kit) && typeof raw.kit === 'object' ? raw.kit : {},
        triggers: asArray(raw === null || raw === void 0 ? void 0 : raw.triggers),
        targeting: (raw === null || raw === void 0 ? void 0 : raw.targeting) && typeof raw.targeting === 'object' ? raw.targeting : {},
        controls: (raw === null || raw === void 0 ? void 0 : raw.controls) && typeof raw.controls === 'object' ? raw.controls : {},
        priority,
        variant: typeof (raw === null || raw === void 0 ? void 0 : raw.variant) === 'string' ? raw.variant : '',
        control: (raw === null || raw === void 0 ? void 0 : raw.control) === true,
        state: (raw === null || raw === void 0 ? void 0 : raw.state) && typeof raw.state === 'object' ? raw.state : null,
        conversion: (raw === null || raw === void 0 ? void 0 : raw.conversion) && typeof raw.conversion === 'object' ? raw.conversion : null,
    };
}
/** Reads the body of a 200 and gives every field a safe default. A body that is not a bundle throws `invalid_bundle`. */
function parseBundle(raw) {
    var _a, _b;
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.campaigns))
        throw new http_1.CoreError('invalid_bundle', 200);
    const settings = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
    return {
        version: String((_a = raw.version) !== null && _a !== void 0 ? _a : ''),
        server_time: String((_b = raw.server_time) !== null && _b !== void 0 ? _b : ''),
        settings: {
            paused: settings.paused === true,
            min_interval_seconds: Number.isFinite(settings.min_interval_seconds) ? settings.min_interval_seconds : constants_1.INAPP_DEFAULT_MIN_INTERVAL_SECONDS,
            daily_cap: Number.isFinite(settings.daily_cap) ? settings.daily_cap : null,
        },
        campaigns: asArray(raw.campaigns).map(normalizeItem),
        grants: asArray(raw.grants).map((g) => { var _a; return (Object.assign(Object.assign({}, normalizeItem(g)), { grant_id: String((_a = g === null || g === void 0 ? void 0 : g.grant_id) !== null && _a !== void 0 ? _a : ''), expires_at: typeof (g === null || g === void 0 ? void 0 : g.expires_at) === 'string' ? g.expires_at : null })); }),
    };
}
function createBundleClient(opts) {
    const { ports } = opts;
    let etag = null;
    let offset = 0;
    let lastCallAt = 0;
    let lastGoodAt = 0;
    let blocked = 0;
    let failures = 0;
    function sync(syncOpts) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            const now = ports.now();
            if (blocked > now)
                return { kind: 'skipped', until: blocked };
            const spaced = lastCallAt + constants_1.INAPP_SYNC_MIN_SECONDS * 1000;
            if (!(syncOpts === null || syncOpts === void 0 ? void 0 : syncOpts.force) && lastCallAt > 0 && spaced > now)
                return { kind: 'skipped', until: spaced };
            lastCallAt = now;
            const facts = opts.facts();
            const query = { platform: facts.platform };
            if (facts.appVersion)
                query.app_version = facts.appVersion;
            if (facts.locale)
                query.locale = facts.locale;
            const headers = { 'X-Device-Id': opts.deviceId() };
            const secret = opts.deviceSecret ? opts.deviceSecret() : undefined;
            if (secret)
                headers['X-In-App-Device-Secret'] = secret;
            if (etag)
                headers['If-None-Match'] = etag;
            try {
                const res = yield opts.http.request({ method: 'GET', path: exports.BUNDLE_PATH, query, headers });
                failures = 0;
                blocked = 0;
                lastGoodAt = ports.now();
                if (res.status === 304)
                    return { kind: 'not_modified' };
                const bundle = parseBundle(res.body);
                const serverTime = Date.parse(bundle.server_time);
                if (Number.isFinite(serverTime))
                    offset = serverTime - ports.now();
                etag = res.headers.get('ETag');
                return { kind: 'updated', bundle, etag };
            }
            catch (err) {
                const error = err instanceof http_1.CoreError ? err : new http_1.CoreError('network_error', 0);
                let wait;
                if (error.status === 429) {
                    wait = ((_a = error.retryAfterSeconds) !== null && _a !== void 0 ? _a : exports.DEFAULT_RATE_LIMIT_WAIT_SECONDS) * 1000;
                }
                else if (error.status === 0 || error.status >= 500) {
                    failures += 1;
                    wait = (0, backoff_1.backoffDelayMs)(failures, ports);
                }
                else {
                    wait = constants_1.INAPP_SYNC_MIN_SECONDS * 1000;
                }
                blocked = ports.now() + wait;
                if (opts.onError)
                    opts.onError(error.code);
                return { kind: 'failed', code: error.code, status: error.status, until: blocked };
            }
        });
    }
    return {
        sync,
        syncOnForeground() {
            return __awaiter(this, void 0, void 0, function* () {
                const now = ports.now();
                if (lastGoodAt > 0 && now - lastGoodAt < constants_1.INAPP_FOREGROUND_RESYNC_MINUTES * 60000)
                    return { kind: 'skipped', until: lastGoodAt + constants_1.INAPP_FOREGROUND_RESYNC_MINUTES * 60000 };
                return sync();
            });
        },
        etag: () => etag,
        restore(value) {
            etag = value;
        },
        serverOffsetMs: () => offset,
        serverNow: () => ports.now() + offset,
        blockedUntil: () => blocked,
        reset() {
            etag = null;
            offset = 0;
            lastCallAt = 0;
            lastGoodAt = 0;
            blocked = 0;
            failures = 0;
        },
    };
}
