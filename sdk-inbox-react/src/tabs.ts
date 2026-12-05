import type { InboxBulkFilter, InboxConfig, InboxFilter } from '@espresso-notify/core/inbox'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useInbox } from './provider'
import { useInboxUi } from './ui'

export interface InboxTab {
  id: string
  label: string
  filter: InboxFilter
}

/** The feed of the core that holds the messages when there is no tab bar. */
export const ALL_FEED = 'all'

/** The name of a tab in the language of the UI: the full tag, the tag in lowercase (the key the API takes for `zh-Hans` and `zh-Hant` is `zh-hans` and `zh-hant`), the short one, then English, then the first the project wrote. */
export function tabLabel(names: Record<string, string>, language: string, fallback: string): string {
  const short = language.split('-')[0]
  return names[language] || names[language.toLowerCase()] || names[short] || names.en || names['en-US'] || Object.values(names).find(Boolean) || fallback
}

export function tabsOf(config: InboxConfig | null, language: string, fallback: string): InboxTab[] {
  if (!config) return []
  return config.tabs.map((t) => ({ id: t.id, label: tabLabel(t.names || {}, language, fallback), filter: t.filter || {} }))
}

export interface InboxTabsState {
  tabs: InboxTab[]
  /** False when there is one tab or none: the bar is not drawn and the list shows the single feed (INB-21). */
  show: boolean
  selected: string
  select(id: string): void
  /** The feed of the core the list shows. */
  feedId: string
  filter: InboxFilter
  /** What a bulk action on this tab sends: its categories and severities. */
  bulkFilter: InboxBulkFilter | undefined
}

/** The tabs of the project and which one is selected. A tab that disappears from the settings sends the selection back to the first. */
export function useInboxTabs(): InboxTabsState {
  const { config } = useInbox()
  const { translator: tr } = useInboxUi()
  const tabs = useMemo(() => tabsOf(config, tr.language, tr.t('tabs.all')), [config, tr])
  const [chosen, setChosen] = useState<string | null>(null)
  const show = tabs.length > 1
  const current = tabs.find((t) => t.id === chosen) || tabs[0]
  useEffect(() => {
    if (chosen && !tabs.some((t) => t.id === chosen)) setChosen(null)
  }, [chosen, tabs])
  const select = useCallback((id: string) => setChosen(id), [])
  const filter = show && current ? current.filter : { state: 'active' as const }
  const bulkFilter = show && current && (current.filter.category || current.filter.severity) ? { category: current.filter.category, severity: current.filter.severity } : undefined
  return { tabs, show, selected: current ? current.id : '', select, feedId: show && current ? current.id : ALL_FEED, filter, bulkFilter }
}
