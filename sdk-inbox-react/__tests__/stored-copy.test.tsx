/** @jest-environment jsdom */
// feature: inbox.ui
//
// The stored copy of a person's inbox after a reload (INB-19.4): a provider mounted for another user erases it; one mounted with no user keeps it,
// because the session of the app may still be loading; a user who leaves a mounted provider erases it.
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { InboxProvider, useInbox } from '../src'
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

/** Page 1: ana's inbox is read and stored, and the page goes. */
async function pageOfAna() {
  const view = render(tree('ana'))
  await waitFor(() => expect(ofAna().length).toBeGreaterThan(0))
  view.unmount()
  await wait()
  expect(ofAna().length).toBeGreaterThan(0)
}

describe('a provider after a reload', () => {
  it('mounted for another user erases ana', async () => {
    await pageOfAna()
    render(tree('bia'))
    await wait()
    expect(ofAna()).toEqual([])
  })

  it('mounted with no user keeps the copy, and ana finds it; ana leaving the mounted provider then erases it', async () => {
    await pageOfAna()
    const view = render(tree(null))
    await wait()
    expect(ofAna().length).toBeGreaterThan(0)
    view.rerender(tree('ana'))
    await wait()
    expect(ofAna().length).toBeGreaterThan(0)
    view.rerender(tree(null))
    await wait()
    expect(ofAna()).toEqual([])
  })

  it.each([null, 'bia'])('control: userId ana -> %s on a mounted provider erases ana', async (next) => {
    const view = render(tree('ana'))
    await waitFor(() => expect(ofAna().length).toBeGreaterThan(0))
    view.rerender(tree(next))
    await wait()
    expect(ofAna()).toEqual([])
  })
})
