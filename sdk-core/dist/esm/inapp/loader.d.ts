import type { ResourceLoader } from './store';
/**
 * A resource loader over a function that fetches bytes. The SDK gives the function (`fetch` plus `arrayBuffer()` on the web and in React Native);
 * the core does the rest with no global of its own: the text is decoded here and an image becomes the `data:` address the sandbox allows.
 */
export interface BinaryResponse {
    status: number;
    contentType: string | null;
    bytes: Uint8Array;
}
export type FetchBinary = (url: string) => Promise<BinaryResponse>;
export declare function base64Encode(bytes: Uint8Array): string;
/** The bytes of a base64 text, or null when it is not valid base64 (the inverse of `base64Encode`). */
export declare function base64Decode(text: string): Uint8Array | null;
/** The bytes inside a `data:<type>;base64,<payload>` address, or null for anything else. */
export declare function dataUriBytes(data: string): Uint8Array | null;
export declare function utf8Decode(bytes: Uint8Array): string;
export declare function createResourceLoader(get: FetchBinary): ResourceLoader;
