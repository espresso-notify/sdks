import { useEffect, useRef } from 'react'
import type { ReactElement } from 'react'
import { AccessibilityInfo, Pressable, StyleSheet, View } from 'react-native'
import type { StyleProp, ViewStyle } from 'react-native'
import { Badge, BADGE_MAX, MIN_TARGET } from './primitives'
import { useInbox } from './provider'
import { useSlots } from './slots'
import type { InboxSlots } from './slots'
import { useInboxUi } from './ui'

export { BADGE_MAX } from './primitives'
/** The screen reader says "new notification" at most once in this time. */
export const ANNOUNCE_EVERY_MS = 5000
/** The most the badge text on the bell scales with the system font; past it the badge would cover the bell (the sheet and the rows keep scaling to 200%). */
const BADGE_FONT_CAP = 1.5

export interface InboxBellProps extends Pick<InboxSlots, 'renderBell'> {
  /** Called when the bell is pressed (open the sheet here, or navigate to the inbox screen of the app). */
  onPress?: () => void
  /** False renders no badge and no count in the name. Default true. */
  showBadge?: boolean
  /** With nobody identified the bell is hidden (`hide`, the default) or shown and inert (`inert`). */
  whenUnidentified?: 'hide' | 'inert'
  /** The state of the sheet the bell opens, for the accessibility state. */
  expanded?: boolean
  /** Shows the badge as zero without waiting for the snapshot (the sheet is open and the messages are being marked seen). */
  zeroBadge?: boolean
  style?: StyleProp<ViewStyle>
  testID?: string
}

const styles = StyleSheet.create({
  button: { minWidth: MIN_TARGET, minHeight: MIN_TARGET, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 22, height: 22, alignItems: 'center', justifyContent: 'flex-end' },
  dome: { width: 14, height: 13, borderTopStartRadius: 7, borderTopEndRadius: 7 },
  rim: { width: 20, height: 3, borderRadius: 1.5 },
  clapper: { width: 6, height: 3, borderBottomStartRadius: 3, borderBottomEndRadius: 3, marginTop: 1 },
  // The badge sits on the top end corner, past the edge of the button, so a large number grows up and out and the bell glyph stays visible; its text scales
  // up to 1.5x only. It sits in a roomy, touch-transparent holder instead of being absolute itself: an absolute child is measured against the 44 dp button, so at a
  // 200% font scale the digits wrapped one per line. The holder is wide, the badge inside keeps its own minimum size and grows with the number.
  badgeHolder: { position: 'absolute', top: -10, end: -10, width: 160, alignItems: 'flex-end' },
})

function BellIcon(props: { color: string }): ReactElement {
  return (
    <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.icon}>
      <View style={[styles.dome, { backgroundColor: props.color }]} />
      <View style={[styles.rim, { backgroundColor: props.color }]} />
      <View style={[styles.clapper, { backgroundColor: props.color }]} />
    </View>
  )
}

/** Tells a screen reader about new messages, politely and not more than once every 5 seconds. */
function useAnnouncement(count: number, known: boolean): void {
  const { translator: tr } = useInboxUi()
  const last = useRef<{ count: number; at: number; pending: number; timer: ReturnType<typeof setTimeout> | null; started: boolean }>({ count: 0, at: 0, pending: 0, timer: null, started: false })

  useEffect(() => {
    const s = last.current
    if (!known) return
    if (!s.started) {
      // The first number is what was already there, not news.
      s.started = true
      s.count = count
      return
    }
    const gained = count - s.count
    s.count = count
    if (gained <= 0) return
    s.pending += gained
    const say = (): void => {
      s.timer = null
      s.at = Date.now()
      const n = s.pending
      s.pending = 0
      AccessibilityInfo.announceForAccessibility(tr.t('live.newMessage', n))
    }
    if (s.timer) return
    const wait = Math.max(0, s.at + ANNOUNCE_EVERY_MS - Date.now())
    if (wait === 0) say()
    else s.timer = setTimeout(say, wait)
  }, [count, known, tr])

  useEffect(
    () => () => {
      if (last.current.timer) clearTimeout(last.current.timer)
    },
    [],
  )
}

/**
 * The bell: a 44 dp button with the badge (unseen or unread, by the setting, `99+` above 99) and the name "Notifications, 3 unseen". It renders nothing when
 * the inbox is unavailable, and by default nothing when nobody is identified.
 */
export function InboxBell(props: InboxBellProps): ReactElement | null {
  const { showBadge = true, whenUnidentified = 'hide', zeroBadge = false } = props
  const inbox = useInbox()
  const { translator: tr, theme } = useInboxUi()
  const mode = inbox.badgeMode

  // The number is known once a refresh has succeeded or the cache has one; while it is being fetched the bell shows no badge and says no "0".
  const known = inbox.status === 'ready' || inbox.badge > 0 || Object.values(inbox.feeds).some((f) => f.stale)
  const count = zeroBadge ? 0 : inbox.badge
  useAnnouncement(inbox.unseen, known && inbox.identified)
  const fromContext = useSlots().renderBell
  const slot = props.renderBell || fromContext

  if (inbox.unavailable) return null
  if (!inbox.identified && whenUnidentified === 'hide') return null
  const inert = !inbox.identified
  const counted = showBadge && known && !inert
  const over = counted && count > BADGE_MAX
  const label = !counted ? tr.t('bell.label') : over ? tr.t(mode === 'unread' ? 'bell.label.unread.over' : 'bell.label.unseen.over', BADGE_MAX) : tr.t(mode === 'unread' ? 'bell.label.unread' : 'bell.label.unseen', count)

  if (slot) return <>{slot({ count, known: counted, showBadge, label, expanded: Boolean(props.expanded), inert, onPress: () => !inert && props.onPress && props.onPress() })}</>

  return (
    <Pressable
      testID={props.testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inert, expanded: props.expanded }}
      disabled={inert}
      onPress={props.onPress}
      hitSlop={4}
      style={[styles.button, props.style]}
    >
      <BellIcon color={theme.text} />
      {counted && count > 0 ? (
        <View pointerEvents="none" testID="esp-inbox-bell-badge-holder" style={styles.badgeHolder}>
          <Badge testID="esp-inbox-bell-badge" count={count} maxFontSizeMultiplier={BADGE_FONT_CAP} />
        </View>
      ) : null}
    </Pressable>
  )
}
