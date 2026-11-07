"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createUserBinding = createUserBinding;
exports.bindSessionToUser = bindSessionToUser;
function createUserBinding(initial = null) {
    let user = initial;
    const listeners = [];
    return {
        current: () => user,
        set(next) {
            if (next === user)
                return false;
            const previous = user;
            user = next;
            for (const listener of listeners.slice())
                listener(next, previous);
            return true;
        },
        onChange(listener) {
            listeners.push(listener);
            return () => void listeners.splice(listeners.indexOf(listener) >>> 0, 1);
        },
    };
}
/**
 * Runs the lifecycle hooks of the host only while a person is bound: another user gets a fresh session, and no user (logout) stops every hook
 * (INB-18.6).
 */
function bindSessionToUser(binding, session) {
    if (binding.current() !== null)
        session.start();
    return binding.onChange((next) => {
        session.stop();
        if (next !== null)
            session.start();
    });
}
