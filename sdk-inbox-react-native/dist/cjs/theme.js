"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.COLOR_MODES = exports.DEFAULT_THEMES = exports.TOKEN_NAMES = void 0;
exports.resolveScheme = resolveScheme;
exports.resolveTheme = resolveTheme;
/**
 * The theme of the inbox screens. The names are the ones of the CSS variables of the web screens (`--esp-inbox-<name>`), so one brand sheet
 * fills both (INB-23.1); a test compares the two lists and the default colors. Sizes are numbers (dp) here and `px` strings on the web.
 */
exports.TOKEN_NAMES = [
    'bg',
    'surface',
    'text',
    'text-muted',
    'primary',
    'counter-bg',
    'counter-text',
    'border',
    'unread-dot',
    'radius',
    'font-size',
    'severity-low',
    'severity-medium',
    'severity-high',
];
exports.DEFAULT_THEMES = {
    light: {
        bg: '#ffffff',
        surface: '#f6f7f9',
        text: '#14161a',
        'text-muted': '#525a68',
        primary: '#2456cf',
        'counter-bg': '#c8261b',
        'counter-text': '#ffffff',
        border: '#d5d9e0',
        'unread-dot': '#2456cf',
        radius: 9,
        'font-size': 15,
        'severity-low': '#1b7a43',
        'severity-medium': '#8f5300',
        'severity-high': '#c0251b',
    },
    dark: {
        bg: '#111318',
        surface: '#1b1e26',
        text: '#eceef2',
        'text-muted': '#a6aebb',
        primary: '#8aacff',
        'counter-bg': '#ff7a6e',
        'counter-text': '#14161a',
        border: '#343a47',
        'unread-dot': '#8aacff',
        radius: 9,
        'font-size': 15,
        'severity-low': '#4cc38a',
        'severity-medium': '#f2b24d',
        'severity-high': '#ff8076',
    },
};
exports.COLOR_MODES = ['light', 'dark', 'system'];
/** `light` or `dark` for a color mode and the scheme the system reports (`null` counts as light). */
function resolveScheme(mode, system) {
    if (mode === 'light' || mode === 'dark')
        return mode;
    return system === 'dark' ? 'dark' : 'light';
}
const isSplit = (o) => 'light' in o || 'dark' in o;
/** The tokens in use: the default theme of the scheme, then the app's overrides. A value of the wrong type is ignored. */
function resolveTheme(scheme, override) {
    const base = exports.DEFAULT_THEMES[scheme];
    if (!override)
        return base;
    const own = isSplit(override) ? override[scheme] || {} : override;
    const out = { ...base };
    for (const name of exports.TOKEN_NAMES) {
        const value = own[name];
        if (typeof value === typeof base[name] && (typeof value !== 'number' || Number.isFinite(value)))
            out[name] = value;
    }
    return out;
}
