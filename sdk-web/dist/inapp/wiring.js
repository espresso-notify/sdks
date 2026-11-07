"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.attachWebWiring = attachWebWiring;
function attachWebWiring(options) {
    const { win, control } = options;
    let active = true;
    let lastUrl;
    const undo = [];
    const report = () => {
        if (!active)
            return;
        let url;
        try {
            url = win.location.href;
        }
        catch (_a) {
            return;
        }
        // A router often calls replaceState with the address the page already has: the triggers do not fire again for it.
        if (url === lastUrl)
            return;
        lastUrl = url;
        control.urlChanged(url);
    };
    try {
        lastUrl = win.location.href;
    }
    catch (_a) {
        lastUrl = undefined;
    }
    const history = win.history;
    if (history) {
        for (const name of ["pushState", "replaceState"]) {
            const original = history[name];
            if (typeof original !== "function")
                continue;
            const wrapped = function (...args) {
                const result = original.apply(this, args);
                report();
                return result;
            };
            history[name] = wrapped;
            undo.push(() => {
                if (history[name] === wrapped)
                    history[name] = original;
            });
        }
    }
    const onPop = () => report();
    win.addEventListener("popstate", onPop);
    undo.push(() => win.removeEventListener("popstate", onPop));
    const worker = win.navigator && win.navigator.serviceWorker;
    if (worker && typeof worker.addEventListener === "function") {
        const onMessage = (event) => {
            if (!active)
                return;
            const data = event.data;
            if (!data || typeof data !== "object")
                return;
            if (data.type === "espresso:push")
                control.pushReceived();
            else if (data.type === "espresso:open")
                control.pushOpened(typeof data.category === "string" && data.category ? data.category : undefined);
        };
        worker.addEventListener("message", onMessage);
        undo.push(() => worker.removeEventListener("message", onMessage));
    }
    return () => {
        active = false;
        for (const fn of undo.splice(0))
            fn();
    };
}
