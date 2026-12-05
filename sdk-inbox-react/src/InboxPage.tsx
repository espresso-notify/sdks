import { useId } from 'react'
import type { ReactElement } from 'react'
import type { InboxMessage } from '@espresso-notify/core/inbox'
import { InboxList } from './InboxList'
import { InboxTabs } from './InboxTabs'
import { useInbox } from './provider'
import { SlotsProvider, pickSlots, useSlots } from './slots'
import type { InboxSlots } from './slots'
import { useInboxTabs } from './tabs'
import { UndoHost } from './undo'
import { InboxRoot, useInboxUi } from './ui'

export interface InboxPageProps extends InboxSlots {
  /** The app owns the navigation when a row is activated: `click` is still sent, no link is opened. */
  onAction?: (message: InboxMessage) => void
  /** The level of the title (default 1; use 2 when the page has its own title). */
  headingLevel?: 1 | 2 | 3
  /** Replaces the title text. */
  title?: string
  /** False takes the bar of bulk actions and the selection mode off (default true). */
  bulkActions?: boolean
  className?: string
}

/** The full inbox page: title, tabs, the bar of bulk actions and the list with its states. It renders nothing when the inbox is off for the project. */
export function InboxPage(props: InboxPageProps): ReactElement | null {
  const { headingLevel = 1, bulkActions = true } = props
  const inbox = useInbox()
  const { translator: tr } = useInboxUi()
  const tabs = useInboxTabs()
  const titleId = useId()
  const bodyId = useId()
  const own = pickSlots(props)
  const outer = useSlots()
  const headerSlot = own.renderHeader || outer.renderHeader
  if (inbox.unavailable) return null

  const title = props.title || tr.t('panel.title')
  const items = (inbox.feeds[tabs.feedId] && inbox.feeds[tabs.feedId].items) || []
  const Heading = `h${headingLevel}` as 'h1'
  const markAllRead = (): void => {
    if (inbox.client && items.length) inbox.client.markAllRead(tabs.bulkFilter).catch(() => undefined)
  }

  return (
    <InboxRoot as="section" className={['esp-inbox-page', props.className].filter(Boolean).join(' ')} aria-labelledby={headerSlot ? undefined : titleId} aria-label={headerSlot ? title : undefined}>
      <SlotsProvider slots={own}>
        <UndoHost>
          {headerSlot ? (
            headerSlot({ title, unseen: inbox.unseen, unread: inbox.unread, canMarkAllRead: items.length > 0, markAllRead })
          ) : (
            <div className="esp-inbox-page-header">
              <Heading id={titleId} className="esp-inbox-page-title">
                {title}
              </Heading>
            </div>
          )}
          {inbox.identified ? <InboxTabs tabs={tabs.tabs} value={tabs.selected} onChange={tabs.select} controls={bodyId} /> : null}
          <div id={bodyId} role={tabs.show ? 'tabpanel' : undefined} aria-labelledby={tabs.show ? `esp-inbox-tab-${tabs.selected}` : undefined}>
            <InboxList
              feed={tabs.feedId}
              filter={tabs.filter}
              tab={tabs.show ? tabs.tabs.find((t) => t.id === tabs.selected) : null}
              bulkFilter={tabs.bulkFilter}
              bulkActions={bulkActions && inbox.identified}
              onAction={props.onAction}
            />
          </div>
        </UndoHost>
      </SlotsProvider>
    </InboxRoot>
  )
}
