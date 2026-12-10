import { Linking } from 'react-native'
import type { InboxMessage } from '@espresso-notify/core/inbox'
import type { InboxClientLike } from './types'
import { safeLink } from './safeUrl'

/**
 * What activating a message does (INB-22.6): `click` is sent; then, if the app registered `onAction`, the app takes over and no link is opened;
 * otherwise the `web_url` is opened through the linking of the app, only when it is a safe link (`http`, `https`, `mailto`, `tel`).
 */
export function openMessage(options: { client: InboxClientLike | null; message: InboxMessage; onAction?: (message: InboxMessage) => void }): void {
  const { client, message, onAction } = options
  if (client) client.click(message.id).catch(() => undefined)
  if (onAction) {
    onAction(message)
    return
  }
  const link = safeLink(message.webUrl)
  if (link) Linking.openURL(link).catch(() => undefined)
}
