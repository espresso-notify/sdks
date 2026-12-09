/**
 * @jest-environment node
 */
// feature: inbox.api
//
// `client.inbox` on the React Native client (INB-20.1 to INB-20.7). The real client runs against fakes of react-native, expo-notifications, AsyncStorage
// and the transport; the transport answers with the stateful fake of the six inbox routes that the core tests use. The tests read what the client sends and
// what it keeps; they never read the code that builds either.
import { FEED, boot, failure, signedIn, sleep, until } from './helpers/inboxClient'

export {}

const CALLS = ['refresh', 'loadMore', 'summary', 'counts', 'markSeen', 'markRead', 'markUnread', 'archive', 'unarchive', 'remove', 'click', 'markAllSeen', 'markAllRead', 'archiveRead', 'archiveAll', 'removeAll', 'getConfig', 'hint']

afterEach(() => {
  jest.restoreAllMocks()
})

describe('a person who is not identified (INB-20.3)', () => {
  it('rejects every method with inbox_not_identified and sends nothing to the inbox routes', async () => {
    const b = boot({ provider: async () => 'tok-1' })
    for (const name of CALLS) {
      const args = name === 'counts' ? [[]] : name === 'removeAll' ? [{ confirm: true }] : name === 'hint' ? ['manual'] : /^(mark[A-Z][a-z]+|archive|unarchive|remove|click)$/.test(name) && !/All|Read$/.test(name) ? ['m1'] : []
      if (name === 'hint') {
        await expect(b.client.inbox[name](...args)).resolves.toBeUndefined()
        continue
      }
      const error = await failure(b.client.inbox[name](...args))
      expect({ name, code: error.code, status: error.status }).toEqual({ name, code: 'inbox_not_identified', status: 0 })
    }
    expect(b.inboxCalls()).toEqual([])
  })

  it('rejects the same way when the user is identified but the app has no provider and passed no token', async () => {
    const b = boot()
    await signedIn(b)
    const error = await failure(b.client.inbox.refresh())
    expect(error.code).toBe('inbox_not_identified')
    expect(b.inboxCalls()).toEqual([])
  })

  it('works without a provider when identify carried the token', async () => {
    const b = boot()
    await signedIn(b, 'user-a', 'tok-1')
    await b.client.inbox.refresh()
    expect(b.client.inbox.getSnapshot().feeds[FEED].items.length).toBe(5)
    expect(b.inboxCalls().every((c) => c.headers['X-Identity-Token'] === 'tok-1')).toBe(true)
  })

  it('has an empty snapshot before the core loads, and subscribe works from the start', () => {
    const b = boot()
    const first = b.client.inbox.getSnapshot()
    expect(first).toEqual({ feeds: {}, unseen: 0, unread: 0, badge: 0, capped: false, counts: {}, status: 'idle', error: null })
    expect(b.client.inbox.getSnapshot()).toBe(first)
    const off = b.client.inbox.subscribe(() => undefined)
    expect(typeof off).toBe('function')
    off()
  })

  it('never calls a listener that unsubscribed before the core loaded', async () => {
    const b = boot()
    const listener = jest.fn()
    b.client.inbox.subscribe(listener)()
    await sleep(60)
    expect(listener).not.toHaveBeenCalled()
  })
})

describe('the list, the badge and the renewal', () => {
  it('lists, marks read and lowers the badge, and the token comes from the provider once', async () => {
    const provider = jest.fn(async () => 'tok-1')
    const b = boot({ provider })
    await signedIn(b)
    await b.client.inbox.refresh()
    const snap = b.client.inbox.getSnapshot()
    expect(snap.feeds[FEED].items.map((m: any) => m.id)).toEqual(['m1', 'm2', 'm3', 'm4', 'm5'])
    expect(snap.unread).toBe(5)
    await b.client.inbox.markRead('m1')
    expect(b.client.inbox.getSnapshot().unread).toBe(4)
    expect(provider).toHaveBeenCalledTimes(1)
  })

  it('renews an expired token once, without the app noticing', async () => {
    let issued = 0
    const provider = jest.fn(async () => (issued++ === 0 ? 'tok-1' : 'tok-2'))
    const b = boot({ provider })
    b.api.valid = new Set(['tok-2'])
    await signedIn(b)
    await b.client.inbox.refresh()
    expect(b.client.inbox.getSnapshot().feeds[FEED].items.length).toBe(5)
    const pages = b.inboxCalls().filter((c) => c.path === '/v1/inbox/messages')
    expect(pages.map((c) => c.headers['X-Identity-Token'])).toEqual(['tok-1', 'tok-2'])
    expect(provider.mock.calls.length).toBeLessThanOrEqual(2)
  })

  it('goes out through the transport of the SDK, never through a fetch of its own', async () => {
    const b = boot({ provider: async () => 'tok-1' })
    const calls: string[] = []
    ;(global as any).fetch = jest.fn(async (url: string) => void calls.push(url))
    await signedIn(b)
    await b.client.inbox.refresh()
    expect(calls).toEqual([])
    expect(b.inboxCalls().length).toBeGreaterThan(0)
  })

  it('notifies the subscribers once the snapshot changes', async () => {
    const b = boot({ provider: async () => 'tok-1' })
    await signedIn(b)
    const seen: number[] = []
    b.client.inbox.subscribe(() => seen.push(b.client.inbox.getSnapshot().unread))
    await b.client.inbox.refresh()
    await until(() => seen.includes(5))
    expect(seen[seen.length - 1]).toBe(5)
  })
})

describe('a change of user clears the inbox (INB-20.4)', () => {
  it('identify with another externalId drops the list, the cache and the memory of the first person', async () => {
    const b = boot({ provider: async () => 'tok-1', asyncStorage: true })
    await signedIn(b, 'user-a')
    await b.client.inbox.refresh()
    await until(() => [...b.asyncStorage!.map.keys()].some((k) => k.startsWith('espresso:inbox:v1:') && k.endsWith(':cache')))
    const keyOfA = [...b.asyncStorage!.map.keys()].find((k) => k.startsWith('espresso:inbox:v1:') && k.endsWith(':cache'))!
    expect(keyOfA).toContain('user-a')
    await signedIn(b, 'user-b')
    expect(b.client.inbox.getSnapshot().feeds[FEED].items).toEqual([])
    expect(b.client.inbox.getSnapshot().unread).toBe(0)
    await until(() => !b.asyncStorage!.map.has(keyOfA))
  })

  it('unregister (the logout) clears the inbox and later calls reject without a request', async () => {
    const b = boot({ provider: async () => 'tok-1' })
    await signedIn(b)
    await b.client.inbox.refresh()
    await b.client.devices.unregister()
    expect(b.client.inbox.getSnapshot().feeds).toEqual({})
    const before = b.inboxCalls().length
    const error = await failure(b.client.inbox.refresh())
    expect(error.code).toBe('inbox_not_identified')
    expect(b.inboxCalls().length).toBe(before)
  })

  it('wipeLocalData clears the inbox too', async () => {
    const b = boot({ provider: async () => 'tok-1' })
    await signedIn(b)
    await b.client.inbox.refresh()
    await b.client.wipeLocalData()
    expect(b.client.inbox.getSnapshot().feeds).toEqual({})
    expect((await failure(b.client.inbox.summary())).code).toBe('inbox_not_identified')
  })
})

describe('the 403 answers (INB-20.5)', () => {
  it('inbox_disabled rejects with the code and is asked once', async () => {
    const b = boot({ provider: async () => 'tok-1' })
    b.api.disabled = 'inbox_disabled'
    await signedIn(b)
    const error = await failure(b.client.inbox.refresh())
    expect(error.code).toBe('inbox_disabled')
    expect(error.status).toBe(403)
    expect(b.inboxCalls().filter((c) => c.path === '/v1/inbox/messages')).toHaveLength(1)
  })

  it('origin_not_allowed keeps the code and tells the integrator to add the origin to the project', async () => {
    const b = boot({ provider: async () => 'tok-1' })
    b.api.disabled = 'origin_not_allowed'
    await signedIn(b)
    const error = await failure(b.client.inbox.refresh())
    expect(error.code).toBe('origin_not_allowed')
    expect(error.message).toMatch(/add the origin of this app to the allowed origins of the project/)
    expect(b.inboxCalls().filter((c) => c.path === '/v1/inbox/messages')).toHaveLength(1)
  })
})

describe('the hints (INB-20.2)', () => {
  it('a push received with the app open refreshes the inbox', async () => {
    const b = boot({ provider: async () => 'tok-1' })
    await signedIn(b)
    await b.client.inbox.refresh()
    const before = b.inboxCalls().length
    b.api.rows.push({ ...b.api.rows[0], id: 'm9' })
    b.push()
    await until(() => b.client.inbox.getSnapshot().feeds[FEED].items.some((m: any) => m.id === 'm9'))
    expect(b.inboxCalls().length).toBeGreaterThan(before)
  })

  it('coming back to the foreground refreshes it, and a backgrounded app asks for nothing', async () => {
    const b = boot({ provider: async () => 'tok-1' })
    await signedIn(b)
    await b.client.inbox.refresh()
    b.app.fire('background')
    const before = b.inboxCalls().length
    b.api.rows.push({ ...b.api.rows[0], id: 'm8' })
    await b.client.inbox.hint('push_received')
    expect(b.inboxCalls().length).toBe(before)
    b.app.fire('active')
    await until(() => b.client.inbox.getSnapshot().feeds[FEED].items.some((m: any) => m.id === 'm8'))
  })
})

describe('the storage of the app', () => {
  it('without AsyncStorage the cache stays in memory and nothing throws', async () => {
    const b = boot({ provider: async () => 'tok-1' })
    await signedIn(b)
    await b.client.inbox.refresh()
    await b.client.inbox.markRead('m1')
    expect(b.client.inbox.getSnapshot().unread).toBe(4)
  })

  it('with AsyncStorage the cache is kept per project and user, and never holds the token', async () => {
    const b = boot({ provider: async () => 'tok-1', asyncStorage: true })
    await signedIn(b)
    await b.client.inbox.refresh()
    await until(() => b.asyncStorage!.map.size > 0)
    const keys = [...b.asyncStorage!.map.keys()]
    expect(keys.every((k) => k.startsWith('espresso:inbox:v1:'))).toBe(true)
    expect(keys.some((k) => k.includes('tok-1'))).toBe(false)
    expect(b.asyncStorage!.written.join('\n')).not.toContain('tok-1')
  })
})

describe('what never leaves the app (INB-20.6, INB-20.7)', () => {
  it('logs neither a token, a title nor a body', async () => {
    const b = boot({ provider: async () => 'tok-1', asyncStorage: true })
    await signedIn(b)
    await b.client.inbox.refresh()
    await b.client.inbox.markRead('m1')
    await sleep(30)
    for (const needle of ['tok-1', 'Title 1', 'Body 1']) expect(b.logs.join('\n')).not.toContain(needle)
  })

  it('sends the token only in the identity header, never in a URL', async () => {
    const b = boot({ provider: async () => 'tok-1' })
    await signedIn(b)
    await b.client.inbox.refresh()
    const call = b.inboxCalls()[0]
    expect(call.headers['X-Identity-Token']).toBe('tok-1')
    expect(call.url).not.toContain('tok-1')
  })
})
