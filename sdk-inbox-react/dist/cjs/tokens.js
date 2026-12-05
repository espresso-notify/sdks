"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.cssVar = exports.COLOR_MODES = exports.DEFAULT_THEMES = exports.TOKEN_NAMES = void 0;
/** The theme tokens of the inbox screens: the CSS variable `--esp-inbox-<name>`, and the same names in the `InboxTheme` of the React Native screens (INB-23.1). */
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
/** The default themes. `tokens.css` carries the same values as the fallbacks of the variables; a test keeps the two in step. */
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
        radius: '9px',
        'font-size': '15px',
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
        radius: '9px',
        'font-size': '15px',
        'severity-low': '#4cc38a',
        'severity-medium': '#f2b24d',
        'severity-high': '#ff8076',
    },
};
exports.COLOR_MODES = ['light', 'dark', 'system'];
const cssVar = (name) => `--esp-inbox-${name}`;
exports.cssVar = cssVar;
