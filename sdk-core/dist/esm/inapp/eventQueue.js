import { DropBatch, createBatchQueue } from '../batch-queue';
import { CoreError } from '../http';
import { INAPP_EVENT_BATCH_MAX, INAPP_EVENT_FLUSH_SECONDS, INAPP_EVENT_FLUSH_SIZE, INAPP_EVENT_QUEUE_MAX } from './constants';
export const EVENTS_PATH = '/v1/in-app/events';
const EVENTS_KEY = 'events';
const EXPOSURES_KEY = 'exposures';
/** The only fields an event may carry on the wire. Text, variable values and any other field are dropped (IAM-23.4). */
const WIRE_FIELDS = ['id', 'type', 'campaign_id', 'version', 'at', 'variant', 'grant_id', 'button_id', 'reason'];
export function toWire(event) {
    const wire = {};
    for (const key of WIRE_FIELDS)
        if (event[key] !== undefined)
            wire[key] = event[key];
    return wire;
}
export function createInAppEventQueue(opts) {
    const { ports } = opts;
    let enabled = opts.enabled !== false;
    let exposures = {};
    async function saveExposures() {
        try {
            await opts.storage.set(EXPOSURES_KEY, JSON.stringify(exposures));
        }
        catch {
            /* in memory only */
        }
    }
    const queue = createBatchQueue({
        ports,
        storage: opts.storage,
        storageKey: EVENTS_KEY,
        maxBatch: INAPP_EVENT_BATCH_MAX,
        flushSize: INAPP_EVENT_FLUSH_SIZE,
        flushMs: INAPP_EVENT_FLUSH_SECONDS * 1000,
        maxQueue: INAPP_EVENT_QUEUE_MAX,
        async send(items) {
            if (!enabled)
                throw new Error('disabled');
            const headers = { 'X-Device-Id': opts.deviceId() };
            const secret = opts.deviceSecret ? opts.deviceSecret() : undefined;
            if (secret)
                headers['X-In-App-Device-Secret'] = secret;
            try {
                const res = await opts.http.request({ method: 'POST', path: EVENTS_PATH, headers, body: { events: items.map(toWire) } });
                const rejected = res.body && Array.isArray(res.body.rejected) ? res.body.rejected : [];
                if (rejected.length && opts.onRejected)
                    opts.onRejected(rejected);
            }
            catch (err) {
                const error = err instanceof CoreError ? err : new CoreError('network_error', 0);
                if (opts.onError)
                    opts.onError(error.code);
                // The server will not take this batch however often it is sent: drop it and go on.
                if (error.status === 400 || error.status === 413)
                    throw new DropBatch();
                throw error;
            }
        },
    });
    async function enqueue(event) {
        await queue.add(event);
    }
    return {
        async load() {
            await queue.load();
            try {
                const raw = await opts.storage.get(EXPOSURES_KEY);
                if (raw)
                    exposures = JSON.parse(raw);
            }
            catch {
                exposures = {};
            }
            if (!enabled)
                queue.stop();
        },
        async record(input) {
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
            await enqueue(event);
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
                await saveExposures();
            }
        },
        async trackBusinessEvent(name) {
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
                await enqueue(event);
            }
            if (changed)
                await saveExposures();
        },
        setEnabled(value) {
            enabled = value;
            if (!value)
                queue.stop();
            else
                void queue.flush();
        },
        async flush() {
            if (enabled)
                await queue.flush();
        },
        async nudge() {
            if (enabled)
                await queue.nudge();
        },
        pending: () => queue.pending(),
        size: () => queue.size(),
        async clear() {
            exposures = {};
            await queue.clear();
            try {
                await opts.storage.remove(EXPOSURES_KEY);
            }
            catch {
                /* nothing to clear */
            }
        },
        stop: () => queue.stop(),
    };
}
