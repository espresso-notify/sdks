/**
 * The in-app identity of this browser (IAM-19.9): the id the SDK made for the install and the secret the API issued once, at the first
 * registration of that id. The id is public in the sense that it travels in `X-Device-Id`; the secret proves that the caller is the browser that
 * registered, so the messages sent to this device alone reach only it. The API keeps the hash of the secret, never the secret.
 *
 * Both live in the `localStorage` of the page, under a key named by the project: a script of the site can read it, as it can read every other
 * storage of the page, and for that reason the secret is sent only in a header to the API, never in a URL, a log, a body, an error or the
 * registration record. A storage that cannot be used (a private window, a full disk) only means the browser has a new identity at each page load.
 *
 * Loss: an id whose secret is gone cannot be recovered (the API issues a secret once). The browser then takes a new id, so it never claims the
 * messages the old id held, and registers again with it.
 */
export interface StorageLike {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
}
export interface DeviceCredential {
    id(): string;
    secret(): string | undefined;
    /** True while this browser holds no secret: its next registration must be sent, whatever the ledger of the SDK remembers. */
    needsSecret(): boolean;
    /**
     * Reads what a registration answered. Returns `true` when the browser must register once more because the id it just sent is not usable (the API
     * knows it, but this browser has no secret for it): a new id was made.
     */
    adopt(answer: {
        in_app_device_id?: unknown;
        in_app_device_secret?: unknown;
    } | null | undefined): boolean;
    /** The device was erased (`forgetDevice`, `unsubscribe`): the next registration is a new device. */
    reset(): void;
}
export declare function createDeviceCredential(options: {
    projectKey: string;
    storage: StorageLike | null;
    random?: () => number;
}): DeviceCredential;
