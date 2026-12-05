import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import type { InboxBulkFilter, InboxFilter, InboxMessage } from '@espresso-notify/core/inbox'
import { ActionMenu } from './ActionMenu'
import { ConfirmDialog } from './ConfirmDialog'
import { InboxItem } from './InboxItem'
import { openMessage } from './open'
import { useInbox } from './provider'
import { SlotsProvider, pickSlots, useSlots } from './slots'
import type { InboxSlots, ItemSlotContext } from './slots'
import { ALL_FEED } from './tabs'
import type { InboxTab } from './tabs'
import { useUndo } from './undo'
import { useInboxUi } from './ui'
import { ROW_ESTIMATE, VIRTUAL_THRESHOLD, computeWindow } from './virtual'

export interface InboxListProps extends InboxSlots {
  /** The feed of the core to show (the id of a tab, or `all`). */
  feed?: string
  /** The query that fills the feed, when it does not exist yet (the filter of the tab). */
  filter?: InboxFilter
  /** The tab the list shows, for the empty slot. */
  tab?: InboxTab | null
  /** The categories and severities the bulk actions are limited to (those of the tab). */
  bulkFilter?: InboxBulkFilter
  /** Shows the bar of bulk actions and the selection mode (the full page does; the dropdown does not). */
  bulkActions?: boolean
  onAction?: (message: InboxMessage) => void
  /** The element that scrolls; found by looking up the tree when absent, and the window when none scrolls. */
  scrollParent?: () => HTMLElement | Window | null
  id?: string
  className?: string
}

/** The next page is asked for when the end of the list is this close to the end of the screen. */
export const NEAR_END_PX = 320
const FAILURE_MS = 4000
const SKELETON_ROWS = 3

const noop = (): void => undefined

function findScrollParent(el: HTMLElement | null): HTMLElement | Window {
  for (let node = el && el.parentElement; node; node = node.parentElement) {
    const overflow = getComputedStyle(node).overflowY
    if (overflow === 'auto' || overflow === 'scroll' || overflow === 'overlay') return node
  }
  return window
}

/**
 * The messages of one feed: infinite scroll with a "Load more" button as the accessible alternative, windowing above 100 rows, and, on the full
 * page, the bar of bulk actions with the selection mode.
 */
export function InboxList(props: InboxListProps): ReactElement | null {
  const { feed: feedId = ALL_FEED, filter, bulkFilter, bulkActions = false } = props
  const inbox = useInbox()
  const { client, feeds, identified, unavailable } = inbox
  const ui = useInboxUi()
  const tr = ui.translator
  const undo = useUndo()
  const outer = useSlots()
  const own = pickSlots(props)
  const slots = { ...outer, ...own }
  const feed = feeds[feedId]
  const items = useMemo(() => (feed ? feed.items : []), [feed])
  const hasMore = Boolean(feed && feed.hasMore)
  const status = feed ? feed.status : 'idle'
  const wrap = useRef<HTMLDivElement>(null)
  const generatedId = useId()
  const listId = props.id || generatedId

  // A feed the core does not know yet (a tab opened for the first time) is created and filled.
  const missing = !feed
  useEffect(() => {
    if (client && identified && missing) client.refresh(feedId, filter).catch(noop)
  }, [client, identified, missing, feedId, filter])

  // Windowing.
  const virtual = items.length > VIRTUAL_THRESHOLD
  const heights = useRef<Map<string, number>>(new Map())
  const [, setMeasured] = useState(0)
  const [view, setView] = useState({ top: 0, viewport: 0 })
  const parent = useCallback((): HTMLElement | Window => (props.scrollParent && props.scrollParent()) || findScrollParent(wrap.current), [props])

  const measureView = useCallback(() => {
    const box = wrap.current
    if (!box) return
    const p = parent()
    const list = box.getBoundingClientRect()
    const isWindow = p === window
    const parentTop = isWindow ? 0 : (p as HTMLElement).getBoundingClientRect().top
    const viewport = isWindow ? window.innerHeight : (p as HTMLElement).clientHeight
    setView((old) => {
      const top = Math.max(0, parentTop - list.top)
      return Math.abs(old.top - top) < 1 && old.viewport === viewport ? old : { top, viewport }
    })
  }, [parent])

  const range = useMemo(
    () => (virtual ? computeWindow({ count: items.length, heightOf: (i) => heights.current.get(items[i].id) || ROW_ESTIMATE, scrollTop: view.top, viewport: view.viewport }) : null),
    // `heights` is a ref: the measured counter below is what tells that it changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [virtual, items, view],
  )
  const shown = range ? items.slice(range.start, range.end) : items

  useLayoutEffect(() => {
    if (!virtual || !wrap.current) return
    let changed = false
    wrap.current.querySelectorAll<HTMLElement>('li[data-id]').forEach((li) => {
      const h = li.getBoundingClientRect().height
      const id = li.getAttribute('data-id') as string
      if (h > 0 && Math.abs((heights.current.get(id) || 0) - h) > 0.5) {
        heights.current.set(id, h)
        changed = true
      }
    })
    if (changed) setMeasured((n) => n + 1)
  })

  // The next page: asked when the end of the list is near the end of the screen, and again if the page it brought still leaves room.
  const nearEnd = useCallback(() => {
    const box = wrap.current
    if (!box || !client || !hasMore || status !== 'ready') return
    const p = parent()
    const bottom = p === window ? window.innerHeight : (p as HTMLElement).getBoundingClientRect().bottom
    if (box.getBoundingClientRect().bottom - bottom < NEAR_END_PX) client.loadMore(feedId).catch(noop)
  }, [client, hasMore, status, parent, feedId])

  useEffect(() => {
    const p = parent()
    const onMove = (): void => {
      if (virtual) measureView()
      nearEnd()
    }
    onMove()
    p.addEventListener('scroll', onMove, { passive: true })
    window.addEventListener('resize', onMove)
    return () => {
      p.removeEventListener('scroll', onMove)
      window.removeEventListener('resize', onMove)
    }
  }, [parent, virtual, measureView, nearEnd, items.length])

  // Selection and bulk actions.
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [confirm, setConfirm] = useState<null | { kind: 'all' } | { kind: 'selected'; ids: string[] }>(null)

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
    // "Undo" restores every message the call archived, as the API lists them, and not only the ones this list has loaded (INB-21.12).
    run(() => client.archiveRead(bulkFilter), (archived) => undo.archived(archived))
  }
  const doDelete = (what: { kind: 'all' } | { kind: 'selected'; ids: string[] }): void => {
    if (!client) return
    if (what.kind === 'all') run(() => client.removeAll({ confirm: true, filter: bulkFilter }))
    else run(() => client.remove(what.ids), leaveSelection)
  }
  const deleteSelected = (): void => {
    if (ids.length === 0) return
    // One message is deleted at once; two or more ask what "delete all" asks (INB-21.11).
    if (ids.length >= 2) setConfirm({ kind: 'selected', ids })
    else doDelete({ kind: 'selected', ids })
  }

  const loadMore = (): void => {
    if (client) client.loadMore(feedId).catch(noop)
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
  const tabForEmpty = props.tab || null

  const defaultRow = (m: InboxMessage, i: number, bare: boolean): ReactElement => (
    <InboxItem
      key={m.id}
      bare={bare}
      message={m}
      onAction={props.onAction}
      selection={selecting ? { selected: selected.has(m.id), onToggle: () => toggle(m.id) } : undefined}
      position={virtual ? { index: (range ? range.start : 0) + i, size: items.length } : undefined}
    />
  )

  const itemContext = (m: InboxMessage, i: number): ItemSlotContext => {
    const onAction = props.onAction
    const call = (job: Promise<void> | undefined): void => void (job && job.catch(noop))
    return {
      message: m,
      position: virtual ? { index: (range ? range.start : 0) + i, size: items.length } : undefined,
      selecting,
      selected: selected.has(m.id),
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
      open: () => openMessage({ client, message: m, onAction: onAction || ui.onAction, navigate: ui.navigate }),
      renderDefault: () => defaultRow(m, i, true),
    }
  }

  if (unavailable) return null

  return (
    <SlotsProvider slots={own}>
    <div ref={wrap} className={['esp-inbox-list-wrap', props.className].filter(Boolean).join(' ')}>
      {bulkActions ? (
        <div className="esp-inbox-bulk" role="toolbar" aria-label={tr.t('header.moreActions')} aria-busy={busy}>
          {selecting ? (
            <>
              <span className="esp-inbox-bulk-count" role="status">
                {tr.t('header.selected', ids.length)}
              </span>
              <button type="button" className="esp-inbox-header-action" aria-disabled={ids.length === 0} onClick={() => ids.length && client && run(() => client.markRead(ids), leaveSelection)}>
                {tr.t('header.markRead')}
              </button>
              <button
                type="button"
                className="esp-inbox-header-action"
                aria-disabled={ids.length === 0}
                onClick={() => {
                  if (!ids.length || !client) return
                  run(() => client.archive(ids), () => {
                    undo.archived(ids)
                    leaveSelection()
                  })
                }}
              >
                {tr.t('item.menu.archive')}
              </button>
              <button type="button" className="esp-inbox-header-action esp-inbox-header-action-danger" aria-disabled={ids.length === 0} onClick={deleteSelected}>
                {tr.t('item.menu.delete')}
              </button>
              <button type="button" className="esp-inbox-header-action" onClick={leaveSelection}>
                {tr.t('header.cancelSelect')}
              </button>
            </>
          ) : (
            <>
              <button type="button" className="esp-inbox-header-action" aria-disabled={items.length === 0} onClick={markAll}>
                {tr.t('header.markAllRead')}
              </button>
              <button type="button" className="esp-inbox-header-action" aria-disabled={items.length === 0} onClick={() => items.length && setSelecting(true)}>
                {tr.t('header.select')}
              </button>
              <ActionMenu
                label={tr.t('header.moreActions')}
                actions={[
                  { key: 'archiveRead', label: tr.t('header.archiveRead'), onSelect: archiveRead },
                  { key: 'deleteAll', label: tr.t('header.deleteAll'), danger: true, onSelect: () => items.length && setConfirm({ kind: 'all' }) },
                ]}
              />
            </>
          )}
          {busy ? (
            <span className="esp-inbox-bulk-state" role="status">
              {tr.t('bulk.working')}
            </span>
          ) : null}
          {failed ? (
            <span className="esp-inbox-bulk-state esp-inbox-bulk-failed" role="alert">
              {tr.t('bulk.failed')}
            </span>
          ) : null}
        </div>
      ) : null}
      {!identified ? (
        <p className="esp-inbox-state" role="status">
          {tr.t('list.unidentified')}
        </p>
      ) : null}
      {showLoading ? (
        slots.renderLoading ? (
          slots.renderLoading({ rows: SKELETON_ROWS })
        ) : (
          <div className="esp-inbox-skeleton" role="status" aria-label={tr.t('list.loading')}>
            {Array.from({ length: SKELETON_ROWS }, (_, i) => (
              <div key={i} className="esp-inbox-skeleton-row" aria-hidden="true">
                <span className="esp-inbox-skeleton-dot" />
                <span className="esp-inbox-skeleton-lines">
                  <span className="esp-inbox-skeleton-line esp-inbox-skeleton-line-wide" />
                  <span className="esp-inbox-skeleton-line" />
                </span>
              </div>
            ))}
          </div>
        )
      ) : null}
      {showError ? (
        slots.renderError ? (
          slots.renderError(errorContext)
        ) : (
          <div className="esp-inbox-state esp-inbox-state-error" role="alert">
            <p className="esp-inbox-state-title">{tr.t('list.error.title')}</p>
            <p className="esp-inbox-state-body">{blocked ? tr.t('list.error.disabledOrigin') : offline ? tr.t('list.offline.empty') : ''}</p>
            {blocked ? null : (
              <button type="button" className="esp-inbox-button" onClick={retry}>
                {tr.t('list.error.retry')}
              </button>
            )}
          </div>
        )
      ) : null}
      {showEmpty ? (
        slots.renderEmpty ? (
          slots.renderEmpty({ tab: tabForEmpty })
        ) : (
          <div className="esp-inbox-state esp-inbox-state-empty">
            <p className="esp-inbox-state-title">{tr.t('list.empty.title')}</p>
            <p className="esp-inbox-state-body">{tr.t('list.empty.body')}</p>
          </div>
        )
      ) : null}
      {notice ? (
        slots.renderError ? (
          slots.renderError(errorContext)
        ) : (
          <div className="esp-inbox-notice" role="status">
            <span className="esp-inbox-notice-text">{blocked ? tr.t('list.error.disabledOrigin') : offline ? tr.t('list.offline') : tr.t('list.stale')}</span>
            {blocked ? null : (
              <button type="button" className="esp-inbox-notice-action" onClick={retry}>
                {tr.t('list.error.retry')}
              </button>
            )}
          </div>
        )
      ) : null}
      {identified && !empty ? (
        <ul id={listId} className="esp-inbox-list" role="list" aria-label={tr.t('list.label')} aria-busy={status === 'loading'}>
          {range && range.before > 0 ? <li className="esp-inbox-spacer" aria-hidden="true" style={{ height: range.before }} /> : null}
          {shown.map((m, i) => {
            const ctx = itemContext(m, i)
            return slots.renderItem ? (
              <li key={m.id} className="esp-inbox-item-slot" data-id={m.id} aria-posinset={ctx.position ? ctx.position.index + 1 : undefined} aria-setsize={ctx.position ? ctx.position.size : undefined}>
                {slots.renderItem(ctx)}
              </li>
            ) : (
              defaultRow(m, i, false)
            )
          })}
          {range && range.after > 0 ? <li className="esp-inbox-spacer" aria-hidden="true" style={{ height: range.after }} /> : null}
        </ul>
      ) : null}
      {identified && !empty ? (
        slots.renderFooter ? (
          slots.renderFooter({ hasMore, loading: status === 'loadingMore', count: items.length, loadMore })
        ) : hasMore ? (
          <div className="esp-inbox-more">
            <button type="button" className="esp-inbox-button" aria-disabled={status === 'loadingMore'} onClick={() => status !== 'loadingMore' && loadMore()}>
              {tr.t(status === 'loadingMore' ? 'list.loadingMore' : 'list.loadMore')}
            </button>
          </div>
        ) : (
          <p className="esp-inbox-end">{tr.t('list.end')}</p>
        )
      ) : null}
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
    </div>
    </SlotsProvider>
  )
}
