"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createHostStore = createHostStore;
function createHostStore(now) {
    let current = null;
    let since = null;
    let mountedFlag = false;
    const listeners = new Set();
    return {
        get: () => current,
        set(request) {
            current = request;
            if (request && !mountedFlag && since === null)
                since = now();
            if (!request)
                since = null;
            for (const listener of Array.from(listeners))
                listener();
        },
        subscribe(listener) {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
        waitingSince: () => since,
        mounted() {
            mountedFlag = true;
            since = null;
        },
        unmounted() {
            mountedFlag = false;
        },
        isMounted: () => mountedFlag,
    };
}
