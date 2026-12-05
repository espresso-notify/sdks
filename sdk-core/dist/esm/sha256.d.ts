export declare function utf8Bytes(text: string): number[];
export declare function sha256Hex(text: string): string;
/** SHA-256 of raw bytes (an image), as 64 lower-case hex characters. The core computes it itself: a hash that a transport reports is never trusted. */
export declare function sha256HexOfBytes(input: ArrayLike<number>): string;
