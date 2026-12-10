/**
 * The URL a message may open, or null. A link is opened only when it is absolute and its scheme is on the list (`http`, `https`, `mailto`,
 * `tel`): `javascript:`, `data:`, `file:`, `blob:` and every other scheme are refused (INB-22.6).
 */
export declare function safeLink(raw: string | null | undefined): string | null;
/** The URL of an image: http or https only (an `https` image is the norm). */
export declare function safeImage(raw: string | null | undefined): string | null;
