import { createEmitter } from './events';
export const APP_SESSION_OUT_OF_FOCUS_MS = 30000;
export const WEB_SESSION_INACTIVITY_MS = 30 * 60000;
export function createSession(opts) {
    const events = createEmitter();
    let current = null;
    let foreground = opts.foreground !== false;
    let backgroundedAt = 0;
    let lastActivity = 0;
    let unsubscribe = null;
    function begin() {
        const now = opts.ports.now();
        if (current)
            events.emit('sessionEnd', { id: current });
        current = opts.ports.uuid();
        lastActivity = now;
        events.emit('sessionStart', { id: current, startedAt: now });
    }
    function webQuiet(now) {
        return opts.rule.kind === 'web' && lastActivity > 0 && now - lastActivity >= opts.rule.inactivityMs;
    }
    return {
        events,
        start() {
            if (unsubscribe)
                return;
            begin();
            if (opts.lifecycle) {
                unsubscribe = opts.lifecycle({
                    foreground: () => {
                        const now = opts.ports.now();
                        const wasBackground = !foreground;
                        foreground = true;
                        if (wasBackground) {
                            if (opts.rule.kind === 'app' && backgroundedAt > 0 && now - backgroundedAt >= opts.rule.outOfFocusMs)
                                begin();
                            else if (webQuiet(now))
                                begin();
                            events.emit('foreground', undefined);
                        }
                    },
                    background: () => {
                        if (!foreground)
                            return;
                        foreground = false;
                        backgroundedAt = opts.ports.now();
                        events.emit('background', undefined);
                    },
                    online: () => events.emit('online', undefined),
                });
            }
            else {
                unsubscribe = () => undefined;
            }
        },
        stop() {
            if (unsubscribe)
                unsubscribe();
            unsubscribe = null;
            if (current)
                events.emit('sessionEnd', { id: current });
            current = null;
        },
        isForeground: () => foreground,
        id: () => current,
        activity() {
            if (!current)
                return;
            const now = opts.ports.now();
            if (webQuiet(now))
                begin();
            lastActivity = now;
        },
        restart() {
            if (current)
                begin();
        },
    };
}
