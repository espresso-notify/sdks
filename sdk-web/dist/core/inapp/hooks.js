"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createHooks = createHooks;
const events_1 = require("../events");
const constants_1 = require("./constants");
function normalize(value) {
    if (value === 'show' || value === 'defer' || value === 'discard')
        return value;
    if (value && typeof value === 'object' && value.action === 'discard') {
        return { action: 'discard', countAgainstFrequency: value.countAgainstFrequency === true };
    }
    return 'defer';
}
function createHooks(opts) {
    const { ports } = opts;
    const emitter = (0, events_1.createEmitter)(() => {
        // A listener that throws is caught: only the code is logged, never the error text, which could carry a message.
        if (opts.log)
            opts.log('listener_error');
    });
    let hook = null;
    let target = null;
    let suppressedScreen = null;
    return {
        onBeforeDisplay(fn) {
            hook = fn;
            return () => {
                if (hook === fn)
                    hook = null;
            };
        },
        beforeDisplay(ref) {
            const current = hook;
            if (!current)
                return Promise.resolve('show');
            return new Promise((resolve) => {
                let settled = false;
                const finish = (decision) => {
                    if (settled)
                        return;
                    settled = true;
                    ports.clearTimer(timer);
                    resolve(decision);
                };
                const timer = ports.setTimer(() => finish('defer'), constants_1.INAPP_BEFORE_DISPLAY_TIMEOUT_MS);
                try {
                    Promise.resolve(current(ref)).then((value) => finish(normalize(value)), () => finish('defer'));
                }
                catch (_a) {
                    finish('defer');
                }
            });
        },
        on: emitter.on,
        emit: emitter.emit,
        attach(next) {
            target = next;
        },
        pause() {
            if (target)
                target.setHold('api', true);
        },
        resume() {
            if (target)
                target.setHold('api', false);
        },
        suppressUntil(screen) {
            suppressedScreen = screen;
            if (target)
                target.setHold('suppress', true);
        },
        notifyReady() {
            if (target)
                void target.evaluateQueue();
        },
        dismissCurrent() {
            if (target)
                target.dismiss('programmatic');
        },
        onScreenChange(screen) {
            if (suppressedScreen !== null && screen !== suppressedScreen) {
                suppressedScreen = null;
                if (target)
                    target.setHold('suppress', false);
            }
        },
    };
}
