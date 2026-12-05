// feature: inbox.api
//
// The stored copy of a person's inbox (cache and offline queue) does not outlive them across a restart (INB-19.4): a new client that is given another
// user, or an explicit `setUser(null)`, erases it, and so does `eraseInboxStorage` with no client at all. A client that merely starts with no user
// erases nothing, because the session of the app may still be loading.
import { createInboxClient, eraseInboxStorage } from '../src/inbox'
import { createMemoryStorage, StorageAdapter } from '../src/storage'
import { flushPromises } from './helpers/fakes'
import { makeClient } from './helpers/inbox'

function mapStorage() {
  const map = new Map<string, string>()
  const storage: StorageAdapter = { get: async (k) => map.get(k) ?? null, set: async (k, v) => void map.set(k, v), remove: async (k) => void map.delete(k) }
  return { map, storage }
}
const of = (map: Map<string, string>, user: string) => [...map.keys()].filter((k) => k.includes(`:${user}:`))
const tick = async () => {
  for (let i = 0; i < 10; i++) await flushPromises()
}

/** Run 1 of the app: ana reads her list, marks a message offline (it waits in the queue), and the process ends. */
async function firstRun() {
  const s = mapStorage()
  const h = makeClient({ storage: s.storage })
  await h.client.refresh()
  await tick()
  h.server.handler = () => {
    throw new TypeError('Failed to fetch')
  }
  void h.client.markRead('m1').catch(() => undefined)
  await h.clock.advance(1500)
  await tick()
  h.client.destroy()
  await tick()
  expect(of(s.map, 'ana')).toHaveLength(2)
  expect(s.map.get('espresso:inbox:v1:pk_test:ana:queue')).toContain('"m1"')
  return s
}

describe('the stored inbox of a person after a restart', () => {
  it.each([null, 'bia'])('control: setUser(%s) on the live client erases ana', async (next) => {
    const s = mapStorage()
    const h = makeClient({ storage: s.storage })
    await h.client.refresh()
    await tick()
    expect(of(s.map, 'ana').length).toBeGreaterThan(0)
    h.client.setUser(next)
    await tick()
    expect(of(s.map, 'ana')).toEqual([])
    h.client.destroy()
  })

  it.each<[string, string | null, string | null | undefined]>([
    ['a client with no user, then setUser(null)', null, null],
    ['a client made for bia', 'bia', undefined],
    ['a client with no user, then setUser(bia)', null, 'bia'],
    ['a client rebuilt with ana, then setUser(null)', 'ana', null],
  ])('%s leaves nothing of ana', async (_name, user, next) => {
    const s = await firstRun()
    const h = makeClient({ storage: s.storage, user })
    if (next !== undefined) h.client.setUser(next)
    await tick()
    expect(of(s.map, 'ana')).toEqual([])
    h.client.destroy()
  })

  it('a client that only starts with no user erases nothing: the session of the app may still be loading', async () => {
    const s = await firstRun()
    const h = makeClient({ storage: s.storage, user: null })
    await tick()
    expect(of(s.map, 'ana')).toHaveLength(2)
    h.client.setUser('ana')
    await tick()
    expect(s.map.get('espresso:inbox:v1:pk_test:ana:queue')).toBeDefined()
    expect(of(s.map, 'ana')).toHaveLength(2)
    h.client.destroy()
  })

  it('eraseInboxStorage with no client removes every stored key of the project and leaves another project alone', async () => {
    const s = await firstRun()
    const other = makeClient({ storage: s.storage, user: 'carla', extra: { projectKey: 'pk_other' } })
    await other.client.refresh()
    await tick()
    other.client.destroy()
    await eraseInboxStorage({ projectKey: 'pk_test', storage: s.storage })
    expect([...s.map.keys()].filter((k) => k.includes(':pk_test:'))).toEqual([])
    expect(of(s.map, 'carla').length).toBeGreaterThan(0)
  })

  it('eraseInboxStorage keeps the people named in `keep`', async () => {
    const s = await firstRun()
    await eraseInboxStorage({ projectKey: 'pk_test', storage: s.storage, keep: ['ana'] })
    expect(of(s.map, 'ana')).toHaveLength(2)
  })

  it('a damaged index names nobody and breaks nothing', async () => {
    const storage = createMemoryStorage()
    await storage.set('espresso:inbox:v1:pk_test:users', '{not json')
    await expect(eraseInboxStorage({ projectKey: 'pk_test', storage })).resolves.toBeUndefined()
    createInboxClient({ baseUrl: 'https://api.test', projectKey: 'pk_test', tokenSource: { get: async () => 'tok' }, storage, user: 'ana' }).destroy()
  })

  it('a person written again after an erase from elsewhere (another tab) is found by the next erase', async () => {
    const s = mapStorage()
    const h = makeClient({ storage: s.storage })
    await h.client.refresh()
    await tick()
    await eraseInboxStorage({ projectKey: 'pk_test', storage: s.storage })
    await h.client.refresh()
    await tick()
    expect(of(s.map, 'ana').length).toBeGreaterThan(0)
    h.client.destroy()
    await eraseInboxStorage({ projectKey: 'pk_test', storage: s.storage })
    expect(of(s.map, 'ana')).toEqual([])
  })
})
