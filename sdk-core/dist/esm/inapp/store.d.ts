import type { Ports } from '../ports';
import { StorageAdapter } from '../storage';
import type { Bundle, BundleItem, GrantItem, InAppDocument, Priority } from './types';
/**
 * How the host fetches the resources of a message. The web SDK reads them with `fetch` (and keeps images as `data:` URIs, the only form the
 * sandbox allows); React Native does the same. The core never touches the network for a resource by itself.
 */
export interface ResourceLoader {
    loadText(url: string): Promise<{
        text: string;
        bytes: number;
    }>;
    /** The image as a `data:` URI. The core hashes those bytes itself and compares them with the hash in the file name; nothing the loader reports about the hash is read. */
    loadImage(url: string): Promise<{
        data: string;
        bytes: number;
    }>;
}
export declare const ANON_PARTITION = "anon";
export interface CachedBundle {
    etag: string | null;
    bundle: Bundle;
    savedAt: number;
}
export interface PrefetchReport {
    /** Resources stored by this sync. */
    downloaded: number;
    /** Bytes stored by this sync (never above the budget). */
    bytes: number;
    /** Campaign ids whose resources are not all ready after this sync, with the cause. */
    incomplete: Array<{
        id: string;
        reason: 'download_failed' | 'hash_mismatch' | 'hash_missing' | 'budget';
    }>;
}
export interface InAppStoreOptions {
    ports: Ports;
    loader: ResourceLoader;
    /** The public key of the project; it only names the cache (hashed), so two projects never share a cache. */
    projectKey: string;
    storage?: StorageAdapter;
    concurrency?: number;
    budgetBytes?: number;
}
export interface InAppStore {
    /** Reads the index of the cache. Call once before anything else. */
    init(): Promise<void>;
    /** The partition of a person: `anon` for none. The id is hashed, so no external id sits in a storage key. */
    partitionOf(externalId: string | null): string;
    /** A storage adapter whose keys belong to `partition` and are erased with it (queued events, local state of the person). */
    scoped(partition: string): StorageAdapter;
    /** The cached bundle of a partition with the documents whose hash does not match already discarded (IAM-12.4). */
    restore(partition: string): Promise<CachedBundle | null>;
    /** Keeps the bundle, then drops every resource that no listed campaign or grant needs any more (IAM-12.4). */
    saveBundle(partition: string, etag: string | null, bundle: Bundle): Promise<void>;
    /** Downloads the resources of `items` (already ordered by priority) within the limits. */
    prefetch(items: BundleItem[]): Promise<PrefetchReport>;
    /** The document of an item when its text is cached and its hash matches `content_hash`; null otherwise. */
    getDocument(item: BundleItem): Promise<InAppDocument | null>;
    getImage(url: string): Promise<string | null>;
    /** Document and every image are in the cache (a control assignment has none and is always ready). */
    isReady(item: BundleItem): Promise<boolean>;
    /** logout and identify(null): erases the bundle, the state, the grants and the queued events of that person; the anonymous cache stays. */
    eraseUser(externalId: string): Promise<void>;
    /**
     * A change of project key or a switch of person: erases every person's partition but the one of `keepExternalId`, keeps the anonymous one.
     * It also finds what an earlier page or run left in the storage.
     */
    eraseUsers(keepExternalId?: string): Promise<void>;
    /** Erases the whole cache of the project (forget the device). */
    eraseAll(): Promise<void>;
}
/** Orders items by priority, then by the newest published version first. */
export declare function sortByPriority<T extends {
    priority: Priority;
    version: number;
}>(items: T[]): T[];
export declare function bundleItems(bundle: Bundle): Array<BundleItem | GrantItem>;
export declare function createInAppStore(opts: InAppStoreOptions): InAppStore;
