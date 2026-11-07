"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.InAppHost = InAppHost;
exports.useInApp = useInApp;
const React = __importStar(require("react"));
const Host_1 = require("./Host");
const registry_1 = require("./registry");
function useActiveRuntime() {
    const [runtime, setRuntime] = React.useState((0, registry_1.getActiveRuntime)());
    React.useEffect(() => {
        setRuntime((0, registry_1.getActiveRuntime)());
        return (0, registry_1.subscribeActiveRuntime)(() => setRuntime((0, registry_1.getActiveRuntime)()));
    }, []);
    return runtime;
}
function InAppHost(props) {
    const { native, loadWebView } = props || {};
    const runtime = useActiveRuntime();
    const [request, setRequest] = React.useState(runtime ? runtime.hostStore.get() : null);
    React.useEffect(() => {
        if (!runtime)
            return undefined;
        const store = runtime.hostStore;
        setRequest(store.get());
        const off = store.subscribe(() => setRequest(store.get()));
        store.mounted();
        // An app that left `autoStart` out gets its messages started by the host: it is the sign that the app draws them.
        if (runtime.hostStartsIt)
            void runtime.api.start().catch(() => undefined);
        return () => {
            off();
            store.unmounted();
        };
    }, [runtime]);
    if (!runtime)
        return null;
    return (React.createElement(Host_1.InAppNativeHost, { request: request, sink: runtime.api.control.sink, ports: runtime.ports, renderer: () => runtime.api.control.renderer(), loadWebView: loadWebView, native: native }));
}
function useInApp() {
    const runtime = useActiveRuntime();
    const [current, setCurrent] = React.useState(null);
    const [paused, setPaused] = React.useState(false);
    React.useEffect(() => {
        if (!runtime)
            return undefined;
        const api = runtime.api;
        const offs = [
            api.on('willDisplay', (ref) => setCurrent(ref)),
            api.on('didDismiss', () => setCurrent(null)),
            // A message that could not be drawn is gone, whatever the reason.
            api.on('error', (event) => setCurrent((now) => (now && event.campaignId === now.campaignId ? null : now))),
        ];
        // A message taken off the screen before it was drawn (dismissed, hidden, replaced by a render failure) has no didDismiss.
        offs.push(runtime.hostStore.subscribe(() => (runtime.hostStore.get() === null ? setCurrent(null) : undefined)));
        return () => {
            for (const off of offs)
                off();
        };
    }, [runtime]);
    const pause = React.useCallback(() => {
        if (!runtime)
            return;
        runtime.api.pause();
        setPaused(true);
    }, [runtime]);
    const resume = React.useCallback(() => {
        if (!runtime)
            return;
        runtime.api.resume();
        setPaused(false);
    }, [runtime]);
    return { current, paused, pause, resume };
}
