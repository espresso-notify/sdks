/** The part of a `KeyStore` this module needs. */
export interface UserLinkStore {
    getItem(key: string): Promise<string | null>;
    setItem(key: string, value: string): Promise<void>;
    removeItem?(key: string): Promise<void>;
}
export declare class UserLinks {
    private readonly _store;
    private readonly _markKey;
    private readonly _linkedKey;
    private readonly _projectId;
    /** The values the store did not take: read from here until a write lands. An empty text is a removed value. */
    private readonly _unsaved;
    private _chain;
    constructor(_store: UserLinkStore | null, _markKey: string, _linkedKey: string, _projectId: string);
    fingerprint(externalId: string): string;
    /** The fingerprint of the linked user, or null when none is kept. */
    linked(): Promise<string | null>;
    remember(externalId: string): Promise<void>;
    forget(): Promise<void>;
    /** The marked push tokens, in the order they were marked; empty while there is no mark. */
    marked(): Promise<string[]>;
    /** Marks the tokens; an empty one is left out and a marked one is not added twice. */
    mark(tokens: Array<string | undefined>): Promise<void>;
    /** Ends the mark of one token. */
    unmark(token: string): Promise<void>;
    /** Ends the whole mark: the server confirmed the erase of the device. */
    clearMark(): Promise<void>;
    private _tokens;
    private _read;
    private _write;
    private _serial;
}
