/**
 * @jest-environment jsdom
 */
// The storage by injection, the wipe on logout and the sync between tabs (INB-18.5, INB-19.3 to INB-19.6). Two tabs share the hub of a fake
// BroadcastChannel inside jsdom, which has none of its own: the core takes the factory from the host.
import { createMemoryStorage, createStorageAdapter, resilientStorage } from '../src/storage'
import { createCleanup, scopeStorage, storageScope } from '../src/storage-scoped'
import { createBroadcastSync } from '../src/sync'
import { ChannelHub } from './helpers/channels'
import { FakeClock, FakeServer, flushPromises } from './helpers/fakes'

describe('the storage adapter is an interface with get, set and remove (INB-19.6)', () => {
  it('a Storage-like and an AsyncStorage-like object become adapters that round-trip a value', async () => {
    const map = new Map<string, string>()
    const sync = createStorageAdapter({ getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k) })
    const amap = new Map<string, string>()
    const asy = createStorageAdapter({ getItem: async (k) => amap.get(k) ?? null, setItem: async (k, v) => void amap.set(k, v), removeItem: async (k) => void amap.delete(k) })
    for (const adapter of [sync, asy]) {
      await adapter.set('a', '{"x":1}')
      expect(await adapter.get('a')).toBe('{"x":1}')
      await adapter.remove('a')
      expect(await adapter.get('a')).toBeNull()
    }
    expect(Object.keys(createMemoryStorage()).sort()).toEqual(['get', 'remove', 'set'])
  })
})

describe('a storage that throws keeps the inbox working in memory (INB-19.5)', () => {
  const failing = () => ({
    getItem: () => {
      throw new Error('SecurityError')
    },
    setItem: () => {
      throw new Error('QuotaExceededError')
    },
    removeItem: () => {
      throw new Error('SecurityError')
    },
  })

  it('the adapter built over a blocked Storage reads back what it wrote, and never throws', async () => {
    const adapter = createStorageAdapter(failing())
    await expect(adapter.set('k', 'v')).resolves.toBeUndefined()
    expect(await adapter.get('k')).toBe('v')
    await expect(adapter.remove('k')).resolves.toBeUndefined()
    expect(await adapter.get('k')).toBeNull()
  })

  it('the scoped storage over it behaves the same, and a clear does not throw', async () => {
    const scoped = scopeStorage(resilientStorage({ get: async () => { throw new Error('x') }, set: async () => { throw new Error('x') }, remove: async () => { throw new Error('x') } }), 'p:', ['cache'])
    await scoped.set('cache', '1')
    expect(await scoped.get('cache')).toBe('1')
    await expect(scoped.clear()).resolves.toBeUndefined()
    expect(await scoped.get('cache')).toBeNull()
  })
})

describe('the keys of one person and the wipe on logout (INB-19.4)', () => {
  it('derives the prefix from the project and the user, so two users do not share a key', () => {
    expect(storageScope('espresso:inbox', 'pk_a', 'user-1')).not.toBe(storageScope('espresso:inbox', 'pk_a', 'user-2'))
    expect(storageScope('espresso:inbox', 'pk_a', 'user-1')).not.toBe(storageScope('espresso:inbox', 'pk_b', 'user-1'))
    expect(storageScope('espresso:inbox', 'pk_a', 'a:b')).not.toBe(storageScope('espresso:inbox', 'pk_a', 'a'))
  })

  it('clear removes the names of that person and leaves another person alone', async () => {
    const root = createMemoryStorage()
    const seen: string[] = []
    const spy = { ...root, set: async (k: string, v: string) => { seen.push(k); await root.set(k, v) } }
    const one = scopeStorage(spy, storageScope('esp', 'pk', 'one'), ['cache', 'queue'])
    const two = scopeStorage(spy, storageScope('esp', 'pk', 'two'), ['cache', 'queue'])
    await one.set('cache', 'A')
    await one.set('queue', 'B')
    await two.set('cache', 'C')
    await one.clear()
    expect(await one.get('cache')).toBeNull()
    expect(await one.get('queue')).toBeNull()
    expect(await two.get('cache')).toBe('C')
    expect(seen.every((k) => k.startsWith('esp:pk:'))).toBe(true)
  })

  it('refuses a name that is not on its list, so nothing outside the wipe is written', async () => {
    const root = createMemoryStorage()
    const scoped = scopeStorage(root, 'p:', ['cache'])
    await scoped.set('token', 'SECRET')
    expect(await root.get('p:token')).toBeNull()
    expect(await scoped.get('token')).toBeNull()
  })

  it('runs the cleanup hooks once, in order, and a hook that throws does not stop the others', async () => {
    const cleanup = createCleanup()
    const log: string[] = []
    cleanup.add(() => void log.push('cache'))
    cleanup.add(() => {
      throw new Error('boom')
    })
    cleanup.add(async () => void log.push('queue'))
    await cleanup.run()
    await cleanup.run()
    expect(log).toEqual(['cache', 'queue'])
  })
})

describe('two tabs of the same user share the state without a network request (INB-18.5)', () => {
  function tabs(n = 2) {
    const clock = new FakeClock()
    const hub = new ChannelHub()
    const server = new FakeServer()
    const ports = clock.ports({ fetch: server.fetch })
    const list = Array.from({ length: n }, () => createBroadcastSync({ factory: hub.factory, name: 'espresso:inbox:pk:user', ports }))
    return { clock, hub, server, list }
  }

  it('a message posted in one tab reaches the other with its payload, in the same turn, with no request', async () => {
    const { list, server } = tabs()
    const heard: Array<[string, unknown]> = []
    list[1].onMessage((t, p) => heard.push([t, p]))
    await flushPromises()
    list[0].post('state', { unread: 4, ids: ['a', 'b'] })
    await flushPromises()
    expect(heard).toEqual([['state', { unread: 4, ids: ['a', 'b'] }]])
    expect(server.calls).toHaveLength(0)
  })

  it('the sender does not hear itself and the handler can be removed', async () => {
    const { list } = tabs()
    const own: string[] = []
    const off = list[0].onMessage((t) => own.push(t))
    const other: string[] = []
    const off1 = list[1].onMessage((t) => other.push(t))
    list[0].post('a')
    await flushPromises()
    off1()
    list[0].post('b')
    await flushPromises()
    off()
    expect(own).toEqual([])
    expect(other).toEqual(['a'])
  })

  it('only one visible tab is the leader that refreshes for a hint', async () => {
    const { list } = tabs(3)
    await flushPromises()
    expect(list.filter((t) => t.isLeader())).toHaveLength(1)
    expect(list.find((t) => t.isLeader())!.id).toBe([...list].map((t) => t.id).sort()[0])
  })

  it('a hidden tab never leads, and the leadership passes to a visible one', async () => {
    const { list } = tabs(2)
    await flushPromises()
    const leader = list.find((t) => t.isLeader())!
    const other = list.find((t) => t !== leader)!
    leader.setVisible(false)
    await flushPromises()
    expect(leader.isLeader()).toBe(false)
    expect(other.isLeader()).toBe(true)
  })

  it('when the leader closes, the other tab leads at once', async () => {
    const { list } = tabs(2)
    await flushPromises()
    const leader = list.find((t) => t.isLeader())!
    const other = list.find((t) => t !== leader)!
    expect(other.isLeader()).toBe(false)
    leader.close()
    await flushPromises()
    expect(other.isLeader()).toBe(true)
  })

  it('when the leader freezes without a goodbye, the other tab leads once its heartbeat is 25 seconds old', async () => {
    const { list, clock, hub } = tabs(2)
    await flushPromises()
    const leaderIndex = list.findIndex((t) => t.isLeader())
    const other = list[1 - leaderIndex]
    hub.muted.add(hub.created[leaderIndex])
    await clock.advance(20_000)
    expect(other.isLeader()).toBe(false)
    await clock.advance(10_000)
    expect(other.isLeader()).toBe(true)
  })

  it('works without a BroadcastChannel: the tab leads when visible and nothing throws', () => {
    const clock = new FakeClock()
    const none = createBroadcastSync({ name: 'x', ports: clock.ports() })
    expect(none.isLeader()).toBe(true)
    expect(() => none.post('a')).not.toThrow()
    const broken = createBroadcastSync({
      factory: () => {
        throw new Error('no channel')
      },
      name: 'x',
      ports: clock.ports(),
    })
    expect(broken.isLeader()).toBe(true)
    expect(() => broken.close()).not.toThrow()
  })
})
