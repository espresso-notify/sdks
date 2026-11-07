"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.setActiveRuntime = setActiveRuntime;
exports.getActiveRuntime = getActiveRuntime;
exports.subscribeActiveRuntime = subscribeActiveRuntime;
/**
 * The in-app engine the host component and `useInApp()` talk to. A client sets itself here when it is made (the last client made wins), so the component
 * needs no prop and no provider: the app mounts `InAppHost` once and the messages of its client appear.
 * @internal
 */
let active = null;
const listeners = new Set();
function setActiveRuntime(runtime) {
    active = runtime;
    for (const listener of Array.from(listeners))
        listener();
}
function getActiveRuntime() {
    return active;
}
function subscribeActiveRuntime(listener) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}
