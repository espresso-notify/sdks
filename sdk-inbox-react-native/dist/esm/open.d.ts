import type { InboxMessage } from '@espresso-notify/core/inbox';
import type { InboxClientLike } from './types';
/**
 * What activating a message does (INB-22.6): `click` is sent; then, if the app registered `onAction`, the app takes over and no link is opened;
 * otherwise the `web_url` is opened through the linking of the app, only when it is a safe link (`http`, `https`, `mailto`, `tel`).
 */
export declare function openMessage(options: {
    client: InboxClientLike | null;
    message: InboxMessage;
    onAction?: (message: InboxMessage) => void;
}): void;
