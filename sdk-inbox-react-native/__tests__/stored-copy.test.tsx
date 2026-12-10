// feature: inbox.ui
//
// The stored copy of a person's inbox after the app opens again (INB-19.4): a provider mounted for another user erases it; one mounted with no user
// keeps it, because the session of the app may still be loading; `eraseInbox` is the sign out when no provider holds the user.
import { act, cleanup, render, waitFor } from '@testing-library/react-native'
import { InboxProvider, eraseInbox, useInbox } from '../src'
import { makeWorld, settle } from './helpers/harness'

const tokenSource = { get: async () => 'tok-1', renew: async () => 'tok-1' }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const map = new Map<string, string>()
const storage = { get: async (k: string) => map.get(k) ?? null, set: async (k: string, v: string) => void map.set(k, v), remove: async (k: string) => void map.delete(k) }
const ofAna = () => [...map.keys()].filter((k) => k.includes(':ana:'))
const Probe = () => {
  useInbox()
  return null
}
const tree = (userId: string | null) => (
  <InboxProvider baseUrl="https://api.test" projectKey="pk_test" tokenSource={tokenSource} userId={userId} storage={storage} defaults={false}>
    <Probe />
  </InboxProvider>
)
let original: unknown
beforeEach(() => {
  map.clear()
  original = (globalThis as any).fetch
  ;(globalThis as any).fetch = makeWorld(3).server.fetch
})
afterEach(() => {
  cleanup()
  ;(globalThis as any).fetch = original
})
const wait = async () => {
  await act(async () => {
    await settle()
    await sleep(100)
  })
}
async function runOfAna() {
  const view = render(tree('ana'))
  await waitFor(() => expect(ofAna().length).toBeGreaterThan(0))
  view.unmount()
  await wait()
  expect(ofAna().length).toBeGreaterThan(0)
}

describe('the stored copy after the app opens again', () => {
  it('a provider mounted for another user erases ana', async () => {
    await runOfAna()
    render(tree('bia'))
    await wait()
    expect(ofAna()).toEqual([])
  })

  it('a provider mounted with no user keeps the copy; ana signing in and out of it then erases it', async () => {
    await runOfAna()
    const view = render(tree(null))
    await wait()
    expect(ofAna().length).toBeGreaterThan(0)
    view.rerender(tree('ana'))
    await wait()
    view.rerender(tree(null))
    await wait()
    expect(ofAna()).toEqual([])
  })

  it('eraseInbox after a logout that unmounted the provider leaves nothing stored', async () => {
    await runOfAna()
    await act(() => eraseInbox({ projectKey: 'pk_test', storage }))
    expect([...map.keys()]).toEqual([])
  })
})
