"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NO_INSETS = void 0;
exports.useInsets = useInsets;
exports.NO_INSETS = { top: 0, bottom: 0, left: 0, right: 0 };
let found;
/** `useSafeAreaInsets` of `react-native-safe-area-context` when the app has it (an optional peer, never a hard import), else null. */
function findHook() {
    if (found !== undefined)
        return found;
    try {
        const mod = require('react-native-safe-area-context');
        found = mod && typeof mod.useSafeAreaInsets === 'function' ? mod.useSafeAreaInsets : null;
    }
    catch {
        found = null;
    }
    return found;
}
/**
 * The safe area the screens keep clear of. The app's own `safeAreaInsets` (provider prop) win; then the insets of `react-native-safe-area-context`
 * when it is installed and has a provider; otherwise zero, which is right for a screen that sits inside the app's own safe area.
 */
function useInsets(own) {
    const hook = findHook();
    let fromLibrary;
    if (hook) {
        try {
            fromLibrary = hook();
        }
        catch {
            fromLibrary = null;
        }
    }
    return own || fromLibrary || exports.NO_INSETS;
}
