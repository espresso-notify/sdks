import { useState } from 'react'
import type { ReactElement, ReactNode } from 'react'
import type { InboxMessage } from '@espresso-notify/core/inbox'
import { InboxBell } from './InboxBell'
import type { InboxBellProps } from './InboxBell'
import { InboxSheet } from './InboxSheet'

export interface InboxBellSheetProps extends Omit<InboxBellProps, 'onPress' | 'expanded' | 'zeroBadge'> {
  /** What the sheet shows under its header. Absent: the tabs and the list of the inbox. */
  children?: ReactNode
  /** The app owns the navigation when a row is activated. */
  onAction?: (message: InboxMessage) => void
  /** Called when the bell is pressed, before the sheet opens. */
  onOpen?: () => void
}

/** The bell and the sheet it opens, wired together: the badge reads zero while the sheet is open and the messages are being marked seen. */
export function InboxBellSheet(props: InboxBellSheetProps): ReactElement {
  const { children, onOpen, onAction, ...bell } = props
  const [open, setOpen] = useState(false)
  return (
    <>
      <InboxBell
        {...bell}
        expanded={open}
        zeroBadge={open}
        onPress={() => {
          if (onOpen) onOpen()
          setOpen(true)
        }}
      />
      <InboxSheet open={open} onClose={() => setOpen(false)} onAction={onAction}>
        {children}
      </InboxSheet>
    </>
  )
}
