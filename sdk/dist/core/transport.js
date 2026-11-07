"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.REOPEN_STALE_MS = exports.PUSH_DELAY_MAX_MS = exports.THROTTLE_MS = void 0;
exports.createDefaultTransport = createDefaultTransport;
exports.THROTTLE_MS = 5000;
exports.PUSH_DELAY_MAX_MS = 3000;
exports.REOPEN_STALE_MS = 60000;
function createDefaultTransport(ports) {
    let handlers = null;
    let lastRun = -Infinity;
    let trailing = null;
    const delayed = [];
    function run() {
        lastRun = ports.now();
        return handlers ? handlers.refresh().catch(() => undefined) : Promise.resolve();
    }
    // At most one refresh in 5 seconds. A hint that changes the content (a push, the server) inside the window earns one more at its end;
    // the others (foreground, reopen, manual) would find the same data and are dropped.
    function count(hint) {
        if (!handlers)
            return Promise.resolve();
        if (!handlers.isVisible())
            return Promise.resolve();
        if (hint === 'reopen' && handlers.lastRefreshAt() > 0 && ports.now() - handlers.lastRefreshAt() <= exports.REOPEN_STALE_MS)
            return Promise.resolve();
        const wait = lastRun + exports.THROTTLE_MS - ports.now();
        if (wait <= 0)
            return run();
        if (hint !== 'push_received' && hint !== 'server_event')
            return Promise.resolve();
        if (trailing)
            return new Promise((resolve) => trailing.waiters.push(resolve));
        return new Promise((resolve) => {
            const pending = { timer: ports.setTimer(() => {
                    trailing = null;
                    void run().then(() => pending.waiters.forEach((w) => w()));
                }, wait), waiters: [resolve] };
            trailing = pending;
        });
    }
    return {
        start(next) {
            handlers = next;
        },
        stop() {
            handlers = null;
            if (trailing) {
                ports.clearTimer(trailing.timer);
                trailing.waiters.forEach((w) => w());
                trailing = null;
            }
            delayed.splice(0).forEach((d) => {
                ports.clearTimer(d.timer);
                d.done();
            });
        },
        hint(hint) {
            if (hint !== 'push_received')
                return count(hint);
            // The push is told by many devices at once: a random wait of 0 to 3 seconds spreads the requests.
            return new Promise((resolve) => {
                const entry = {
                    timer: ports.setTimer(() => {
                        delayed.splice(delayed.indexOf(entry), 1);
                        void count(hint).then(resolve);
                    }, Math.floor(ports.random() * exports.PUSH_DELAY_MAX_MS)),
                    done: resolve,
                };
                delayed.push(entry);
            });
        },
    };
}
