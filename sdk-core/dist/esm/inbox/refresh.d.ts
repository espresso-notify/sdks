import type { Ports } from '../ports';
import type { TransportHandlers } from '../transport';
import type { Feeds } from './feeds';
import type { InboxStore } from './store';
export interface Refresh extends TransportHandlers {
    /** The whole refresh now, with no throttle: the first page of every feed, the summary and the counts of the tabs. Rejects with the first error. */
    all(): Promise<void>;
    /** The code that stopped the hints, or null. */
    blocked(): string | null;
    /** Another tab refreshed and told us. */
    markFresh(at: number): void;
}
export declare function createRefresh(deps: {
    ports: Pick<Ports, 'now'>;
    store: InboxStore;
    feeds: Feeds;
    isVisible(): boolean;
    /** Only the leader tab refreshes for a hint; the others hear it by the channel. */
    isLeader(): boolean;
    alive(): () => boolean;
    /** Runs after a refresh succeeded: the cache is written and the other tabs are told. */
    onFresh?(): void;
}): Refresh;
