import type { Ports } from '../ports';
import type { BundleItem, Platform, Trigger, TriggerEvent, TriggerFilter } from './types';
export { matchUrlRule, matchSingleRule, matchPathPattern, parseUrl } from './urlRules';
/** What the engine knows about the app right now, for the conditions of the triggers. */
export interface TriggerContext {
    platform: Platform;
    /** The screen the app shows (apps) or null. */
    screen?: string | null;
    /** The address of the page (web) or null. */
    url?: string | null;
}
export interface Match {
    item: BundleItem;
    triggerIndex: number;
    trigger: Trigger;
    delaySeconds: number;
}
export declare function matchFilter(filter: TriggerFilter, properties: Record<string, unknown> | undefined): boolean;
/**
 * Every campaign with a trigger that the event fires (IAM-13.1). Triggers combine by OR: a campaign matches once, by its first matching trigger.
 * The caller has already kept only the eligible campaigns.
 */
export declare function evaluate(event: TriggerEvent, campaigns: BundleItem[], ctx: TriggerContext): Match[];
/** Whether the screen or URL condition of a trigger still holds (IAM-08.1): the queue drops what no longer holds. */
export declare function conditionHolds(trigger: Trigger, ctx: TriggerContext): boolean;
export interface DelayRunner {
    /** Fires `match` now, or after its delay counted in the foreground. */
    schedule(match: Match): void;
    /** The app went to the background: the delays stop counting. */
    pause(): void;
    /** The app is back: the delays go on from where they stopped. */
    resume(): void;
    /** The session ended. */
    cancelAll(): void;
    /** The screen changed: the delays of screen triggers are cancelled. */
    cancelScreenTriggers(): void;
    pending(): number;
}
export declare function createDelayRunner(opts: {
    ports: Ports;
    foreground: boolean;
    fire(match: Match): void;
}): DelayRunner;
