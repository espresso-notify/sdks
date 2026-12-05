/** The theme tokens of the inbox screens: the CSS variable `--esp-inbox-<name>`, and the same names in the `InboxTheme` of the React Native screens (INB-23.1). */
export declare const TOKEN_NAMES: readonly ["bg", "surface", "text", "text-muted", "primary", "counter-bg", "counter-text", "border", "unread-dot", "radius", "font-size", "severity-low", "severity-medium", "severity-high"];
export type TokenName = (typeof TOKEN_NAMES)[number];
export type TokenValues = Readonly<Record<TokenName, string>>;
/** The default themes. `tokens.css` carries the same values as the fallbacks of the variables; a test keeps the two in step. */
export declare const DEFAULT_THEMES: {
    readonly light: TokenValues;
    readonly dark: TokenValues;
};
export type ColorMode = 'light' | 'dark' | 'system';
export declare const COLOR_MODES: readonly ColorMode[];
export declare const cssVar: (name: TokenName) => string;
