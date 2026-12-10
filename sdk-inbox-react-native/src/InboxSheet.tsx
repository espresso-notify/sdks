import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { AccessibilityInfo, Animated, Modal, PanResponder, Pressable, StyleSheet, Text, View, findNodeHandle, useWindowDimensions } from 'react-native'
import type { InboxMessage } from '@espresso-notify/core/inbox'
import { InboxList } from './InboxList'
import { InboxTabs } from './InboxTabs'
import { useKeyboardHeight } from './keyboard'
import { MIN_TARGET } from './primitives'
import { useInbox } from './provider'
import { SlotsProvider, pickSlots, useSlots } from './slots'
import type { InboxSlots } from './slots'
import { useInboxTabs } from './tabs'
import { UndoHost } from './undo'
import { useInboxUi } from './ui'

/** The sheet is this share of the height of the window (INB-22.3). */
export const SHEET_HEIGHT = 0.9
/** A drag down past this share of the height of the sheet closes it. */
export const SHEET_CLOSE_DRAG = 0.3
/** On a tablet the sheet is at most this wide, centered (INB-22.9). */
export const SHEET_MAX_WIDTH = 640
const SLIDE_MS = 220

export interface InboxSheetProps extends InboxSlots {
  open: boolean
  onClose: () => void
  /** The feed whose messages are marked seen when the sheet opens. Default: the feed of the selected tab. */
  feed?: string
  /** The app owns the navigation when a row is activated: `click` is still sent, no link is opened. */
  onAction?: (message: InboxMessage) => void
  /** What the sheet shows under its header. Absent: the tabs and the list of the inbox. */
  children?: ReactNode
  testID?: string
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: '#000000', opacity: 0.45 },
  sheet: { alignSelf: 'center', borderTopStartRadius: 16, borderTopEndRadius: 16, overflow: 'hidden' },
  grab: { alignItems: 'center', justifyContent: 'center', minHeight: 24 },
  handle: { width: 40, height: 5, borderRadius: 3 },
  // The header wraps and the title has no zero basis: at a 200% font scale the long action text took the whole row, the title shrank to nothing and the
  // close button fell off the edge (found on a device). Now the title and the actions drop to the next line instead.
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', minHeight: MIN_TARGET, paddingHorizontal: 8, paddingStart: 16 },
  title: { flexGrow: 1, flexShrink: 0, maxWidth: '100%', fontWeight: '700' },
  action: { minHeight: MIN_TARGET, minWidth: MIN_TARGET, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1 },
})

/**
 * The inbox as a bottom sheet over a `Modal` (INB-22.3): 90% of the window, closed by a drag past 30% of its height, by the back action of the system
 * and by the backdrop. It respects the safe area, rises above the keyboard, stays under 640 dp wide on a tablet, and marks the messages in view as
 * seen, in one request, when it opens.
 */
export function InboxSheet(props: InboxSheetProps): ReactElement | null {
  const { open, onClose } = props
  const inbox = useInbox()
  const { client, identified, unavailable, feeds } = inbox
  const { theme, translator: tr, direction, insets } = useInboxUi()
  const window = useWindowDimensions()
  const keyboard = useKeyboardHeight()
  const [mounted, setMounted] = useState(open)
  const y = useRef(new Animated.Value(window.height)).current
  const titleRef = useRef<Text>(null)

  const available = Math.max(0, window.height - keyboard - insets.top)
  const height = Math.round(Math.min(window.height * SHEET_HEIGHT, available))
  const width = Math.min(window.width, SHEET_MAX_WIDTH)
  const live = useRef({ height, onClose })
  live.current = { height, onClose }

  // Slide in when it opens, slide out and unmount when it closes.
  useEffect(() => {
    if (open) {
      setMounted(true)
      y.setValue(live.current.height)
      Animated.timing(y, { toValue: 0, duration: SLIDE_MS, useNativeDriver: true }).start()
      return undefined
    }
    Animated.timing(y, { toValue: live.current.height, duration: SLIDE_MS, useNativeDriver: true }).start(({ finished }) => finished && setMounted(false))
    return undefined
  }, [open, y])

  // A screen reader lands on the title when the sheet opens.
  useEffect(() => {
    if (!open || !mounted) return undefined
    const timer = setTimeout(() => {
      const node = titleRef.current ? findNodeHandle(titleRef.current) : null
      if (node) AccessibilityInfo.setAccessibilityFocus(node)
    }, 50)
    return () => clearTimeout(timer)
  }, [open, mounted])

  // The messages in view are marked seen, once each, in one request (the core also coalesces what is asked within 250 ms).
  const sent = useRef<Set<string>>(new Set())
  const tabState = useInboxTabs()
  const own = pickSlots(props)
  const fromContext = useSlots().renderHeader
  const headerSlot = own.renderHeader || fromContext
  const feed = props.feed || tabState.feedId
  const items = feeds[feed] ? feeds[feed].items : undefined
  useEffect(() => {
    if (!open) {
      sent.current = new Set()
      return
    }
    if (!client || !identified || unavailable || !items) return
    const fresh = items.filter((m) => !m.seen && !sent.current.has(m.id)).map((m) => m.id)
    if (fresh.length === 0) return
    fresh.forEach((id) => sent.current.add(id))
    client.markSeen(fresh).catch(() => undefined)
  }, [open, client, identified, unavailable, items])

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, g) => g.dy > 4 && g.dy > Math.abs(g.dx),
        onPanResponderMove: (_, g) => y.setValue(Math.max(0, g.dy)),
        onPanResponderRelease: (_, g) => {
          const { height: h, onClose: close } = live.current
          if (g.dy > h * SHEET_CLOSE_DRAG) close()
          else Animated.spring(y, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start()
        },
        onPanResponderTerminate: () => Animated.spring(y, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start(),
      }),
    [y],
  )

  if (unavailable) return null
  if (!mounted && !open) return null

  const markable = Boolean(items && items.length > 0)
  const markAll = (): void => {
    if (client && markable) client.markAllRead(tabState.bulkFilter).catch(() => undefined)
  }
  return (
    <Modal transparent visible={mounted || open} animationType="none" statusBarTranslucent onRequestClose={onClose} supportedOrientations={['portrait', 'landscape', 'portrait-upside-down', 'landscape-left', 'landscape-right']}>
      <View testID={props.testID || 'esp-inbox-sheet-root'} style={[styles.root, { direction }]}>
        <Pressable testID="esp-inbox-sheet-backdrop" accessibilityRole="button" accessibilityLabel={tr.t('panel.close')} onPress={onClose} style={styles.backdrop} />
        <Animated.View
          testID="esp-inbox-sheet"
          accessibilityViewIsModal
          style={[styles.sheet, { height, width, backgroundColor: theme.bg, marginBottom: keyboard, paddingBottom: keyboard > 0 ? 0 : insets.bottom, paddingStart: insets.left, paddingEnd: insets.right, transform: [{ translateY: y }] }]}
        >
          <View testID="esp-inbox-sheet-grab" accessible={false} style={styles.grab} {...pan.panHandlers}>
            <View style={[styles.handle, { backgroundColor: theme.border }]} />
          </View>
          {headerSlot ? (
            <View {...pan.panHandlers}>{headerSlot({ title: tr.t('panel.title'), unseen: inbox.unseen, unread: inbox.unread, canMarkAllRead: markable, markAllRead: markAll, close: onClose })}</View>
          ) : (
            <View testID="esp-inbox-sheet-header" style={styles.header} {...pan.panHandlers}>
              <Text ref={titleRef} accessibilityRole="header" style={[styles.title, { color: theme.text, fontSize: theme['font-size'] + 4 }]}>
                {tr.t('panel.title')}
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel={tr.t('header.markAllRead')} accessibilityState={{ disabled: !markable }} onPress={markAll} style={styles.action}>
                <Text style={{ color: markable ? theme.primary : theme['text-muted'], fontSize: theme['font-size'], fontWeight: '600' }}>{tr.t('header.markAllRead')}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={tr.t('panel.close')} onPress={onClose} style={styles.action}>
                <Text accessible={false} style={{ color: theme.text, fontSize: theme['font-size'] + 6 }}>{'✕'}</Text>
              </Pressable>
            </View>
          )}
          <View style={styles.body}>
            <SlotsProvider slots={own}>
            <UndoHost>
              {props.children ?? (
                <View style={styles.body}>
                  {identified ? <InboxTabs tabs={tabState.tabs} value={tabState.selected} onChange={tabState.select} /> : null}
                  <InboxList feed={tabState.feedId} filter={tabState.filter} tab={tabState.show ? tabState.tabs.find((t) => t.id === tabState.selected) : null} bulkFilter={tabState.bulkFilter} onAction={props.onAction} />
                </View>
              )}
            </UndoHost>
            </SlotsProvider>
          </View>
        </Animated.View>
      </View>
    </Modal>
  )
}
