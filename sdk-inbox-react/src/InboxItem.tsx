import { useCallback, useState } from 'react'
import type { MouseEvent, ReactElement } from 'react'
import type { InboxMessage } from '@espresso-notify/core/inbox'
import { ActionMenu } from './ActionMenu'
import { openMessage } from './open'
import { useInbox } from './provider'
import { safeImage, safeLink } from './safeUrl'
import { useUndo } from './undo'
import { useInboxUi } from './ui'

export interface InboxItemProps {
  message: InboxMessage
  /**
   * The app owns what happens when a row is activated: the UI still sends `click`, but opens no link (INB-21.6). Falls back to the `onAction`
   * of the provider.
   */
  onAction?: (message: InboxMessage) => void
  /** In selection mode: the row shows a checkbox and activating it toggles the selection instead of opening the message. */
  selection?: { selected: boolean; onToggle: () => void }
  /** Place in the list, for a screen reader when the rows in view are only part of the list. */
  position?: { index: number; size: number }
  /** Renders a `div` instead of a `li`, to be placed inside a row of your own (`renderDefault` of the item slot). */
  bare?: boolean
}

function SeverityMark(props: { severity: InboxMessage['severity'] }): ReactElement | null {
  const { severity } = props
  if (severity === 'none') return null
  return (
    <svg className={`esp-inbox-severity esp-inbox-severity-${severity}`} width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" focusable="false">
      {severity === 'high' ? <path d="M7 1.5 13 12.5H1z" fill="currentColor" /> : severity === 'medium' ? <rect x="2" y="2" width="10" height="10" rx="2" fill="currentColor" /> : <circle cx="7" cy="7" r="5" fill="currentColor" />}
    </svg>
  )
}

/** One message of the inbox: unread dot, severity, image, title, body, time and the actions menu. Place it in a `<ul>`. */
export function InboxItem(props: InboxItemProps): ReactElement {
  const { message } = props
  const { client } = useInbox()
  const ui = useInboxUi()
  const tr = ui.translator
  const undo = useUndo()
  const [imageFailed, setImageFailed] = useState(false)
  const onAction = props.onAction || ui.onAction

  const selection = props.selection
  const link = onAction || selection ? null : safeLink(message.webUrl)
  const image = imageFailed ? null : safeImage(message.imageUrl)
  const state = message.archived ? 'archived' : message.read ? 'read' : 'unread'

  const activate = useCallback(
    (event: MouseEvent<HTMLElement>) => {
      if (selection) {
        event.preventDefault()
        selection.onToggle()
        return
      }
      // The app owns the navigation, or the message has no link that is safe to open: `click` is sent and nothing else happens.
      if (onAction || !link) {
        event.preventDefault()
        openMessage({ client, message, onAction })
        return
      }
      // A click with a modifier, or a middle click, keeps its meaning (a new tab): the browser follows the link and the request is already sent.
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        if (client) client.click(message.id).catch(() => undefined)
        return
      }
      event.preventDefault()
      openMessage({ client, message, navigate: ui.navigate })
    },
    [client, message, onAction, link, ui, selection],
  )

  const run = (kind: 'read' | 'archive' | 'delete'): void => {
    if (!client) return
    const id = message.id
    let job: Promise<void>
    if (kind === 'read') job = message.read ? client.markUnread(id) : client.markRead(id)
    else if (kind === 'archive') {
      job = message.archived ? client.unarchive(id) : client.archive(id)
      if (!message.archived) undo.archived([id])
    } else job = client.remove(id)
    job.catch(() => undefined)
  }

  const content = (
    <>
      {state === 'unread' ? <span className="esp-inbox-dot" aria-hidden="true" /> : null}
      <span className="esp-inbox-item-text">
        <span className="esp-inbox-vh">{`${tr.t(state === 'unread' ? 'item.unread' : state === 'archived' ? 'item.archived' : 'item.read')}. `}</span>
        {message.severity !== 'none' ? <span className="esp-inbox-vh">{`${tr.t(`item.severity.${message.severity}` as 'item.severity.low')}. `}</span> : null}
        <span className="esp-inbox-item-title">
          <SeverityMark severity={message.severity} />
          <span className="esp-inbox-item-title-text">{message.title}</span>
        </span>
        {message.body ? <span className="esp-inbox-item-body">{message.body}</span> : null}
        <time className="esp-inbox-item-time" dateTime={message.createdAt} title={tr.dateTime(message.createdAt)} suppressHydrationWarning>
          {tr.time(message.createdAt)}
        </time>
      </span>
      {image ? <img className="esp-inbox-item-image" src={image} alt="" loading="lazy" decoding="async" onError={() => setImageFailed(true)} /> : null}
    </>
  )

  const Row = props.bare ? 'div' : 'li'
  return (
    <Row
      className="esp-inbox-item"
      data-state={state}
      data-severity={message.severity}
      data-id={message.id}
      data-selected={selection ? String(selection.selected) : undefined}
      aria-posinset={props.position ? props.position.index + 1 : undefined}
      aria-setsize={props.position ? props.position.size : undefined}
    >
      {selection ? (
        <label className="esp-inbox-check">
          <input type="checkbox" checked={selection.selected} onChange={selection.onToggle} aria-label={`${tr.t('item.select')}: ${message.title}`} />
        </label>
      ) : null}
      {link ? (
        <a className="esp-inbox-item-main" href={link} onClick={activate}>
          {content}
        </a>
      ) : (
        <button type="button" className="esp-inbox-item-main" onClick={activate}>
          {content}
        </button>
      )}
      <ActionMenu
        label={tr.t('item.menu')}
        actions={[
          { key: 'read', label: tr.t(message.read ? 'item.menu.markUnread' : 'item.menu.markRead'), onSelect: () => run('read') },
          { key: 'archive', label: tr.t(message.archived ? 'item.menu.unarchive' : 'item.menu.archive'), onSelect: () => run('archive') },
          { key: 'delete', label: tr.t('item.menu.delete'), danger: true, onSelect: () => run('delete') },
        ]}
      />
    </Row>
  )
}
