import { useState } from 'react'
import type { ReactElement } from 'react'
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { MIN_TARGET } from './primitives'
import { useInboxUi } from './ui'

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 24 },
  card: { alignSelf: 'center', width: '100%', maxWidth: 420, borderRadius: 14, padding: 20 },
  title: { fontWeight: '700', marginBottom: 8 },
  body: { marginBottom: 16 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap' },
  button: { minHeight: MIN_TARGET, minWidth: MIN_TARGET, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', borderRadius: 10, marginStart: 8 },
  menuBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  menu: { borderTopStartRadius: 16, borderTopEndRadius: 16, paddingTop: 8, paddingBottom: 16, alignSelf: 'center', width: '100%', maxWidth: 640 },
  menuItem: { minHeight: MIN_TARGET + 4, paddingHorizontal: 20, justifyContent: 'center' },
  trigger: { minWidth: MIN_TARGET, minHeight: MIN_TARGET, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
})

export interface ConfirmDialogProps {
  title: string
  body: string
  confirmLabel: string
  cancelLabel: string
  onConfirm: () => void
  onCancel: () => void
}

/** The question before a deletion that cannot be undone. Cancel comes first, the back action cancels. */
export function ConfirmDialog(props: ConfirmDialogProps): ReactElement {
  const { theme, direction } = useInboxUi()
  const size = theme['font-size']
  return (
    <Modal transparent visible animationType="fade" statusBarTranslucent onRequestClose={props.onCancel}>
      <View testID="esp-inbox-confirm" style={[styles.backdrop, { direction }]} accessibilityViewIsModal>
        <View accessibilityRole="alert" style={[styles.card, { backgroundColor: theme.bg, borderColor: theme.border, borderWidth: StyleSheet.hairlineWidth }]}>
          <Text accessibilityRole="header" style={[styles.title, { color: theme.text, fontSize: size + 3 }]}>
            {props.title}
          </Text>
          <Text style={[styles.body, { color: theme['text-muted'], fontSize: size }]}>{props.body}</Text>
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" accessibilityLabel={props.cancelLabel} onPress={props.onCancel} style={[styles.button, { backgroundColor: theme.surface }]}>
              <Text style={{ color: theme.text, fontSize: size, fontWeight: '600' }}>{props.cancelLabel}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={props.confirmLabel} onPress={props.onConfirm} style={[styles.button, { backgroundColor: theme['severity-high'] }]}>
              <Text style={{ color: theme.bg, fontSize: size, fontWeight: '700' }}>{props.confirmLabel}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  )
}

export interface MenuAction {
  key: string
  label: string
  danger?: boolean
  onSelect(): void
}

/** A button that opens a list of actions in a sheet at the bottom: the menu of the bulk actions. */
export function ActionMenu(props: { label: string; cancelLabel: string; actions: MenuAction[]; glyph?: string }): ReactElement {
  const { theme, direction } = useInboxUi()
  const [open, setOpen] = useState(false)
  const size = theme['font-size']
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={props.label} accessibilityState={{ expanded: open }} onPress={() => setOpen(true)} style={styles.trigger}>
        <Text accessible={false} style={{ color: theme.text, fontSize: size + 6, fontWeight: '700' }}>
          {props.glyph || '⋯'}
        </Text>
      </Pressable>
      {open ? (
        <Modal transparent visible animationType="fade" statusBarTranslucent onRequestClose={() => setOpen(false)}>
          <Pressable testID="esp-inbox-menu-backdrop" accessible={false} style={[styles.menuBackdrop, { direction }]} onPress={() => setOpen(false)}>
            <View accessibilityRole="menu" accessibilityViewIsModal accessibilityLabel={props.label} style={[styles.menu, { backgroundColor: theme.bg }]}>
              {props.actions.map((a) => (
                <Pressable
                  key={a.key}
                  accessibilityRole="menuitem"
                  accessibilityLabel={a.label}
                  onPress={() => {
                    setOpen(false)
                    a.onSelect()
                  }}
                  style={styles.menuItem}
                >
                  <Text style={{ color: a.danger ? theme['severity-high'] : theme.text, fontSize: size + 1, fontWeight: '600' }}>{a.label}</Text>
                </Pressable>
              ))}
              <Pressable accessibilityRole="button" accessibilityLabel={props.cancelLabel} onPress={() => setOpen(false)} style={styles.menuItem}>
                <Text style={{ color: theme['text-muted'], fontSize: size + 1 }}>{props.cancelLabel}</Text>
              </Pressable>
            </View>
          </Pressable>
        </Modal>
      ) : null}
    </>
  )
}
