"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.defaultPorts = defaultPorts;
/** The ports built from the globals of the running environment. Only the SDK entry points call this. */
function defaultPorts() {
    const g = globalThis;
    const random = () => Math.random();
    return {
        now: () => Date.now(),
        setTimer: (fn, ms) => g.setTimeout(fn, ms),
        clearTimer: (handle) => g.clearTimeout(handle),
        random,
        uuid: () => {
            if (g.crypto && typeof g.crypto.randomUUID === 'function')
                return g.crypto.randomUUID();
            return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
                const r = Math.floor(random() * 16);
                return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
            });
        },
        fetch: (url, init) => g.fetch(url, init),
    };
}
