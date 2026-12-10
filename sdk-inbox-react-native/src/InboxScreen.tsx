import type { ReactElement } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import type { StyleProp, ViewStyle } from 'react-native'
import type { InboxMessage } from '@espresso-notify/core/inbox'
import { InboxList } from './InboxList'
import { InboxTabs } from './InboxTabs'
import { useInbox } from './provider'
import { SlotsProvider, pickSlots, useSlots } from './slots'
import type { InboxSlots } from './slots'
import { useInboxTabs } from './tabs'
import { UndoHost } from './undo'
import { InboxRoot, useInboxUi } from './ui'

/** On a tablet the list is at most this wide, centered (INB-22.9). */
export const SCREEN_MAX_WIDTH = 720

export interface InboxScreenProps extends InboxSlots {
  /** The app owns the navigation when a row is activated: `click` is still sent, no link is opened. */
  onAction?: (message: InboxMessage) => void
  /** Replaces the title text. */
  title?: string
  /** False takes the title off, for a screen that has its own header (a navigation bar). Default true. */
  showTitle?: boolean
  /** False takes the bar of bulk actions and the selection mode off. Default true. */
  bulkActions?: boolean
  /** False when the screen already sits inside the safe area of the app. Default true: the screen keeps clear of the insets itself. */
  safeArea?: boolean
  style?: StyleProp<ViewStyle>
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  column: { flex: 1, width: '100%', maxWidth: SCREEN_MAX_WIDTH, alignSelf: 'center' },
  title: { fontWeight: '700', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
})

/** The full inbox screen: title, tabs, the bar of bulk actions and the list with its states. It renders nothing when the inbox is off for the project. */
export function InboxScreen(props: InboxScreenProps): ReactElement | null {
  const { showTitle = true, bulkActions = true, safeArea = true } = props
  const inbox = useInbox()
  const { translator: tr, theme, insets } = useInboxUi()
  const tabs = useInboxTabs()
  const own = pickSlots(props)
  const fromContext = useSlots().renderHeader
  const headerSlot = own.renderHeader || fromContext
  if (inbox.unavailable) return null
  const title = props.title || tr.t('panel.title')
  const items = (inbox.feeds[tabs.feedId] && inbox.feeds[tabs.feedId].items) || []
  const markAllRead = (): void => {
    if (inbox.client && items.length) inbox.client.markAllRead(tabs.bulkFilter).catch(() => undefined)
  }
  const pad = safeArea ? { paddingTop: insets.top, paddingBottom: insets.bottom, paddingStart: insets.left, paddingEnd: insets.right } : null
  return (
    <InboxRoot testID="esp-inbox-screen" style={[styles.root, pad, props.style]}>
      <SlotsProvider slots={own}>
      <UndoHost>
        <View testID="esp-inbox-column" style={styles.column}>
          {headerSlot ? (
            headerSlot({ title, unseen: inbox.unseen, unread: inbox.unread, canMarkAllRead: items.length > 0, markAllRead })
          ) : showTitle ? (
            <Text accessibilityRole="header" style={[styles.title, { color: theme.text, fontSize: theme['font-size'] + 7 }]}>
              {title}
            </Text>
          ) : null}
          {inbox.identified ? <InboxTabs tabs={tabs.tabs} value={tabs.selected} onChange={tabs.select} /> : null}
          <InboxList
            feed={tabs.feedId}
            filter={tabs.filter}
            tab={tabs.show ? tabs.tabs.find((t) => t.id === tabs.selected) : null}
            bulkFilter={tabs.bulkFilter}
            bulkActions={bulkActions && inbox.identified}
            onAction={props.onAction}
          />
        </View>
      </UndoHost>
      </SlotsProvider>
    </InboxRoot>
  )
}
