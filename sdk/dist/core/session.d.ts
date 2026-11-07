import { Emitter } from './events';
import type { Ports } from './ports';
/**
 * What the host SDK tells the core about the life of the app. The web SDK feeds it from `visibilitychange` and `online`; the React Native SDK
 * from `AppState` and the network listener. The core itself reads no global (INB-17.1).
 */
export interface LifecycleHandlers {
    foreground(): void;
    background(): void;
    online(): void;
}
export type LifecycleHooks = (handlers: LifecycleHandlers) => () => void;
export type SessionRule = 
/** React Native: a new session at a new process and at the first foreground after `outOfFocusMs` out of focus (30 s). */
{
    kind: 'app';
    outOfFocusMs: number;
}
/** Web: a new session after `inactivityMs` without activity (30 min). */
 | {
    kind: 'web';
    inactivityMs: number;
};
export declare const APP_SESSION_OUT_OF_FOCUS_MS = 30000;
export declare const WEB_SESSION_INACTIVITY_MS: number;
export interface SessionEvents {
    sessionStart: {
        id: string;
        startedAt: number;
    };
    sessionEnd: {
        id: string;
    };
    foreground: undefined;
    background: undefined;
    online: undefined;
}
export interface Session {
    readonly events: Emitter<SessionEvents>;
    start(): void;
    stop(): void;
    isForeground(): boolean;
    /** The id of the session now running, or null before `start()`. */
    id(): string | null;
    /** Marks activity (a screen, a tracked event): on the web a quiet session of 30 minutes ends at the next activity. */
    activity(): void;
    /** Ends the running session and starts another (logout, identify(null)). */
    restart(): void;
}
export declare function createSession(opts: {
    ports: Ports;
    rule: SessionRule;
    lifecycle?: LifecycleHooks;
    foreground?: boolean;
}): Session;
