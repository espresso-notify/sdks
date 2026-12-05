import type { Http } from '../http';
import type { Ports } from '../ports';
import { SessionRule } from '../session';
import type { LifecycleHooks } from '../session';
import type { StorageAdapter } from '../storage';
import type { ActionPorts } from './actions';
import type { ResourceLoader } from './store';
import type { BeforeDisplayHook, DeviceFacts, ExplainReason, InAppEventMap } from './types';
import type { CustomRenderer, HostSink, ShowRequest } from '../inapp-render/hostkit';
/**
 * The public surface of the in-app messages, one object for the web SDK (`push.inApp`) and the React Native SDK (`client.inApp`): the same sixteen
 * methods and types (IAM-18.1). The SDK builds the {@link InAppEnv} (its network, storage, host and lifecycle) and this controller runs the engine on it.
 */
export interface InAppApi {
    /** Turns the in-app on (it also lifts `autoStart: false` and `setEnabled(false)`): reads the cache, syncs the bundle and starts the session. */
    start(): Promise<void>;
    /** Holds every message until `resume()`. The queue is kept. */
    pause(): void;
    resume(): void;
    /** `false` stops every call and every event until `true`. Without consent: nothing is sent and nothing is kept. */
    setEnabled(enabled: boolean): Promise<void>;
    /** The app shows a screen: fires the `screen_view` triggers. */
    screen(name: string): void;
    /** A business event of the app: fires the `custom_event` triggers (filters read these properties only) and can conclude a conversion. */
    track(name: string, properties?: Record<string, unknown>): void;
    /** Values for the variables `{{name}}` of the messages. */
    setContext(context: Record<string, unknown>): void;
    /** Syncs the bundle now (the 60 second spacing of automatic calls does not apply; a Retry-After or a backoff does). */
    refresh(): Promise<void>;
    /** The first rule that blocks the campaign on this device, or null. */
    explain(campaignId: string): ExplainReason | null;
    /** One hook at a time; returns the function that removes it. */
    onBeforeDisplay(hook: BeforeDisplayHook): () => void;
    on<K extends keyof InAppEventMap>(name: K, listener: (payload: InAppEventMap[K]) => void): () => void;
    /** Draws the messages yourself instead of the SDK frame; `null` removes it. */
    registerRenderer(renderer: CustomRenderer | null): () => void;
    dismissCurrent(): void;
    /** The app is ready after a `defer`: the queue is asked again. */
    notifyReady(): void;
    /** Holds every message until the app shows a screen other than `screen`. */
    suppressUntil(screen: string): void;
    /** Erases the cache, the state and the queued events of this project on the device, anonymous ones included. */
    clear(): Promise<void>;
}
/** The names of the sixteen methods, for the tests that compare the two SDKs. */
export declare const INAPP_API_METHODS: readonly ["start", "pause", "resume", "setEnabled", "screen", "track", "setContext", "refresh", "explain", "onBeforeDisplay", "on", "registerRenderer", "dismissCurrent", "notifyReady", "suppressUntil", "clear"];
export interface InAppEnv {
    ports: Ports;
    /** The request layer of the SDK: base URL, public key, SDK header and the identity token source (the renewal of AD-232). */
    http: Http;
    /** The public key; it only names the cache. */
    projectKey: string;
    /** The persistent storage of the SDK (browser storage, secure or plain app storage). */
    storage: StorageAdapter;
    loader: ResourceLoader;
    sessionRule: SessionRule;
    lifecycle?: LifecycleHooks;
    /** The facts of this device now; the permission is read at every use. */
    facts(): DeviceFacts;
    device: {
        id(): string;
        secret(): string | undefined;
    };
    /** The verified person of the app, or null while anonymous. */
    externalId(): string | null;
    /** The host draws and removes the message; `renderer` reads the registered custom renderer. */
    show(request: ShowRequest): void;
    hide(): void;
    actions: Pick<ActionPorts, 'requestPushPermission' | 'openAppSettings' | 'openUrl' | 'openStore' | 'setAttribute'>;
    tabLock?: {
        acquire(ttlMs: number): boolean | Promise<boolean>;
        release(): void;
    };
    colorScheme?(): 'light' | 'dark' | undefined;
    /** False when the app asked for `autoStart: false`. */
    autoStart?: boolean;
    /** The address of the page (web only): the engine evaluates the `url_rule` triggers against it when it starts. */
    currentUrl?(): string | undefined;
    /** Called once when the engine first starts: the SDK connects what it must listen to (history, push messages) and returns the way to disconnect. */
    attach?(control: InAppControl): () => void;
    /** Only a short code is logged, never a text, a token or an address. */
    log?(code: string): void;
}
/** What the SDK adapters call on the engine; not part of the public API. */
export interface InAppControl {
    /** What the host reports to. */
    sink: HostSink;
    renderer(): CustomRenderer | null;
    /**
     * The user changed (`identify`) or went (`null`, logout): every cache of a person is erased, with or without an engine, also what an earlier run
     * left. The one of the new user stays; a switch that signs the previous user out before the new one is in names them in `incoming`.
     */
    identityChanged(externalId: string | null, incoming?: string): Promise<void>;
    pushReceived(): void;
    pushOpened(category?: string): void;
    /** Web: the address of the page changed. */
    urlChanged(url: string): void;
    started(): boolean;
    enabled(): boolean;
    destroy(): void;
}
export interface InAppController extends InAppApi {
    readonly control: InAppControl;
}
export declare function createInAppController(env: InAppEnv): InAppController;
