import { Http } from '../http';
import type { Ports } from '../ports';
import type { StorageAdapter } from '../storage';
import type { RecordInput } from './scheduler';
import type { OutEvent } from './types';
export declare const EVENTS_PATH = "/v1/in-app/events";
export interface RejectedEvent {
    id: string;
    reason: string;
}
export interface InAppEventQueueOptions {
    ports: Ports;
    http: Http;
    /** Storage of this person's partition (`store.scoped(partition)`): erased with the partition at logout. */
    storage: StorageAdapter;
    deviceId: () => string;
    deviceSecret?: () => string | undefined;
    /** False when the app started with `autoStart: false` or called `setEnabled(false)` without consent. */
    enabled?: boolean;
    onRejected?(rejected: RejectedEvent[]): void;
    onError?(code: string): void;
}
export interface InAppEventQueue {
    load(): Promise<void>;
    /** Queues an event; ignored while disabled (nothing is kept). */
    record(input: RecordInput): Promise<void>;
    /** The app tracked a business event: sends one `conversion` per window for each campaign it concludes (IAM-20.6). */
    trackBusinessEvent(name: string): Promise<void>;
    setEnabled(enabled: boolean): void;
    flush(): Promise<void>;
    /** The network is back. */
    nudge(): Promise<void>;
    pending(): OutEvent[];
    size(): number;
    clear(): Promise<void>;
    stop(): void;
}
export declare function toWire(event: OutEvent): Record<string, unknown>;
export declare function createInAppEventQueue(opts: InAppEventQueueOptions): InAppEventQueue;
