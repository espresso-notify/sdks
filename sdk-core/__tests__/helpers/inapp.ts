import { sha256Hex } from '../../src/sha256'
import type { Bundle, BundleItem, InAppDocument } from '../../src/inapp/types'

export function doc(overrides: Partial<InAppDocument> = {}): InAppDocument {
  return {
    schema: 1,
    format: 'modal',
    dismiss: { mode: 'dismissible', backdrop: true },
    blocks: [{ id: 'b1', type: 'title', text: 't1' }, { id: 'b2', type: 'button', label: 'Ok', action: { type: 'dismiss' } }],
    data: { campaign: 'x' },
    ...overrides,
  } as InAppDocument
}

export interface Built {
  item: BundleItem
  text: string
}

/** A bundle item whose document text really hashes to its `content_hash`. */
export function item(id: string, overrides: Partial<BundleItem> = {}, document: InAppDocument = doc()): Built {
  const text = JSON.stringify(document)
  const hash = sha256Hex(text)
  return {
    text,
    item: {
      id,
      version: 1,
      content_hash: hash,
      content_url: `https://cdn.example.test/${hash}.json`,
      asset_urls: [],
      assets: {},
      kit: {},
      triggers: [{ type: 'session_start' }],
      targeting: {},
      controls: {},
      priority: 'normal',
      variant: '',
      control: false,
      state: null,
      conversion: null,
      ...overrides,
    },
  }
}

export function bundle(items: BundleItem[], overrides: Partial<Bundle> = {}): Bundle {
  return {
    version: 'v1',
    server_time: '2026-11-04T12:00:00Z',
    settings: { paused: false, min_interval_seconds: 30, daily_cap: null },
    campaigns: items,
    grants: [],
    ...overrides,
  }
}
