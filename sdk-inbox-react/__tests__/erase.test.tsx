/** @jest-environment jsdom */
// feature: inbox.ui
//
// `eraseInbox` is the sign out of a screen that has no provider mounted with the user: after the logout that unmounts it, or after a reload.
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { InboxProvider, eraseInbox, useInbox } from '../src'
import { makeWorld, settle } from './helpers/harness'

const tokenSource = { get: async () => 'tok-1', renew: async () => 'tok-1' }
const Probe = () => {
  useInbox()
  return null
}
const ofAna = () => Object.keys(window.localStorage).filter((k) => k.includes(':ana:'))
let original: unknown
beforeEach(() => {
  window.localStorage.clear()
  original = (globalThis as any).fetch
  ;(globalThis as any).fetch = makeWorld(3).server.fetch
})
afterEach(() => {
  cleanup()
  ;(globalThis as any).fetch = original
})

async function mountedAsAna() {
  const view = render(
    <InboxProvider baseUrl="https://api.test" projectKey="pk_test" tokenSource={tokenSource} userId="ana">
      <Probe />
    </InboxProvider>,
  )
  await waitFor(() => expect(ofAna().length).toBeGreaterThan(0))
  return view
}

describe('eraseInbox', () => {
  it('after a logout that unmounted the provider, leaves nothing of ana in the storage of the browser', async () => {
    const view = await mountedAsAna()
    view.unmount()
    await act(settle)
    expect(ofAna().length).toBeGreaterThan(0)
    await eraseInbox({ projectKey: 'pk_test' })
    expect(Object.keys(window.localStorage)).toEqual([])
  })

  it('erases from the storage it is given', async () => {
    const map = new Map<string, string>([
      ['espresso:inbox:v1:pk_test:users', '["ana"]'],
      ['espresso:inbox:v1:pk_test:ana:cache', '{}'],
      ['espresso:inbox:v1:pk_test:ana:queue', '[]'],
    ])
    await eraseInbox({ projectKey: 'pk_test', storage: { get: async (k) => map.get(k) ?? null, set: async (k, v) => void map.set(k, v), remove: async (k) => void map.delete(k) } })
    expect([...map.keys()]).toEqual([])
  })
})
