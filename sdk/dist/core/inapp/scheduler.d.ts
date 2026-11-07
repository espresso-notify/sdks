import type { Ports } from '../ports';
import type { Session } from '../session';
import type { StorageAdapter } from '../storage';
import type { ActionSpec, BeforeDisplayDecision, Bundle, BundleItem, Conversion, DeviceFacts, DismissReason, ExplainReason, InAppDocument, InAppEventMap, MessageRef, OutEventType, TriggerEvent } from './types';
/** Compares two app versions of 1 to 3 numeric components by component (a missing one is 0). Mirror of CompareInAppVersions. */
export declare function compareVersions(a: string, b: string): number;
/** A campaign locale such as `pt` matches the device locale `pt`, `pt-BR` and `pt_BR`; `pt-BR` matches only `pt-BR`. */
export declare function localeMatches(wanted: string[], device: string | undefined): boolean;
/** What the engine records for the events queue. It carries ids and codes, never text or a variable value (IAM-23.4). */
export interface RecordInput {
    /** The conversion rule of the campaign, so the queue can open a conversion window for an impression or a control occasion (IAM-20.6). It is never sent. */
    conversion?: Conversion | null;
    type: OutEventType;
    campaignId: string;
    version: number;
    variant?: string;
    grantId?: string;
    buttonId?: string;
    reason?: DismissReason;
}
export interface LocalState {
    /** Per campaign: impressions (and control occasions) counted on this device, and the last one. */
    shown: Record<string, {
        count: number;
        lastAt: number;
    }>;
    /** Grants already shown here. */
    grants: Record<string, true>;
    lastDismissAt: number;
    day: string;
    dayCount: number;
}
/** What the host draws. */
export interface DisplayRequest {
    ref: MessageRef;
    item: BundleItem;
    content: InAppDocument;
    /** Seconds until the message closes by itself, or 0. */
    autoDismissSeconds: number;
}
export interface SchedulerDeps {
    ports: Ports;
    store: {
        getDocument(item: BundleItem): Promise<InAppDocument | null>;
        isReady(item: BundleItem): Promise<boolean>;
    };
    facts(): DeviceFacts;
    /** The server clock: the schedule of a campaign follows it, not the device clock (IAM-07.5). */
    serverNow(): number;
    /** The local state of the person (frequency counts, last dismissal). */
    state: StorageAdapter;
    record(input: RecordInput): void;
    emit<K extends keyof InAppEventMap>(name: K, payload: InAppEventMap[K]): void;
    display(request: DisplayRequest): void;
    hide(): void;
    beforeDisplay?(ref: MessageRef): Promise<BeforeDisplayDecision>;
    /** One message at a time across tabs (10 s). The web adapter keeps the lock alive while a message shows; others pass nothing. */
    tabLock?: {
        acquire(ttlMs: number): boolean | Promise<boolean>;
        release(): void;
    };
    /** The screen changed: lets `suppressUntil` release. */
    onScreenChange?(screen: string): void;
    session?: Session;
}
export interface Scheduler {
    init(): Promise<void>;
    /** A new bundle (or the cached one): updates campaigns, grants and settings, queues the grants, and answers the held triggers. */
    setBundle(bundle: Bundle): Promise<void>;
    /** The cache was read and there is nothing to wait for: held triggers are evaluated now. */
    markReady(): void;
    trigger(event: TriggerEvent): void;
    setHold(reason: 'api' | 'suppress', held: boolean): void;
    /** Evaluates the queue again (resume, notifyReady, a screen change). */
    evaluateQueue(): Promise<void>;
    reportDisplayed(): void;
    reportRenderFailed(code: string): void;
    reportClick(buttonId: string, action: ActionSpec['type'], extra?: {
        name?: string;
        value?: string | number | boolean;
    }): void;
    dismiss(reason: DismissReason): void;
    /** A failure of the message on screen (an action, a render): the `error` event with the code. */
    reportError(code: string): void;
    /** The pointer, a touch or the focus is on the message: the automatic dismissal waits (IAM-08.10). */
    setInteraction(active: boolean): void;
    /** A screen reader is on the message: it is never dismissed by `timeout`. */
    setScreenReader(on: boolean): void;
    explain(campaignId: string): ExplainReason | null;
    current(): MessageRef | null;
    queued(): string[];
    /** Stops every timer and drops the queue (shutdown, key change). */
    destroy(): void;
}
export declare function createScheduler(deps: SchedulerDeps): Scheduler;
