import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { AccessibilityInfo, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { MIN_TARGET } from './primitives'
import { useInbox } from './provider'
import { useInboxUi } from './ui'

/** From this system font scale the bar stacks the text over the action, so a long word is never squeezed beside it (found on a device at 200%). */
const STACK_FROM_SCALE = 1.3

/** How long "Undo" stays after an archive (INB-22.8). */
export const UNDO_MS = 5000

export interface UndoApi {
  /** Shows "Undo" for these archived messages; a new call replaces the pending one. */
  archived(ids: string[]): void
}

const UndoContext = createContext<UndoApi>({ archived() {} })

/** The "Undo" of the row and the bulk bar. Without a host above it, an archive simply shows no undo. */
export function useUndo(): UndoApi {
  return useContext(UndoContext)
}

const styles = StyleSheet.create({
  host: { flex: 1 },
  bar: { position: 'absolute', start: 12, end: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingStart: 16, minHeight: MIN_TARGET + 8, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  text: { flexShrink: 1, paddingVertical: 8 },
  action: { minWidth: MIN_TARGET, minHeight: MIN_TARGET, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  stacked: { flexDirection: 'column', alignItems: 'stretch', paddingEnd: 12 },
  actionStacked: { alignSelf: 'flex-end' },
  actionText: { fontWeight: '700' },
})

/**
 * Hosts the "Undo" bar: any archive below it (a row, a swipe, a bulk action) shows "Undo" for 5 seconds that unarchives the same messages.
 * A new archive replaces the pending one. The bar is announced to a screen reader and sits above the bottom safe area.
 */
export function UndoHost(props: { children?: ReactNode }): ReactElement {
  const { client } = useInbox()
  const { translator: tr, theme, insets } = useInboxUi()
  const stacked = useWindowDimensions().fontScale >= STACK_FROM_SCALE
  const [pending, setPending] = useState<string[] | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clear = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    setPending(null)
  }, [])
  const archived = useCallback(
    (ids: string[]) => {
      if (timer.current) clearTimeout(timer.current)
      if (ids.length === 0) return clear()
      setPending(ids)
      timer.current = setTimeout(clear, UNDO_MS)
      AccessibilityInfo.announceForAccessibility(`${tr.t('undo.archived', ids.length)}. ${tr.t('undo.action')}`)
    },
    [clear, tr],
  )
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )
  const api = useMemo<UndoApi>(() => ({ archived }), [archived])

  const undo = (): void => {
    const ids = pending
    clear()
    if (ids && client) client.unarchive(ids).catch(() => undefined)
  }
  return (
    <UndoContext.Provider value={api}>
      <View style={styles.host}>
        {props.children}
        {pending ? (
          <View testID="esp-inbox-undo" accessibilityLiveRegion="polite" style={[styles.bar, stacked && styles.stacked, { bottom: 8 + insets.bottom, backgroundColor: theme.text, borderColor: theme.border }]}>
            <Text style={[styles.text, { color: theme.bg, fontSize: theme['font-size'] }]}>{tr.t('undo.archived', pending.length)}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={tr.t('undo.action')} onPress={undo} hitSlop={4} style={[styles.action, stacked && styles.actionStacked]}>
              <Text style={[styles.actionText, { color: theme.bg, fontSize: theme['font-size'] }]}>{tr.t('undo.action')}</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </UndoContext.Provider>
  )
}
