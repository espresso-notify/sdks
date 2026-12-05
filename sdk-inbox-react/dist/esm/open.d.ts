import type { InboxMessage } from '@espresso-notify/core/inbox';
import type { InboxClientLike } from './types';
/** How long the page waits for the `click` request before it leaves for the link of the message. */
export declare const CLICK_WAIT_MS = 800;
/**
 * What activating a message does (INB-21.6): `click` is sent; then, if the app registered `onAction`, the app takes over and no link is opened;
 * otherwise the `web_url` opens in the same tab, only when it is a safe link. The page waits a moment for the request before it leaves.
 */
export declare function openMessage(options: {
    client: InboxClientLike | null;
    message: InboxMessage;
    onAction?: (message: InboxMessage) => void;
    navigate?: (url: string) => void;
}): void;
