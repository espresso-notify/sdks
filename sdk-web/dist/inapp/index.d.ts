import type { TokenSource } from "../core/identity";
import { Ports } from "../core/ports";
import { InAppController } from "../core/inapp/controller";
import type { PermissionState } from "../support";
import type { DeviceCredential, StorageLike } from "./device";
export type { BeforeDisplayHook, BeforeDisplayDecision, ExplainReason, InAppEventMap, MessageRef } from "../core/inapp/types";
export type { InAppApi } from "../core/inapp/controller";
export type { CustomRenderer, CustomRenderControls, CustomRenderPayload } from "../core/inapp-render";
/** What the page client hands the in-app module. Everything the module reads from the client goes through here. */
export interface WebInAppOptions {
    /** The public key of the project. */
    projectKey: string;
    apiUrl: string;
    /** The headers every call of the client carries (the key and the SDK version). */
    headers(): Record<string, string>;
    appVersion?: string;
    credential: DeviceCredential;
    /** The identity token source of the page: the token of the identified user and its one renewal (AD-232). */
    tokenSource: TokenSource;
    /** The user of the last `identify`, or undefined. */
    externalId(): string | undefined;
    permission(): PermissionState;
    requestPermission(): Promise<unknown>;
    setAttribute(key: string, value: string | number | boolean): Promise<void>;
    autoStart?: boolean;
    /** The page; the global one by default. */
    win?: Window;
    /** The `localStorage` of the page, or null. */
    local?: StorageLike | null;
    ports?: Ports;
    indexedDB?: {
        open(name: string, version: number): unknown;
    } | null;
}
export declare function createWebInApp(options: WebInAppOptions): InAppController;
