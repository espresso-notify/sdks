/**
 * Escape and failure of the renderer (IAM-14.1). Everything the generated markup holds as text or as an attribute value goes through
 * `escapeText`; a value that cannot be escaped (a lone surrogate, a control character) fails the render instead of reaching the markup.
 */
/** The render refused to emit markup: `reason` says why, `path` where in the document (a block id when it concerns one). */
export declare class RenderInvalid extends Error {
    readonly code = "render_invalid";
    readonly reason: string;
    readonly path: string;
    constructor(reason: string, path?: string);
}
/** Escapes a text for an element body or a quoted attribute value. Throws `RenderInvalid` for a value that cannot be escaped. */
export declare function escapeText(value: unknown, path?: string): string;
export declare const MAX_VARIABLE_NAME_CHARS = 40;
export declare const MAX_VARIABLE_FALLBACK_CHARS = 60;
/** A value from the device is cut to this many characters: a variable is a name or a number, never a paragraph (decision of T32). */
export declare const MAX_VARIABLE_VALUE_CHARS = 600;
export interface Variable {
    /** The name without the `event.` prefix. */
    name: string;
    /** True when the prefix was there: the value comes from the event that triggered the message. */
    event: boolean;
    fallback: string;
    hasFallback: boolean;
    raw: string;
}
/** True when the fallback has something to draw: not absent, not empty, not only spaces. */
export declare function fallbackUsable(variable: Variable): boolean;
/** The variables of a text in order; `error` is set (with the variables read before it) for a name over 40 or a fallback over 60 characters. */
export declare function parseVariables(text: string): {
    variables: Variable[];
    error: string | null;
};
/** The publish problems of a text, a code once per kind: `variable_malformed` and `variable_fallback_required`. */
export declare function variableProblems(text: string): string[];
export declare function hasVariable(text: string): boolean;
export interface VariableSource {
    /** Values of `{{name}}`: what the app knows (attributes of the device, the context it set). */
    values?: Record<string, unknown>;
    /** Values of `{{event.name}}`: the properties of the event that triggered the message. */
    event?: Record<string, unknown>;
}
/**
 * Fills the variables of a text with what the device has, or with the fallback when it has nothing. The result is still raw text: the caller escapes it,
 * so a value can never become markup. A variable with neither a value nor a usable fallback fails the render (`variable_unresolved`), because the
 * message would otherwise read "Hello {{name}}" (IAM-05.3). A `{{` that is not a variable stays as it is.
 */
export declare function substituteVariables(text: string, source: VariableSource, path?: string): string;
/** Refuses a variable where it can do harm: an id, a colour token, an enum value or an asset id (IAM-05.4). */
export declare function assertNoVariable(value: unknown, path: string): void;
export declare function assertNonce(nonce: string): void;
/** A new 24-character nonce from `random` (a number in [0, 1)). The web host feeds it from `crypto.getRandomValues`; one nonce is made per frame. */
export declare function newNonce(random: () => number): string;
/** The Content-Security-Policy of a frame: nothing loads, images only as `data:`, styles inline, one script with the nonce of the instance. */
export declare function buildCsp(nonce: string): string;
export declare function bytesToBase64(bytes: ArrayLike<number>): string;
/** The `data:` address of an image the host already holds (the only form of image the frame accepts). */
export declare function imageDataUri(mime: string, bytes: ArrayLike<number>): string;
/** A `src` that is anything but an image `data:` address is refused: the frame has no network and the host never hands it a URL. */
export declare function assertImageDataUri(uri: unknown, path: string): string;
