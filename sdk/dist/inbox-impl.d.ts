import type { InboxApi, InboxEnv, NativeInboxOptions } from './inbox';
/** Erases the stored inbox of every person but `keep`, with or without a client. */
export declare function eraseStored(storage: InboxEnv['asyncStorage'] extends () => infer S ? S : never, projectKey: string, keep?: string | null): Promise<void>;
export declare function createInboxImpl(options: NativeInboxOptions): InboxApi;
