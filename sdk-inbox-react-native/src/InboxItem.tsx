import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import { Animated, Image, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native'
import type { LayoutChangeEvent } from 'react-native'
import type { InboxMessage } from '@espresso-notify/core/inbox'
import { openMessage } from './open'
import { MIN_TARGET, UnreadDot } from './primitives'
import { useInbox } from './provider'
import { safeImage } from './safeUrl'
import { useUndo } from './undo'
import { useInboxUi } from './ui'

/** The swipe is let go for good at this share of the width of the row (INB-22.8). */
export const SWIPE_RELEASE = 0.5
/** A drag counts as a swipe once it is this far sideways and clearly more sideways than vertical. */
export const SWIPE_START_PX = 12

export interface InboxItemProps {
  message: InboxMessage
  /** The app owns what happens when a row is activated: the UI still sends `click`, but opens no link (INB-22.6). Falls back to the `onAction` of the provider. */
  onAction?: (message: InboxMessage) => void
  /** In selection mode: the row shows a checkbox and activating it toggles the selection instead of opening the message. */
  selection?: { selected: boolean; onToggle: () => void }
  /** Turns the swipe off (the list does it while it selects). Default on. */
  swipe?: boolean
}

type ActionName = 'archive' | 'markRead' | 'delete'

const styles = StyleSheet.create({
  frame: { overflow: 'hidden' },
  reveal: { ...StyleSheet.absoluteFillObject, justifyContent: 'center', paddingHorizontal: 20 },
  row: { flexDirection: 'row', alignItems: 'flex-start', minHeight: MIN_TARGET, paddingVertical: 12, paddingHorizontal: 16, borderBottomWidth: StyleSheet.hairlineWidth },
  gutter: { width: 22, paddingTop: 6, alignItems: 'center' },
  text: { flex: 1, flexShrink: 1 },
  titleLine: { flexDirection: 'row', alignItems: 'center' },
  title: { flexShrink: 1, fontWeight: '600' },
  body: { marginTop: 2 },
  time: { marginTop: 4, fontSize: 12 },
  image: { width: 56, height: 56, borderRadius: 8, marginStart: 12 },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginEnd: 12, marginTop: 2 },
  mark: { width: 14, height: 14, marginEnd: 6 },
  triangle: { width: 0, height: 0, borderStartWidth: 7, borderEndWidth: 7, borderBottomWidth: 12, borderStartColor: 'transparent', borderEndColor: 'transparent' },
})

function SeverityMark(props: { severity: InboxMessage['severity']; color: string }): ReactElement | null {
  const { severity, color } = props
  if (severity === 'none') return null
  // Three shapes, so the level does not depend on color alone: circle, rounded square, triangle.
  const shape = severity === 'high' ? [styles.triangle, { borderBottomColor: color }] : severity === 'medium' ? { width: 12, height: 12, borderRadius: 3, backgroundColor: color } : { width: 12, height: 12, borderRadius: 6, backgroundColor: color }
  return (
    <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.mark}>
      <View style={shape} />
    </View>
  )
}

/** One message of the inbox: unread dot, severity, image, title, body and time, with swipe to archive and the same actions for a screen reader. */
export function InboxItem(props: InboxItemProps): ReactElement {
  const { message, selection } = props
  const { client } = useInbox()
  const ui = useInboxUi()
  const { theme, translator: tr, direction } = ui
  const undo = useUndo()
  const [imageFailed, setImageFailed] = useState(false)
  const onAction = props.onAction || ui.onAction
  const image = imageFailed ? null : safeImage(message.imageUrl)
  const state = message.archived ? 'archived' : message.read ? 'read' : 'unread'
  const swipeable = props.swipe !== false && !selection

  const live = useRef({ client, message, undo })
  live.current = { client, message, undo }

  const run = useCallback((action: ActionName): Promise<void> => {
    const { client: c, message: m, undo: u } = live.current
    if (!c) return Promise.resolve()
    if (action === 'markRead') return m.read ? c.markUnread(m.id) : c.markRead(m.id)
    if (action === 'delete') return c.remove(m.id)
    const job = m.archived ? c.unarchive(m.id) : c.archive(m.id)
    if (!m.archived) u.archived([m.id])
    return job
  }, [])

  const activate = (): void => {
    if (selection) return selection.onToggle()
    openMessage({ client, message, onAction })
  }

  // The swipe: a drag toward the end of the line (to the left in left-to-right text) follows the finger and archives when let go past half the row.
  const width = useRef(0)
  const x = useRef(new Animated.Value(0)).current
  const sign = direction === 'rtl' ? 1 : -1
  const settle = useCallback((to: number): void => {
    Animated.spring(x, { toValue: to, useNativeDriver: true, bounciness: 0 }).start()
  }, [x])
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => swipeable && Math.abs(g.dx) > SWIPE_START_PX && Math.abs(g.dx) > Math.abs(g.dy) * 2,
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_, g) => {
          const along = g.dx * sign
          x.setValue(along > 0 ? g.dx : 0)
        },
        onPanResponderRelease: (_, g) => {
          const along = g.dx * sign
          if (width.current > 0 && along >= width.current * SWIPE_RELEASE) {
            Animated.timing(x, { toValue: sign * width.current, duration: 120, useNativeDriver: true }).start()
            run('archive').catch(() => settle(0))
          } else settle(0)
        },
        onPanResponderTerminate: () => settle(0),
      }),
    [swipeable, sign, x, run, settle],
  )
  useEffect(() => {
    // A row recycled for another message starts at rest.
    x.setValue(0)
  }, [message.id, x])

  const label = [
    tr.t(state === 'unread' ? 'item.unread' : state === 'archived' ? 'item.archived' : 'item.read'),
    message.category || '',
    message.severity !== 'none' ? tr.t(`item.severity.${message.severity}` as 'item.severity.low') : '',
    message.title,
    message.body,
    tr.time(message.createdAt),
  ]
    .filter(Boolean)
    .join('. ')

  const actions = [
    { name: 'archive', label: tr.t(message.archived ? 'item.menu.unarchive' : 'item.menu.archive') },
    { name: 'markRead', label: tr.t(message.read ? 'item.menu.markUnread' : 'item.menu.markRead') },
    { name: 'delete', label: tr.t('item.menu.delete') },
  ]
  const onAccessibilityAction = (event: { nativeEvent: { actionName: string } }): void => {
    const name = event.nativeEvent.actionName
    if (name === 'archive' || name === 'markRead' || name === 'delete') run(name).catch(() => undefined)
  }

  return (
    <View style={styles.frame} testID={`esp-inbox-item-${message.id}`} onLayout={(e: LayoutChangeEvent) => void (width.current = e.nativeEvent.layout.width)} {...(swipeable ? pan.panHandlers : {})}>
      {swipeable ? (
        <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.reveal, { backgroundColor: theme.primary, alignItems: direction === 'rtl' ? 'flex-start' : 'flex-end' }]}>
          <Text style={{ color: theme.bg, fontWeight: '700', fontSize: theme['font-size'] }}>{tr.t(message.archived ? 'item.menu.unarchive' : 'item.menu.archive')}</Text>
        </View>
      ) : null}
      <Animated.View style={{ transform: [{ translateX: x }], backgroundColor: theme.bg }}>
        <Pressable
          accessibilityRole={selection ? 'checkbox' : 'button'}
          accessibilityLabel={label}
          accessibilityState={selection ? { checked: selection.selected } : undefined}
          accessibilityActions={actions}
          onAccessibilityAction={onAccessibilityAction}
          onPress={activate}
          style={[styles.row, { borderBottomColor: theme.border, backgroundColor: state === 'unread' ? theme.surface : theme.bg }]}
        >
          {selection ? (
            <View accessible={false} style={[styles.check, { borderColor: selection.selected ? theme.primary : theme['text-muted'], backgroundColor: selection.selected ? theme.primary : 'transparent' }]}>
              {selection.selected ? <Text style={{ color: theme.bg, fontWeight: '700', fontSize: 14 }}>{'✓'}</Text> : null}
            </View>
          ) : (
            <View style={styles.gutter}>{state === 'unread' ? <UnreadDot /> : null}</View>
          )}
          <View style={styles.text}>
            <View style={styles.titleLine}>
              <SeverityMark severity={message.severity} color={theme[`severity-${message.severity === 'none' ? 'low' : message.severity}` as 'severity-low']} />
              <Text style={[styles.title, { color: theme.text, fontSize: theme['font-size'] + 1 }]}>{message.title}</Text>
            </View>
            {message.body ? <Text style={[styles.body, { color: theme.text, fontSize: theme['font-size'] }]}>{message.body}</Text> : null}
            <Text style={[styles.time, { color: theme['text-muted'] }]}>{tr.time(message.createdAt)}</Text>
          </View>
          {image ? <Image source={{ uri: image }} accessible={false} accessibilityIgnoresInvertColors style={styles.image} onError={() => setImageFailed(true)} /> : null}
        </Pressable>
      </Animated.View>
    </View>
  )
}
