import { useEffect, useId, useRef } from 'react'
import type { KeyboardEvent, ReactElement } from 'react'

export interface ConfirmDialogProps {
  title: string
  body: string
  confirmLabel: string
  cancelLabel: string
  onConfirm: () => void
  onCancel: () => void
}

/** The question before a deletion that cannot be undone. The focus starts on Cancel, Tab stays inside, Escape cancels. */
export function ConfirmDialog(props: ConfirmDialogProps): ReactElement {
  const titleId = useId()
  const bodyId = useId()
  const box = useRef<HTMLDivElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const { onCancel } = props
  const opener = useRef<Element | null>(null)

  useEffect(() => {
    opener.current = document.activeElement
    if (cancel.current) cancel.current.focus()
    return () => {
      const el = opener.current as HTMLElement | null
      if (el && typeof el.focus === 'function' && document.contains(el)) el.focus()
    }
  }, [])

  const key = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') {
      event.stopPropagation()
      event.preventDefault()
      onCancel()
    } else if (event.key === 'Tab' && box.current) {
      const items = Array.from(box.current.querySelectorAll<HTMLElement>('button'))
      const first = items[0]
      const last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
  }

  return (
    <div className="esp-inbox-confirm-backdrop" onKeyDown={key}>
      <div ref={box} className="esp-inbox-confirm" role="alertdialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={bodyId}>
        <h3 id={titleId} className="esp-inbox-confirm-title">
          {props.title}
        </h3>
        <p id={bodyId} className="esp-inbox-confirm-body">
          {props.body}
        </p>
        <div className="esp-inbox-confirm-actions">
          <button ref={cancel} type="button" className="esp-inbox-button" onClick={onCancel}>
            {props.cancelLabel}
          </button>
          <button type="button" className="esp-inbox-button esp-inbox-button-danger" onClick={props.onConfirm}>
            {props.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
