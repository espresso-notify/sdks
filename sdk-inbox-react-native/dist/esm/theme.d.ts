/**
 * The theme of the inbox screens. The names are the ones of the CSS variables of the web screens (`--esp-inbox-<name>`), so one brand sheet
 * fills both (INB-23.1); a test compares the two lists and the default colors. Sizes are numbers (dp) here and `px` strings on the web.
 */
export declare const TOKEN_NAMES: readonly ["bg", "surface", "text", "text-muted", "primary", "counter-bg", "counter-text", "border", "unread-dot", "radius", "font-size", "severity-low", "severity-medium", "severity-high"];
export type TokenName = (typeof TOKEN_NAMES)[number];
export interface InboxTheme {
    bg: string;
    surface: string;
    text: string;
    'text-muted': string;
    primary: string;
    'counter-bg': string;
    'counter-text': string;
    border: string;
    'unread-dot': string;
    /** Corner radius of the cards and buttons, in dp. */
    radius: number;
    /** Body text size, in dp; the system font scale multiplies it. */
    'font-size': number;
    'severity-low': string;
    'severity-medium': string;
    'severity-high': string;
}
export declare const DEFAULT_THEMES: {
    readonly light: InboxTheme;
    readonly dark: InboxTheme;
};
export type ColorMode = 'light' | 'dark' | 'system';
export declare const COLOR_MODES: readonly ColorMode[];
/** Overrides for the theme: one set for both schemes, or one for each. */
export type InboxThemeOverride = Partial<InboxTheme> | {
    light?: Partial<InboxTheme>;
    dark?: Partial<InboxTheme>;
};
/** `light` or `dark` for a color mode and the scheme the system reports (`null` counts as light). */
export declare function resolveScheme(mode: ColorMode, system: 'light' | 'dark' | null | undefined): 'light' | 'dark';
/** The tokens in use: the default theme of the scheme, then the app's overrides. A value of the wrong type is ignored. */
export declare function resolveTheme(scheme: 'light' | 'dark', override?: InboxThemeOverride): InboxTheme;
