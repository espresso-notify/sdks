import type { BundleKit } from '../inapp/types';
/**
 * The colour tokens of the brand kit (IAM-01.4) and the kit that applies when a project has none (IAM-03.2). The default values are the ones the
 * server serves (`inAppDefaultTokens` in the backend), so a preview with no kit and a bundle with no kit draw the same message.
 */
export declare const COLOR_TOKENS: readonly ["brand.primary", "brand.on_primary", "brand.background", "brand.surface", "brand.text", "brand.text_muted", "brand.border", "brand.danger", "brand.on_danger"];
export type ColorToken = (typeof COLOR_TOKENS)[number];
export interface ColorPair {
    light: string;
    dark: string;
}
export type TokenSet = Record<ColorToken, ColorPair>;
export declare const DEFAULT_TOKENS: TokenSet;
export declare const DEFAULT_RADIUS = 9;
export declare function isColorToken(value: unknown): value is ColorToken;
/** The tokens of a kit, every one present: a token the kit does not carry falls back to the product default. `null` when a value is not `#rrggbb`. */
export declare function readKitTokens(kit: BundleKit | undefined): TokenSet | null;
/** The WCAG contrast ratio of two `#rrggbb` colours: the same formula as `inappschema.Contrast` in the backend. */
export declare function contrastRatio(foreground: string, background: string): number;
