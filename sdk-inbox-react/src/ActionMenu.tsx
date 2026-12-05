import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent, ReactElement } from 'react'

export interface MenuAction {
  key: string
  label: string
  danger?: boolean
  onSelect(): void
}

/**
 * A button with a menu of actions: the keyboard way to every action a gesture would do. The first action takes the focus on open, the arrows,
 * Home and End move, Escape closes and gives the focus back to the button, and a press outside closes.
 */
export function ActionMenu(props: { label: string; actions: MenuAction[]; className?: string }): ReactElement {
  const { label, actions } = props
  const menuId = useId()
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)

  const close = (refocus: boolean): void => {
    setOpen(false)
    if (refocus && trigger.current) trigger.current.focus()
  }

  useEffect(() => {
    if (!open) return undefined
    const down = (event: Event): void => {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', down)
    return () => document.removeEventListener('pointerdown', down)
  }, [open])

  useEffect(() => {
    if (open && root.current) {
      const first = root.current.querySelector<HTMLElement>('[role="menuitem"]')
      if (first) first.focus()
    }
  }, [open])

  const onKey = (event: KeyboardEvent<HTMLUListElement>): void => {
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]'))
    const at = items.indexOf(document.activeElement as HTMLElement)
    const go = (i: number): void => {
      event.preventDefault()
      items[(i + items.length) % items.length].focus()
    }
    if (event.key === 'ArrowDown') go(at + 1)
    else if (event.key === 'ArrowUp') go(at - 1)
    else if (event.key === 'Home') go(0)
    else if (event.key === 'End') go(items.length - 1)
    else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      close(true)
    } else if (event.key === 'Tab') setOpen(false)
  }

  return (
    <div ref={root} className={['esp-inbox-item-menu', props.className].filter(Boolean).join(' ')}>
      <button
        ref={trigger}
        type="button"
        className="esp-inbox-icon-button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" focusable="false">
          <circle cx="9" cy="3.5" r="1.6" fill="currentColor" />
          <circle cx="9" cy="9" r="1.6" fill="currentColor" />
          <circle cx="9" cy="14.5" r="1.6" fill="currentColor" />
        </svg>
      </button>
      {open ? (
        <ul id={menuId} className="esp-inbox-menu" role="menu" aria-label={label} onKeyDown={onKey}>
          {actions.map((a) => (
            <li key={a.key} role="none">
              <button
                type="button"
                role="menuitem"
                className={['esp-inbox-menu-item', a.danger ? 'esp-inbox-menu-item-danger' : ''].filter(Boolean).join(' ')}
                onClick={() => {
                  close(true)
                  a.onSelect()
                }}
              >
                {a.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
