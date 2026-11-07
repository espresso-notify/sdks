"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createEmitter = createEmitter;
function createEmitter(onListenerError) {
    const listeners = new Map();
    return {
        on(name, listener) {
            const list = listeners.get(name) || [];
            list.push(listener);
            listeners.set(name, list);
            return () => {
                const current = listeners.get(name) || [];
                const at = current.indexOf(listener);
                if (at >= 0)
                    current.splice(at, 1);
            };
        },
        emit(name, payload) {
            for (const listener of (listeners.get(name) || []).slice()) {
                try {
                    listener(payload);
                }
                catch (error) {
                    if (onListenerError) {
                        try {
                            onListenerError(name, error);
                        }
                        catch (_a) {
                            /* a reporter that throws is ignored too */
                        }
                    }
                }
            }
        },
    };
}
