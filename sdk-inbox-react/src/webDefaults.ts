import { createStorageAdapter } from '@espresso-notify/core'
import type { ChannelFactory, LifecycleHooks, StorageAdapter } from '@espresso-notify/core/inbox'

/** What the browser gives the inbox core: where the cache lives, how tabs talk, and when the page comes back to the foreground. */
export interface WebDefaults {
  storage?: StorageAdapter
  broadcast?: ChannelFactory
  lifecycle?: LifecycleHooks
}

/**
 * The browser pieces for the inbox: `localStorage` for the cache and the offline queue, `BroadcastChannel` to share state between tabs, and
 * `visibilitychange` and `online` for the foreground hints. Nothing is read when the module is imported: the globals are touched only here, when
 * this function runs in a browser. In a server render (no `window`) it returns `{}` and the inbox works from memory.
 */
export function webDefaults(win?: Window): WebDefaults {
  const w: Window | undefined = win || (typeof window === 'undefined' ? undefined : window)
  if (!w) return {}
  const out: WebDefaults = {}
  try {
    if (w.localStorage) out.storage = createStorageAdapter(w.localStorage)
  } catch {
    // Blocked site data: the core falls back to memory.
  }
  const Channel = (w as unknown as { BroadcastChannel?: new (name: string) => ReturnType<ChannelFactory> }).BroadcastChannel
  if (Channel) out.broadcast = (name) => new Channel(name)
  const doc = w.document
  if (doc) {
    out.lifecycle = (handlers) => {
      const onVisibility = (): void => (doc.visibilityState === 'hidden' ? handlers.background() : handlers.foreground())
      const onOnline = (): void => handlers.online()
      doc.addEventListener('visibilitychange', onVisibility)
      w.addEventListener('online', onOnline)
      return () => {
        doc.removeEventListener('visibilitychange', onVisibility)
        w.removeEventListener('online', onOnline)
      }
    }
  }
  return out
}
