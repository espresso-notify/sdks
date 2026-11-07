import type { Session } from './session';
/** The person the core works for, or null. A change tells every listener the new and the previous user (INB-19.4). */
export interface UserBinding {
    current(): string | null;
    /** Returns false (and tells nobody) when `next` is the user already bound. */
    set(next: string | null): boolean;
    onChange(listener: (next: string | null, previous: string | null) => void): () => void;
}
export declare function createUserBinding(initial?: string | null): UserBinding;
/**
 * Runs the lifecycle hooks of the host only while a person is bound: another user gets a fresh session, and no user (logout) stops every hook
 * (INB-18.6).
 */
export declare function bindSessionToUser(binding: UserBinding, session: Session): () => void;
