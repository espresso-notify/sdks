// feature: inbox.ui
// The example app: the inbox screen replaces a screen of the app with nothing more than an import, and the bell opens the sheet (INB-22, INB-31).
import * as fs from 'fs'
import * as path from 'path'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { HeaderBell, InboxApp, NotificationsScreen } from '../../sdk/examples/inbox-screen'
import { makeWorld, settle } from './helpers/harness'

const source = fs.readFileSync(path.join(__dirname, '..', '..', 'sdk', 'examples', 'inbox-screen.tsx'), 'utf8')

describe('the example', () => {
  it('imports the inbox package and nothing else (React only for a type)', () => {
    const specs = [...source.matchAll(/from '([^']+)'/g)].map((m) => m[1])
    expect(specs.sort()).toEqual(['@espresso-notify/inbox-react-native', 'react'])
  })

  const run = async (ui: React.ReactElement) => {
    const world = makeWorld(3)
    const original = (globalThis as { fetch?: unknown }).fetch
    ;(globalThis as { fetch?: unknown }).fetch = (url: string, init?: unknown) => (/identity-token/.test(url) ? Promise.resolve({ ok: true, json: async () => ({ token: 'tok-1' }) }) : world.server.fetch(url, init as never))
    try {
      render(ui)
      await act(async () => void (await settle(120)))
      await act(() => world.clock.advance(0))
      await act(async () => void (await settle(120)))
    } finally {
      ;(globalThis as { fetch?: unknown }).fetch = original
    }
    return world
  }

  it('the screen shows the messages of the user', async () => {
    await run(
      <InboxApp userId="ana">
        <NotificationsScreen />
      </InboxApp>,
    )
    expect(screen.getByText('Title 1')).toBeTruthy()
  })

  it('the bell shows the badge and opens the sheet', async () => {
    await run(
      <InboxApp userId="ana">
        <HeaderBell />
      </InboxApp>,
    )
    const bell = screen.getByRole('button', { name: /^Notifications, 3 unseen/ })
    fireEvent.press(bell)
    await act(async () => void (await settle(60)))
    expect(screen.getByTestId('esp-inbox-sheet')).toBeTruthy()
    expect(screen.getByText('Title 2')).toBeTruthy()
  })

  it('nobody signed in: the screen asks to sign in and sends no request', async () => {
    const world = await run(
      <InboxApp userId={null}>
        <NotificationsScreen />
      </InboxApp>,
    )
    expect(screen.getByText('Sign in to see your notifications.')).toBeTruthy()
    expect(world.server.calls).toHaveLength(0)
  })
})
