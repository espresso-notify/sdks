import type { TokenSource } from '../core/identity';
import { InAppController } from '../core/inapp/controller';
import type { InAppControl } from '../core/inapp/controller';
import { Ports } from '../core/ports';
import { ApiTransport } from './network';
import { HostStore } from './hostStore';
export type { BeforeDisplayHook, BeforeDisplayDecision, ExplainReason, InAppEventMap, MessageRef } from '../core/inapp/types';
export type { InAppApi } from '../core/inapp/controller';
export type { CustomRenderer, CustomRenderControls, CustomRenderPayload } from '../core/inapp-render';
/** The part of a `KeyStore` of the SDK this module reads and writes. */
export interface StoreLike {
    getItem(key: string): Promise<string | null>;
    setItem(key: string, value: string): Promise<void>;
    removeItem?(key: string): Promise<void>;
}
/** Seconds a message may wait for the host component before the development warning (IAM-18.3). */
export declare const INAPP_HOST_WAIT_SECONDS = 5;
export interface NativeInAppOptions {
    projectKey: string;
    baseUrl: string;
    /** The transport of the SDK, with the consent gate and request signing on it. */
    transport: ApiTransport;
    /** Secure storage (Keychain, Keystore) when the app has it: where the secret of the device lives. */
    secretStore: StoreLike;
    /** Where the cache lives; memory when the app has no persistent storage. */
    cacheStore: StoreLike | null;
    /** The install id (`espresso.deviceId`) the device registers with. */
    deviceId(): Promise<string | undefined>;
    externalId(): string | undefined;
    tokenSource: TokenSource;
    platform(): 'ios' | 'android';
    appVersion(): string | undefined;
    locale(): string | undefined;
    /** The notification permission of the system: read at start and at each foreground, asked for when a message button says so. */
    permission?: {
        get(): Promise<string | null | undefined>;
        request(): Promise<string | null | undefined>;
    };
    /** Called once when the messages first start; connects the push and tap listeners of the client and returns how to disconnect them. */
    attach?(control: InAppControl): () => void;
    appState?: {
        currentState?: string;
        addEventListener(name: string, listener: (state: string) => void): {
            remove?: () => void;
        } | undefined;
    } | null;
    linking?: {
        openURL(url: string): Promise<unknown>;
        openSettings?(): Promise<unknown>;
    } | null;
    setAttribute(key: string, value: string | number | boolean): Promise<void>;
    /**
     * `true` starts the messages as soon as the client is made; `false` never starts them by itself; left out, the host component starts them when it
     * mounts (an app that draws the messages itself calls `start()`).
     */
    autoStart?: boolean;
    ports?: Ports;
}
/** What the SDK and the host component use besides the public API. @internal */
export interface NativeInAppRuntime {
    api: InAppController;
    hostStore: HostStore;
    credential: NativeCredential;
    ports: Ports;
    /** True when no `autoStart` was given: the host component starts the messages when it mounts. */
    hostStartsIt: boolean;
}
export interface NativeCredential {
    load(): Promise<void>;
    id(): string;
    secret(): string | undefined;
    /** Reads what a registration answered: the secret, once. */
    adopt(answer: unknown): Promise<void>;
    /** `wipeLocalData`: the secret goes. */
    forget(): Promise<void>;
    key(): string;
}
export declare function createNativeCredential(options: {
    projectKey: string;
    secretStore: StoreLike;
    deviceId(): Promise<string | undefined>;
    uuid(): string;
}): NativeCredential;
export declare function createNativeInApp(options: NativeInAppOptions): NativeInAppRuntime;
