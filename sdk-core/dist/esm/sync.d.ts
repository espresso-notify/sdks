import type { Ports } from './ports';
/** The part of `BroadcastChannel` the core uses; the host hands in a factory so the core reads no global (INB-17.1). */
export interface ChannelLike {
    postMessage(data: unknown): void;
    onmessage: ((event: {
        data: unknown;
    }) => void) | null;
    close(): void;
}
export type ChannelFactory = (name: string) => ChannelLike;
export interface BroadcastSync {
    readonly id: string;
    /** Sends a message to the other tabs of the same user and project. */
    post(type: string, payload?: unknown): void;
    /** Receives the messages of the other tabs. */
    onMessage(handler: (type: string, payload: unknown) => void): () => void;
    setVisible(visible: boolean): void;
    /** True for the one tab that should do the work for a hint: the visible tab with the lowest id. */
    isLeader(): boolean;
    close(): void;
}
export declare function createBroadcastSync(opts: {
    factory?: ChannelFactory;
    name: string;
    ports: Ports;
    visible?: boolean;
}): BroadcastSync;
