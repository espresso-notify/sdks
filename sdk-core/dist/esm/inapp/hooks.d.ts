import { Emitter } from '../events';
import type { Ports } from '../ports';
import type { BeforeDisplayDecision, BeforeDisplayHook, InAppEventMap, MessageRef } from './types';
/**
 * The hooks of the developer and the lifecycle events (IAM-17). One implementation for the web and React Native adapters: the types it exports
 * (`BeforeDisplayHook`, `InAppEventMap`) are the ones both packages re-export.
 *
 * `onBeforeDisplay` is asked once the engine has chosen a message and is about to draw it. It has one second to answer; an error, a timeout or an
 * unknown value counts as `defer`, never as `show`, so a broken hook cannot put a message on top of a payment form.
 */
export interface HoldTarget {
    setHold(reason: 'api' | 'suppress', held: boolean): void;
    evaluateQueue(): Promise<void>;
    dismiss(reason: 'programmatic'): void;
}
export interface InAppHooks {
    /** Registers the hook (one at a time) and returns the function that removes it. */
    onBeforeDisplay(hook: BeforeDisplayHook): () => void;
    /** What the scheduler calls before it draws: the decision, always one of the valid ones. */
    beforeDisplay(ref: MessageRef): Promise<BeforeDisplayDecision>;
    on: Emitter<InAppEventMap>['on'];
    emit: Emitter<InAppEventMap>['emit'];
    /** Connects the engine so pause, resume, suppressUntil, notifyReady and dismissCurrent act on it. */
    attach(target: HoldTarget): void;
    pause(): void;
    resume(): void;
    /** Holds every message until `screen(name)` is called with a name other than `screen`. */
    suppressUntil(screen: string): void;
    /** The app is ready after a `defer`: the queue is asked again. */
    notifyReady(): void;
    dismissCurrent(): void;
    /** The engine tells the hooks that the app showed another screen. */
    onScreenChange(screen: string): void;
}
export declare function createHooks(opts: {
    ports: Ports;
    log?: (code: string) => void;
}): InAppHooks;
