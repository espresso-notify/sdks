"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createDeviceCredential = createDeviceCredential;
const sha256_1 = require("../core/sha256");
function newId(random) {
    const c = globalThis.crypto;
    if (c && typeof c.randomUUID === "function")
        return c.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
        const r = Math.floor(random() * 16);
        return (ch === "x" ? r : (r & 0x3) | 0x8).toString(16);
    });
}
function createDeviceCredential(options) {
    const key = `espresso-notify:inapp-device:${(0, sha256_1.sha256Hex)(options.projectKey).slice(0, 12)}`;
    const random = options.random || Math.random;
    let state = null;
    let rebound = false;
    function save(next) {
        var _a;
        state = next;
        try {
            (_a = options.storage) === null || _a === void 0 ? void 0 : _a.setItem(key, JSON.stringify(next));
        }
        catch (_b) {
            /* kept in memory for this page */
        }
    }
    function load() {
        var _a;
        if (state)
            return state;
        try {
            const raw = (_a = options.storage) === null || _a === void 0 ? void 0 : _a.getItem(key);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && typeof parsed.id === "string" && parsed.id) {
                    state = { id: parsed.id, secret: typeof parsed.secret === "string" && parsed.secret ? parsed.secret : undefined };
                    return state;
                }
            }
        }
        catch (_b) {
            /* damaged or unreadable: a new identity */
        }
        save({ id: newId(random) });
        return state;
    }
    return {
        id: () => load().id,
        secret: () => load().secret,
        needsSecret: () => !load().secret,
        adopt(answer) {
            if (!answer || typeof answer !== "object")
                return false;
            const current = load();
            const secret = answer.in_app_device_secret;
            if (typeof secret === "string" && secret) {
                save({ id: current.id, secret });
                return false;
            }
            // The API knows this id and issued its secret before, but this browser has none: it can never prove it is that device.
            if (typeof answer.in_app_device_id === "string" && answer.in_app_device_id && !current.secret && !rebound) {
                rebound = true;
                save({ id: newId(random) });
                return true;
            }
            return false;
        },
        reset() {
            var _a;
            state = null;
            rebound = false;
            try {
                (_a = options.storage) === null || _a === void 0 ? void 0 : _a.removeItem(key);
            }
            catch (_b) {
                /* nothing to remove */
            }
        },
    };
}
