import { Http } from '../http';
import type { Ports } from '../ports';
import { Entry, EntryQueue, BulkAction, IdAction } from './queue';
import { InboxStore } from './store';
import { InboxBulkFilter, InboxError } from './types';
export declare const COALESCE_MS = 250;
export declare const MAX_IDS = 100;
type Outcome = 'ok' | 'queued' | InboxError;
export interface Actions {
    ids(action: IdAction, ids: string | string[]): Promise<void>;
    /** Resolves with the ids an archive action archived (the API's list, else the ones the screen archived); `[]` for the other bulk actions. */
    bulk(action: BulkAction, filter?: InboxBulkFilter, confirm?: boolean): Promise<string[]>;
    /** The queue's sender: one request for one entry. */
    send(entry: Entry): Promise<void>;
    /** Applies what another tab did, with no request. */
    applyRemote(entry: Entry): void;
    /** Sends what is waiting in the 250 ms window now. */
    flush(): void;
    /** Forgets the window and the entries in flight (the user went away). */
    stop(): void;
}
export declare function createActions(deps: {
    http: Http;
    store: InboxStore;
    ports: Ports;
    queue(): EntryQueue;
    /** Called after a request is settled, so the host can write the cache and tell the other tabs. */
    onSettled?(entry: Entry, outcome: Outcome): void;
    /** Called when an entry goes to the queue, so the host can tell the other tabs. */
    onEntry?(entry: Entry): void;
    /** Called after a bulk action or a missing message: the numbers are the server's to say. */
    reconcile?(): void;
}): Actions;
export {};
