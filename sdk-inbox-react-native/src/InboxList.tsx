import { useEffect, useMemo, useState } from 'react'
import type { ReactElement } from 'react'
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native'
import type { StyleProp, ViewStyle } from 'react-native'
import type { InboxBulkFilter, InboxFilter, InboxMessage } from '@espresso-notify/core/inbox'
import { InboxItem } from './InboxItem'
import { openMessage } from './open'
import { ConfirmDialog, ActionMenu } from './overlays'
import { MIN_TARGET } from './primitives'
import { useInbox } from './provider'
import { SlotsProvider, pickSlots, useSlots } from './slots'
import type { InboxSlots, ItemSlotContext } from './slots'
import { ALL_FEED } from './tabs'
import type { InboxTab } from './tabs'
import { useUndo } from './undo'
import { useInboxUi } from './ui'

export interface InboxListProps extends InboxSlots {
  /** The feed of the core to show (the id of a tab, or `all`). */
  feed?: string
  /** The query that fills the feed, when it does not exist yet (the filter of the tab). */
  filter?: InboxFilter
  /** The tab the list shows. */
  tab?: InboxTab | null
  /** The categories and severities the bulk actions are limited to (those of the tab). */
  bulkFilter?: InboxBulkFilter
  /** Shows the bar of bulk actions and the selection mode (the screen does; the sheet may not). Default false. */
  bulkActions?: boolean
  onAction?: (message: InboxMessage) => void
  style?: StyleProp<ViewStyle>
}

/** How far from the end of the list, as a share of its height, the next page is asked for. */
export const END_REACHED_THRESHOLD = 0.6
const FAILURE_MS = 4000
export const SKELETON_ROWS = 3

const noop = (): void => undefined

type Confirm = { kind: 'all' } | { kind: 'selected'; ids: string[] }

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', paddingHorizontal: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  barText: { flexShrink: 1, paddingHorizontal: 8, fontWeight: '600' },
  action: { minHeight: MIN_TARGET, minWidth: MIN_TARGET, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
  state: { padding: 24, alignItems: 'center' },
  stateTitle: { fontWeight: '700', textAlign: 'center', marginBottom: 6 },
  stateBody: { textAlign: 'center', marginBottom: 12 },
  button: { minHeight: MIN_TARGET, minWidth: MIN_TARGET, paddingHorizontal: 18, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  notice: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, minHeight: MIN_TARGET },
  noticeText: { flex: 1, paddingVertical: 8 },
  skeleton: { flexDirection: 'row', paddingVertical: 16, paddingHorizontal: 16 },
  skeletonDot: { width: 10, height: 10, borderRadius: 5, marginEnd: 12, marginTop: 4 },
  skeletonLine: { height: 12, borderRadius: 6, marginBottom: 8 },
  footer: { padding: 16, alignItems: 'center' },
})

/**
 * The messages of one feed: a virtualized `FlatList` with pull to refresh and the next page near the end, the states (loading, empty, error, out of
 * date, nobody identified), and, on the screen, the bar of bulk actions with the selection mode (INB-22.2, INB-22.10).
 */
export function InboxList(props: InboxListProps): ReactElement | null {
  const { feed: feedId = ALL_FEED, filter, bulkFilter, bulkActions = false } = props
  const inbox = useInbox()
  const { client, feeds, identified, unavailable } = inbox
  const ui = useInboxUi()
  const { theme, translator: tr } = ui
  const undo = useUndo()
  const outer = useSlots()
  const own = pickSlots(props)
  const slots = { ...outer, ...own }
  const feed = feeds[feedId]
  const items = useMemo(() => (feed ? feed.items : []), [feed])
  const hasMore = Boolean(feed && feed.hasMore)
  const status = feed ? feed.status : 'idle'
  const size = theme['font-size']

  // A feed the core does not know yet (a tab opened for the first time) is created and filled.
  const missing = !feed
  useEffect(() => {
    if (client && identified && missing) client.refresh(feedId, filter).catch(noop)
  }, [client, identified, missing, feedId, filter])

  const [refreshing, setRefreshing] = useState(false)
  const refresh = (): void => {
    if (!client) return
    setRefreshing(true)
    client.refresh(feedId, filter).then(
      () => setRefreshing(false),
      () => setRefreshing(false),
    )
  }
  const loadMore = (): void => {
    if (client && hasMore && status === 'ready') client.loadMore(feedId).catch(noop)
  }

  // Selection and bulk actions.
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [confirm, setConfirm] = useState<Confirm | null>(null)

  useEffect(() => {
    // A row that left the list (deleted, archived, expired) leaves the selection.
    setSelected((old) => {
      const ids = new Set(items.map((m) => m.id))
      const next = new Set(Array.from(old).filter((id) => ids.has(id)))
      return next.size === old.size ? old : next
    })
  }, [items])
  useEffect(() => {
    if (!failed) return undefined
    const timer = setTimeout(() => setFailed(false), FAILURE_MS)
    return () => clearTimeout(timer)
  }, [failed])

  const run = <T,>(job: () => Promise<T>, after?: (result: T) => void): void => {
    setBusy(true)
    setFailed(false)
    job().then(
      (result) => {
        setBusy(false)
        if (after) after(result)
      },
      () => {
        setBusy(false)
        setFailed(true)
      },
    )
  }
  const leaveSelection = (): void => {
    setSelecting(false)
    setSelected(new Set())
  }
  const toggle = (id: string): void =>
    setSelected((old) => {
      const next = new Set(old)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const ids = Array.from(selected)
  const markAll = (): void => {
    if (client && items.length) run(() => client.markAllRead(bulkFilter))
  }
  const archiveRead = (): void => {
    if (!client) return
    // "Undo" restores every message the call archived, as the API lists them, and not only the ones this list has loaded (INB-22.12).
    run(() => client.archiveRead(bulkFilter), (archived) => undo.archived(archived))
  }
  const doDelete = (what: Confirm): void => {
    if (!client) return
    if (what.kind === 'all') run(() => client.removeAll({ confirm: true, filter: bulkFilter }))
    else run(() => client.remove(what.ids), leaveSelection)
  }
  const deleteSelected = (): void => {
    if (ids.length === 0) return
    // One message is deleted at once; two or more ask what "delete all" asks (INB-22.10).
    if (ids.length >= 2) setConfirm({ kind: 'selected', ids })
    else doDelete({ kind: 'selected', ids })
  }

  // What the list says when it has nothing to show, or something to tell about what it shows.
  const code = inbox.error
  const offline = code === 'network_error'
  const blocked = code === 'origin_not_allowed'
  const failedLoad = status === 'error' || Boolean(code)
  const empty = items.length === 0
  const showLoading = identified && empty && !failedLoad && status !== 'ready'
  const showError = identified && empty && failedLoad && status !== 'loading'
  const showEmpty = identified && empty && status === 'ready' && !failedLoad
  const notice = identified && !empty && (failedLoad || (feed && feed.stale))
  const retry = (): void => {
    if (client) client.refresh(feedId, filter).catch(noop)
  }

  const errorContext = { code, offline, blocked, hasItems: !empty, retry }
  const call = (job: Promise<void> | undefined): void => void (job && job.catch(noop))
  const itemContext = (m: InboxMessage, selectedNow: boolean): ItemSlotContext => ({
    message: m,
    selecting,
    selected: selectedNow,
    toggleSelected: () => toggle(m.id),
    actions: {
      markRead: () => call(client ? client.markRead(m.id) : undefined),
      markUnread: () => call(client ? client.markUnread(m.id) : undefined),
      archive: () => {
        call(client ? client.archive(m.id) : undefined)
        undo.archived([m.id])
      },
      unarchive: () => call(client ? client.unarchive(m.id) : undefined),
      remove: () => call(client ? client.remove(m.id) : undefined),
    },
    open: () => openMessage({ client, message: m, onAction: props.onAction || ui.onAction }),
    renderDefault: () => <InboxItem message={m} onAction={props.onAction} swipe={!selecting} selection={selecting ? { selected: selectedNow, onToggle: () => toggle(m.id) } : undefined} />,
  })

  if (unavailable) return null

  const bar = bulkActions && identified ? (
    <View testID="esp-inbox-bulk" accessibilityRole="toolbar" accessibilityLabel={tr.t('header.moreActions')} accessibilityState={{ busy }} style={[styles.bar, { borderBottomColor: theme.border }]}>
      {selecting ? (
        <>
          <Text accessibilityLiveRegion="polite" style={[styles.barText, { color: theme.text, fontSize: size }]}>
            {tr.t('header.selected', ids.length)}
          </Text>
          <BarButton label={tr.t('header.markRead')} disabled={ids.length === 0} onPress={() => ids.length && client && run(() => client.markRead(ids), leaveSelection)} />
          <BarButton
            label={tr.t('item.menu.archive')}
            disabled={ids.length === 0}
            onPress={() => {
              if (!ids.length || !client) return
              run(() => client.archive(ids), () => {
                undo.archived(ids)
                leaveSelection()
              })
            }}
          />
          <BarButton label={tr.t('item.menu.delete')} danger disabled={ids.length === 0} onPress={deleteSelected} />
          <BarButton label={tr.t('header.cancelSelect')} onPress={leaveSelection} />
        </>
      ) : (
        <>
          <BarButton label={tr.t('header.markAllRead')} disabled={items.length === 0} onPress={markAll} />
          <BarButton label={tr.t('header.select')} disabled={items.length === 0} onPress={() => items.length && setSelecting(true)} />
          <ActionMenu
            label={tr.t('header.moreActions')}
            cancelLabel={tr.t('confirm.cancel')}
            actions={[
              { key: 'archiveRead', label: tr.t('header.archiveRead'), onSelect: archiveRead },
              { key: 'deleteAll', label: tr.t('header.deleteAll'), danger: true, onSelect: () => items.length && setConfirm({ kind: 'all' }) },
            ]}
          />
        </>
      )}
      {busy ? (
        <Text accessibilityLiveRegion="polite" style={[styles.barText, { color: theme['text-muted'], fontSize: size }]}>
          {tr.t('bulk.working')}
        </Text>
      ) : null}
      {failed ? (
        <Text accessibilityRole="alert" style={[styles.barText, { color: theme['severity-high'], fontSize: size }]}>
          {tr.t('bulk.failed')}
        </Text>
      ) : null}
    </View>
  ) : null

  const stateView = !identified ? (
    <View style={styles.state} accessibilityLiveRegion="polite">
      <Text style={[styles.stateBody, { color: theme['text-muted'], fontSize: size }]}>{tr.t('list.unidentified')}</Text>
    </View>
  ) : showLoading && slots.renderLoading ? (
    <>{slots.renderLoading({ rows: SKELETON_ROWS })}</>
  ) : showLoading ? (
    <View testID="esp-inbox-skeleton" accessibilityRole="progressbar" accessibilityLabel={tr.t('list.loading')} accessibilityState={{ busy: true }}>
      {Array.from({ length: SKELETON_ROWS }, (_, i) => (
        <View key={i} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.skeleton}>
          <View style={[styles.skeletonDot, { backgroundColor: theme.border }]} />
          <View style={styles.fill}>
            <View style={[styles.skeletonLine, { backgroundColor: theme.border, width: '70%' }]} />
            <View style={[styles.skeletonLine, { backgroundColor: theme.border, width: '45%' }]} />
          </View>
        </View>
      ))}
    </View>
  ) : showError && slots.renderError ? (
    <>{slots.renderError(errorContext)}</>
  ) : showError ? (
    <View style={styles.state} accessibilityRole="alert">
      <Text style={[styles.stateTitle, { color: theme.text, fontSize: size + 3 }]}>{tr.t('list.error.title')}</Text>
      {blocked || offline ? <Text style={[styles.stateBody, { color: theme['text-muted'], fontSize: size }]}>{blocked ? tr.t('list.error.disabledOrigin') : tr.t('list.offline.empty')}</Text> : null}
      {blocked ? null : (
        <Pressable accessibilityRole="button" accessibilityLabel={tr.t('list.error.retry')} onPress={retry} style={[styles.button, { backgroundColor: theme.primary }]}>
          <Text style={{ color: theme.bg, fontSize: size, fontWeight: '700' }}>{tr.t('list.error.retry')}</Text>
        </Pressable>
      )}
    </View>
  ) : showEmpty && slots.renderEmpty ? (
    <>{slots.renderEmpty({ tab: props.tab || null })}</>
  ) : showEmpty ? (
    <View style={styles.state}>
      <Text style={[styles.stateTitle, { color: theme.text, fontSize: size + 3 }]}>{tr.t('list.empty.title')}</Text>
      <Text style={[styles.stateBody, { color: theme['text-muted'], fontSize: size }]}>{tr.t('list.empty.body')}</Text>
    </View>
  ) : null

  const header = notice && slots.renderError ? (
    <>{slots.renderError(errorContext)}</>
  ) : notice ? (
    <View testID="esp-inbox-notice" accessibilityLiveRegion="polite" style={[styles.notice, { backgroundColor: theme.surface }]}>
      <Text style={[styles.noticeText, { color: theme['text-muted'], fontSize: size - 1 }]}>{blocked ? tr.t('list.error.disabledOrigin') : offline ? tr.t('list.offline') : tr.t('list.stale')}</Text>
      {blocked ? null : (
        <Pressable accessibilityRole="button" accessibilityLabel={tr.t('list.error.retry')} onPress={retry} style={styles.action}>
          <Text style={{ color: theme.primary, fontSize: size, fontWeight: '600' }}>{tr.t('list.error.retry')}</Text>
        </Pressable>
      )}
    </View>
  ) : null

  const footer = identified && !empty ? (
    slots.renderFooter ? (
      <>{slots.renderFooter({ hasMore, loading: status === 'loadingMore', count: items.length, loadMore })}</>
    ) : status === 'loadingMore' ? (
      <View style={styles.footer} accessibilityLabel={tr.t('list.loadingMore')} accessibilityRole="progressbar">
        <ActivityIndicator color={theme['text-muted']} />
      </View>
    ) : hasMore ? (
      <View style={styles.footer}>
        <Pressable accessibilityRole="button" accessibilityLabel={tr.t('list.loadMore')} onPress={loadMore} style={[styles.button, { backgroundColor: theme.surface }]}>
          <Text style={{ color: theme.text, fontSize: size, fontWeight: '600' }}>{tr.t('list.loadMore')}</Text>
        </Pressable>
      </View>
    ) : (
      <View style={styles.footer}>
        <Text style={{ color: theme['text-muted'], fontSize: size - 1 }}>{tr.t('list.end')}</Text>
      </View>
    )
  ) : null

  return (
    <SlotsProvider slots={own}>
    <View style={[styles.fill, props.style]}>
      {bar}
      <FlatList
        testID="esp-inbox-list"
        data={identified ? items : []}
        keyExtractor={(m) => m.id}
        renderItem={({ item }) => {
          const ctx = itemContext(item, selected.has(item.id))
          return slots.renderItem ? <View testID={`esp-inbox-slot-${item.id}`}>{slots.renderItem(ctx)}</View> : ctx.renderDefault()
        }}
        extraData={selected}
        accessibilityLabel={tr.t('list.label')}
        ListHeaderComponent={header}
        ListEmptyComponent={stateView}
        ListFooterComponent={footer}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme['text-muted']} colors={[theme.primary]} />}
        onEndReached={loadMore}
        onEndReachedThreshold={END_REACHED_THRESHOLD}
        initialNumToRender={10}
        windowSize={7}
        maxToRenderPerBatch={10}
        removeClippedSubviews
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.fill}
      />
      {confirm ? (
        <ConfirmDialog
          title={confirm.kind === 'all' ? tr.t('confirm.deleteAll.title') : tr.t('confirm.delete.title', confirm.ids.length)}
          body={confirm.kind === 'all' ? tr.t('confirm.deleteAll.body') : tr.t('confirm.delete.body')}
          confirmLabel={tr.t('confirm.delete.confirm')}
          cancelLabel={tr.t('confirm.cancel')}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            const what = confirm
            setConfirm(null)
            doDelete(what)
          }}
        />
      ) : null}
    </View>
    </SlotsProvider>
  )
}

function BarButton(props: { label: string; onPress: () => void; disabled?: boolean; danger?: boolean }): ReactElement {
  const { theme } = useInboxUi()
  const color = props.disabled ? theme['text-muted'] : props.danger ? theme['severity-high'] : theme.primary
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={props.label} accessibilityState={{ disabled: Boolean(props.disabled) }} onPress={props.onPress} style={styles.action}>
      <Text style={{ color, fontSize: theme['font-size'], fontWeight: '600' }}>{props.label}</Text>
    </Pressable>
  )
}
