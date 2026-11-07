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
exports.EVENTS_PATH = void 0;
exports.toWire = toWire;
exports.createInAppEventQueue = createInAppEventQueue;
const batch_queue_1 = require("../batch-queue");
const http_1 = require("../http");
const constants_1 = require("./constants");
exports.EVENTS_PATH = '/v1/in-app/events';
const EVENTS_KEY = 'events';
const EXPOSURES_KEY = 'exposures';
/** The only fields an event may carry on the wire. Text, variable values and any other field are dropped (IAM-23.4). */
const WIRE_FIELDS = ['id', 'type', 'campaign_id', 'version', 'at', 'variant', 'grant_id', 'button_id', 'reason'];
function toWire(event) {
    const wire = {};
    for (const key of WIRE_FIELDS)
        if (event[key] !== undefined)
            wire[key] = event[key];
    return wire;
}
function createInAppEventQueue(opts) {
    const { ports } = opts;
    let enabled = opts.enabled !== false;
    let exposures = {};
    function saveExposures() {
        return __awaiter(this, void 0, void 0, function* () {
            try {
                yield opts.storage.set(EXPOSURES_KEY, JSON.stringify(exposures));
            }
            catch (_a) {
                /* in memory only */
            }
        });
    }
    const queue = (0, batch_queue_1.createBatchQueue)({
        ports,
        storage: opts.storage,
        storageKey: EVENTS_KEY,
        maxBatch: constants_1.INAPP_EVENT_BATCH_MAX,
        flushSize: constants_1.INAPP_EVENT_FLUSH_SIZE,
        flushMs: constants_1.INAPP_EVENT_FLUSH_SECONDS * 1000,
        maxQueue: constants_1.INAPP_EVENT_QUEUE_MAX,
        send(items) {
            return __awaiter(this, void 0, void 0, function* () {
                if (!enabled)
                    throw new Error('disabled');
                const headers = { 'X-Device-Id': opts.deviceId() };
                const secret = opts.deviceSecret ? opts.deviceSecret() : undefined;
                if (secret)
                    headers['X-In-App-Device-Secret'] = secret;
                try {
                    const res = yield opts.http.request({ method: 'POST', path: exports.EVENTS_PATH, headers, body: { events: items.map(toWire) } });
                    const rejected = res.body && Array.isArray(res.body.rejected) ? res.body.rejected : [];
                    if (rejected.length && opts.onRejected)
                        opts.onRejected(rejected);
                }
                catch (err) {
                    const error = err instanceof http_1.CoreError ? err : new http_1.CoreError('network_error', 0);
                    if (opts.onError)
                        opts.onError(error.code);
                    // The server will not take this batch however often it is sent: drop it and go on.
                    if (error.status === 400 || error.status === 413)
                        throw new batch_queue_1.DropBatch();
                    throw error;
                }
            });
        },
    });
    function enqueue(event) {
        return __awaiter(this, void 0, void 0, function* () {
            yield queue.add(event);
        });
    }
    return {
        load() {
            return __awaiter(this, void 0, void 0, function* () {
                yield queue.load();
                try {
                    const raw = yield opts.storage.get(EXPOSURES_KEY);
                    if (raw)
                        exposures = JSON.parse(raw);
                }
                catch (_a) {
                    exposures = {};
                }
                if (!enabled)
                    queue.stop();
            });
        },
        record(input) {
            return __awaiter(this, void 0, void 0, function* () {
                if (!enabled)
                    return;
                const event = {
                    id: ports.uuid(),
                    type: input.type,
                    campaign_id: input.campaignId,
                    version: input.version,
                    at: new Date(ports.now()).toISOString(),
                };
                if (input.variant)
                    event.variant = input.variant;
                if (input.grantId)
                    event.grant_id = input.grantId;
                if (input.buttonId)
                    event.button_id = input.buttonId;
                if (input.reason)
                    event.reason = input.reason;
                yield enqueue(event);
                if ((input.type === 'impression' || input.type === 'control_eligible') && input.conversion && input.conversion.event) {
                    exposures[input.campaignId] = {
                        at: ports.now(),
                        version: input.version,
                        variant: input.variant || undefined,
                        grantId: input.grantId,
                        event: input.conversion.event,
                        windowMs: Math.max(1, input.conversion.window_hours) * 3600000,
                        converted: false,
                    };
                    yield saveExposures();
                }
            });
        },
        trackBusinessEvent(name) {
            return __awaiter(this, void 0, void 0, function* () {
                if (!enabled)
                    return;
                let changed = false;
                for (const campaignId of Object.keys(exposures)) {
                    const exposure = exposures[campaignId];
                    if (exposure.event !== name || exposure.converted || ports.now() - exposure.at > exposure.windowMs)
                        continue;
                    exposure.converted = true;
                    changed = true;
                    const event = { id: ports.uuid(), type: 'conversion', campaign_id: campaignId, version: exposure.version, at: new Date(ports.now()).toISOString() };
                    if (exposure.variant)
                        event.variant = exposure.variant;
                    if (exposure.grantId)
                        event.grant_id = exposure.grantId;
                    yield enqueue(event);
                }
                if (changed)
                    yield saveExposures();
            });
        },
        setEnabled(value) {
            enabled = value;
            if (!value)
                queue.stop();
            else
                void queue.flush();
        },
        flush() {
            return __awaiter(this, void 0, void 0, function* () {
                if (enabled)
                    yield queue.flush();
            });
        },
        nudge() {
            return __awaiter(this, void 0, void 0, function* () {
                if (enabled)
                    yield queue.nudge();
            });
        },
        pending: () => queue.pending(),
        size: () => queue.size(),
        clear() {
            return __awaiter(this, void 0, void 0, function* () {
                exposures = {};
                yield queue.clear();
                try {
                    yield opts.storage.remove(EXPOSURES_KEY);
                }
                catch (_a) {
                    /* nothing to clear */
                }
            });
        },
        stop: () => queue.stop(),
    };
}
