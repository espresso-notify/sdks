"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createTabLock = createTabLock;
function createTabLock(options) {
    const { ports, storage } = options;
    const owner = ports.uuid();
    let renewal = null;
    let held = false;
    function read() {
        try {
            const raw = storage === null || storage === void 0 ? void 0 : storage.getItem(options.key);
            if (!raw)
                return null;
            const parsed = JSON.parse(raw);
            return parsed && typeof parsed.owner === "string" && typeof parsed.until === "number" ? parsed : null;
        }
        catch (_a) {
            return null;
        }
    }
    function write(ttlMs) {
        var _a;
        if (!storage)
            return true;
        try {
            storage.setItem(options.key, JSON.stringify({ owner, until: ports.now() + ttlMs }));
            // Two tabs may write at the same moment: the one whose record is still there after the write holds the lock.
            return ((_a = read()) === null || _a === void 0 ? void 0 : _a.owner) === owner;
        }
        catch (_b) {
            return true;
        }
    }
    function stopRenewal() {
        if (renewal !== null)
            ports.clearTimer(renewal);
        renewal = null;
    }
    return {
        acquire(ttlMs) {
            const current = read();
            if (current && current.owner !== owner && current.until > ports.now())
                return false;
            if (!write(ttlMs))
                return false;
            held = true;
            stopRenewal();
            const again = () => {
                if (!held)
                    return;
                write(ttlMs);
                renewal = ports.setTimer(again, Math.max(1000, Math.floor(ttlMs / 2)));
            };
            renewal = ports.setTimer(again, Math.max(1000, Math.floor(ttlMs / 2)));
            return true;
        },
        release() {
            var _a;
            held = false;
            stopRenewal();
            try {
                if (((_a = read()) === null || _a === void 0 ? void 0 : _a.owner) === owner)
                    storage === null || storage === void 0 ? void 0 : storage.removeItem(options.key);
            }
            catch (_b) {
                /* the record expires by itself */
            }
        },
    };
}
