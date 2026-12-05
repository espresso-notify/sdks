import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { useInbox } from './provider'
import { useInboxUi } from './ui'

/** How long "Undo" stays after an archive (INB-21.12). */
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

/**
 * Hosts the "Undo" bar: any archive below it (a row, the menu, a bulk action) shows "Undo" for 5 seconds that unarchives the same messages.
 * A new archive replaces the pending one. The bar is a polite live region at the bottom of the host.
 */
export function UndoHost(props: { children?: ReactNode }): ReactElement {
  const { client } = useInbox()
  const { translator: tr } = useInboxUi()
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
    },
    [clear],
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
      {props.children}
      <div className="esp-inbox-undo-region" role="status" aria-live="polite">
        {pending ? (
          <div className="esp-inbox-undo">
            <span className="esp-inbox-undo-text">{tr.t('undo.archived', pending.length)}</span>
            <button type="button" className="esp-inbox-undo-button" onClick={undo}>
              {tr.t('undo.action')}
            </button>
          </div>
        ) : null}
      </div>
    </UndoContext.Provider>
  )
}
