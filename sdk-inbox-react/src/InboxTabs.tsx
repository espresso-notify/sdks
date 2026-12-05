import { useRef } from 'react'
import type { KeyboardEvent, ReactElement } from 'react'
import type { InboxSlots } from './slots'
import { useInbox } from './provider'
import { useSlots } from './slots'
import type { InboxTab } from './tabs'
import { useInboxCounts } from './useInboxCounts'
import { useInboxUi } from './ui'

export interface InboxTabsProps extends Pick<InboxSlots, 'renderTabs'> {
  tabs: InboxTab[]
  /** The id of the selected tab. */
  value: string
  onChange: (id: string) => void
  /** The id of the element the tabs control (the list), for `aria-controls`. */
  controls?: string
}

const COUNT_MAX = 99

/**
 * The tab bar: one button per tab with its count, a roving focus moved by the arrow keys, and a row that scrolls inside its own container when the
 * tabs do not fit. It is not drawn when there is one tab. A count that failed shows no number (INB-21.13).
 */
export function InboxTabs(props: InboxTabsProps): ReactElement | null {
  const { tabs, value, onChange } = props
  const { badgeMode } = useInbox()
  const { translator: tr } = useInboxUi()
  const filters = tabs.map((t) => ({ name: t.id, ...t.filter }))
  const { counts, failed } = useInboxCounts(tabs.length > 1 ? filters : [])
  const fromContext = useSlots().renderTabs
  const slot = props.renderTabs || fromContext
  const refs = useRef<Record<string, HTMLButtonElement | null>>({})
  if (tabs.length <= 1) return null
  if (slot) return <>{slot({ tabs, selected: value, select: onChange, counts, failed })}</>

  const move = (event: KeyboardEvent<HTMLButtonElement>): void => {
    const at = tabs.findIndex((t) => t.id === value)
    const rtl = tr.dir === 'rtl'
    let next = -1
    if (event.key === 'ArrowRight') next = at + (rtl ? -1 : 1)
    else if (event.key === 'ArrowLeft') next = at + (rtl ? 1 : -1)
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = tabs.length - 1
    else return
    event.preventDefault()
    const tab = tabs[(next + tabs.length) % tabs.length]
    onChange(tab.id)
    const el = refs.current[tab.id]
    if (el) el.focus()
  }

  return (
    <div className="esp-inbox-tabs" role="tablist" aria-label={tr.t('tabs.label')}>
      {tabs.map((tab) => {
        const selected = tab.id === value
        const n = counts[tab.id] ? counts[tab.id][badgeMode] : 0
        return (
          <button
            key={tab.id}
            ref={(el) => {
              refs.current[tab.id] = el
            }}
            type="button"
            role="tab"
            id={`esp-inbox-tab-${tab.id}`}
            className="esp-inbox-tab"
            aria-selected={selected}
            aria-controls={props.controls}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={move}
          >
            <span className="esp-inbox-tab-label">{tab.label}</span>
            {n > 0 ? (
              <>
                <span className="esp-inbox-tab-count" aria-hidden="true">
                  {n > COUNT_MAX ? `${tr.number(COUNT_MAX)}+` : tr.number(n)}
                </span>
                <span className="esp-inbox-vh">{`, ${tr.t('tabs.count', n)}`}</span>
              </>
            ) : null}
          </button>
        )
      })}
    </div>
  )
}
