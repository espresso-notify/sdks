// The inbox of the client, loaded the first time `client.inbox` is used (src/inbox.ts is the small part an app always carries).
// The calls go out through the transport of the SDK like every other call (the key, the SDK header, the consent gate, request signing). The token comes
// from the identity token provider and its single renewal; it is asked for every call and never stored, logged or queued here.
import { createInboxClient } from './core/inbox'
import type { InboxClient } from './core/inbox'
import { eraseDeviceInbox } from './core/inbox/erase'
import { createStorageAdapter } from './core/storage'
import { apiFetch } from './inapp/network'
import type { InboxApi, InboxEnv, NativeInboxOptions } from './inbox'

const ORIGIN_HELP = 'origin_not_allowed: add the origin of this app to the allowed origins of the project in the dashboard.'
const CALLS = 'refresh loadMore summary counts markSeen markRead markUnread archive unarchive remove click markAllSeen markAllRead archiveRead archiveAll removeAll getConfig hint'.split(' ')

/** Erases the stored inbox of every person but `keep`, with or without a client. */
export async function eraseStored(storage: InboxEnv['asyncStorage'] extends () => infer S ? S : never, projectKey: string, keep?: string | null): Promise<void> {
  if (storage && typeof storage.getItem === 'function' && typeof storage.setItem === 'function') await eraseDeviceInbox(storage as never, projectKey, [keep])
}

export function createInboxImpl(options: NativeInboxOptions): InboxApi {
  const c = options.client
  // The person the inbox shows: the identified user, when the app can prove it (a provider, or a token passed to identify).
  const user = (): string | undefined => {
    const id = c.devices._currentExternalId()
    return id && (c.devices._identityTokenProvider !== null || c.devices._identityTokenOf()) ? id : undefined
  }
  const storage = options.asyncStorage()
  const state = options.appState()
  // The person the inbox was given last. `setUser(null)` is a sign out and erases what is stored, so it goes only after a person: an app that has
  // identified nobody yet since it opened says nothing.
  let given = user() ?? null
  const follow = (): void => {
    const next = user() ?? null
    if (next === null && given === null) return
    given = next
    client.setUser(next)
  }
  const client: InboxClient = createInboxClient({
    baseUrl: c.baseURL,
    projectKey: c.projectId,
    fetch: apiFetch(c._transport, c.baseURL),
    tokenSource: {
      get: async () => {
        const id = user()
        if (!id) return null
        const kept = c.devices._identityTokenOf()
        if (kept) return kept
        try {
          return await c.devices._renewIdentityTokenForInApp()
        } catch {
          return null
        }
      },
      renew: () => c.devices._renewIdentityTokenForInApp(),
    },
    user: given,
    storage: storage && typeof storage.getItem === 'function' && typeof storage.setItem === 'function' ? createStorageAdapter(storage as never) : undefined,
    lifecycle: (handlers) => {
      if (!state || typeof state.addEventListener !== 'function') return () => undefined
      let previous = state.currentState || 'active'
      const subscription = state.addEventListener('change', (next: string) => {
        if (next === 'active' && previous !== 'active') handlers.foreground()
        else if (next !== 'active' && previous === 'active') handlers.background()
        previous = next
      })
      return () => {
        if (subscription && typeof subscription.remove === 'function') subscription.remove()
      }
    },
  })
  // A push received with the app open tells the core that fresh data may be waiting; the client cleans it up with its other listeners.
  try {
    c._trackingUnsubscribes.push(c._displayAdapter.onReceived(() => void client.hint('push_received')))
  } catch {
    // An adapter that cannot listen leaves the foreground hint.
  }

  // Every change of the user of the client goes through this hook (`Devices._inApp` in src/index.ts): register, identify, unregister, forgetDevice, wipeLocalData.
  const hook = c.devices._inApp
  if (hook) {
    const identityChanged = hook.identityChanged
    hook.identityChanged = (externalId, incoming) => {
      identityChanged.call(hook, externalId, incoming)
      follow()
    }
  }

  const api: Record<string, unknown> = { subscribe: client.subscribe, getSnapshot: client.getSnapshot }
  for (const name of CALLS) {
    api[name] = async (...args: unknown[]) => {
      follow()
      try {
        return await (client as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>)[name](...args)
      } catch (error) {
        // The one 403 whose fix is on the integrator's side says so; the `code` stays what the API sent.
        if (error && (error as { code?: unknown }).code === 'origin_not_allowed') (error as Error).message = ORIGIN_HELP
        throw error
      }
    }
  }
  return api as unknown as InboxApi
}
