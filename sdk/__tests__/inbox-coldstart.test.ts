/**
 * @jest-environment node
 */
// feature: inbox.api
//
// The stored inbox of a person does not outlive them across a cold start (INB-19.4): `unregister`, `identify` of another user, `register` of another
// user, `wipeLocalData` and `forgetDevice` of a new process erase it, whether or not that process ever touched `client.inbox`. Opening the app and
// reading `client.inbox` before anyone is identified erases nothing.
import { FakeStore, boot, failure, signedIn, sleep, until } from './helpers/inboxClient'

export {}

afterEach(() => jest.restoreAllMocks())
const provider = async () => 'tok-1'
const ofA = (s: FakeStore) => [...s.map.keys()].filter((k) => k.startsWith('espresso:inbox:') && k.includes(':user-a:'))

async function firstRun() {
  const stores = { a: new FakeStore(), k: new FakeStore() }
  const b = boot({ provider, stores })
  await signedIn(b, 'user-a')
  await b.client.inbox.refresh()
  await until(() => ofA(stores.a).length > 0)
  b.client.destroy()
  await sleep(30)
  return stores
}

// Each case starts a first run and waits for what it stores; a loaded machine needs more than the default.
jest.setTimeout(30_000)

describe('client.inbox after a cold start', () => {
  it.each([
    ['unregister()', async (b: any) => { await b.client.devices.unregister() }],
    ['inbox touched, then unregister()', async (b: any) => { await b.client.inbox.hint('manual'); await b.client.devices.unregister() }],
    ['identify(B) then inbox used', async (b: any) => { await signedIn(b, 'user-b'); await b.client.inbox.refresh() }],
    ['inbox touched, identify(B)', async (b: any) => { await b.client.inbox.hint('manual'); await signedIn(b, 'user-b'); await b.client.inbox.refresh() }],
    ['wipeLocalData()', async (b: any) => { await b.client.wipeLocalData() }],
    ['forgetDevice()', async (b: any) => { await b.client.devices.forgetDevice() }],
    ['inbox touched, wipeLocalData()', async (b: any) => { await b.client.inbox.hint('manual'); await b.client.wipeLocalData() }],
    ['register({ user: B })', async (b: any) => { await b.client.devices.register({ user: { externalId: 'user-b', name: 'B' } }) }],
  ])('after a cold start, %s leaves nothing of A', async (_n, act) => {
    const stores = await firstRun()
    const b = boot({ provider, stores })
    await act(b)
    await until(() => ofA(stores.a).length === 0)
    expect(ofA(stores.a)).toEqual([])
    b.client.destroy()
  })
  it('the inbox read before anyone is identified keeps the copy, and the same person finds it again', async () => {
    const stores = await firstRun()
    const b = boot({ provider, stores })
    expect((await failure(b.client.inbox.refresh())).code).toBe('inbox_not_identified')
    await sleep(100)
    expect(ofA(stores.a).length).toBeGreaterThan(0)
    await signedIn(b, 'user-a')
    await sleep(100)
    expect(ofA(stores.a).length).toBeGreaterThan(0)
    b.client.destroy()
  })

  it.each([
    ['unregister()', async (b: any) => { await b.client.devices.unregister() }],
    ['wipeLocalData()', async (b: any) => { await b.client.wipeLocalData() }],
    ['identify(B)', async (b: any) => { await signedIn(b, 'user-b') }],
  ])('control, same process: %s erases A', async (_n, act) => {
    const b = boot({ provider, asyncStorage: true })
    await signedIn(b, 'user-a')
    await b.client.inbox.refresh()
    await until(() => ofA(b.asyncStorage!).length > 0)
    await act(b)
    await sleep(150)
    expect(ofA(b.asyncStorage!)).toEqual([])
    b.client.destroy()
  })
})

describe('client.inbox when the sign out request fails, and during a switch', () => {
  const UNREGISTER = '/v1/devices/unregister'

  it.each([
    ['cold start', false],
    ['cold start, inbox touched', true],
  ])('%s: unregister() rejects and nothing of A stays', async (_n, touched) => {
    const stores = await firstRun()
    const b = boot({ provider, stores, down: [UNREGISTER] })
    if (touched) await b.client.inbox.hint('manual')
    await expect(b.client.devices.unregister()).rejects.toThrow()
    await until(() => ofA(stores.a).length === 0)
    expect(ofA(stores.a)).toEqual([])
    b.client.destroy()
  })

  it('same process: unregister() rejects, nothing of A stays and the inbox is signed out', async () => {
    const down: string[] = []
    const b = boot({ provider, asyncStorage: true, down })
    await signedIn(b, 'user-a')
    await b.client.inbox.refresh()
    await until(() => ofA(b.asyncStorage!).length > 0)
    down.push(UNREGISTER)
    await expect(b.client.devices.unregister()).rejects.toThrow()
    await sleep(150)
    expect(ofA(b.asyncStorage!)).toEqual([])
    expect((await failure(b.client.inbox.refresh())).code).toBe('inbox_not_identified')
    b.client.destroy()
  })

  const NS = 'espresso:inbox:v1:pk_live_inbox:'
  it.each([
    ['identify(B)', false, async (b: any) => { await signedIn(b, 'user-b') }],
    ['register({ user: B })', false, async (b: any) => { await b.client.devices.register({ user: { externalId: 'user-b', name: 'B' } }) }],
    ['identify(B) that fails', true, async (b: any) => { await expect(signedIn(b, 'user-b')).rejects.toThrow() }],
  ])('%s keeps the copy and the queued actions the device holds for B', async (_n, fails, act) => {
    const stores = await firstRun()
    for (const name of ['cache', 'queue']) stores.a.map.set(`${NS}user-b:${name}`, '[]')
    stores.a.map.set(`${NS}users`, JSON.stringify(['user-a', 'user-b']))
    const b = boot({ provider, stores, down: fails ? ['/v1/devices/identify'] : [] })
    await act(b)
    await until(() => ofA(stores.a).length === 0)
    await sleep(150)
    expect(ofA(stores.a)).toEqual([])
    expect([stores.a.map.get(`${NS}user-b:cache`), stores.a.map.get(`${NS}user-b:queue`)]).toEqual(['[]', '[]'])
    b.client.destroy()
  })

  it.each([
    ['wipeLocalData()', async (b: any) => { await b.client.wipeLocalData() }],
    ['forgetDevice()', async (b: any) => { await b.client.devices.forgetDevice() }],
  ])('%s resolves only when the stored inbox is gone, on a slow storage too', async (_n, act) => {
    const stores = await firstRun()
    const remove = stores.a.removeItem.bind(stores.a)
    stores.a.removeItem = async (key: string) => {
      if (key.startsWith('espresso:inbox:')) await sleep(60)
      await remove(key)
    }
    const b = boot({ provider, stores })
    await act(b)
    expect(ofA(stores.a)).toEqual([])
    b.client.destroy()
  })
})
