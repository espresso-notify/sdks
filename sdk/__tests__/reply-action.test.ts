/**
 * @jest-environment jsdom
 *
 * native-parity T44 (NPA-10, NPA-46, decision Q6): a reply action registers as an expo-notifications text input, the text
 * reaches the opened handlers as `replyText` and goes nowhere else, and the server learns one `clicked` event with the
 * action id `reply` and no text. Native modules are virtual mocks; the fixtures are the ones of the contract.
 */
import { readFileSync } from 'fs'
import { join } from 'path'

const fixture = (name: string) => JSON.parse(readFileSync(join(__dirname, 'fixtures', name), 'utf-8'))
const categories = fixture('categories_response.json')
const trackActionReply = fixture('track_action_reply.json')

const flushPromises = () => new Promise((r) => setTimeout(r, 20))
const DEFAULT_ACTION = 'expo.modules.notifications.actions.DEFAULT'
const TYPED = 'typed-reply-text-must-stay-on-the-device'

const fetchMock = jest.fn()
const setCategory = jest.fn().mockResolvedValue(undefined)

function setup() {
  jest.resetModules()
  fetchMock.mockReset()
  setCategory.mockClear()
  fetchMock.mockImplementation(async (url: string) => {
    const body = String(url).endsWith('/v1/notifications/categories') ? JSON.stringify(categories.body) : ''
    return { ok: true, status: 200, headers: { get: () => null }, text: async () => body, json: async () => JSON.parse(body || 'null') }
  })
  ;(globalThis as any).fetch = fetchMock
  const listeners: Array<(r: any) => void> = []
  jest.doMock('expo-notifications', () => ({
    DEFAULT_ACTION_IDENTIFIER: DEFAULT_ACTION,
    setNotificationCategoryAsync: setCategory,
    addNotificationResponseReceivedListener: (cb: (r: any) => void) => { listeners.push(cb); return { remove: jest.fn() } },
    addNotificationReceivedListener: () => ({ remove: jest.fn() }),
    getLastNotificationResponseAsync: jest.fn().mockResolvedValue(null),
  }), { virtual: true })
  jest.doMock('react-native', () => ({ Platform: { OS: 'ios', Version: 17 }, AppState: null, Linking: { openURL: jest.fn() } }), { virtual: true })
  const sdk = require('../src/index')
  const client = new sdk.PushClient({ projectId: 'pk_live_test', pushToken: trackActionReply.push_token, platform: 'ios' })
  const reply = (action: string, userText?: string) => listeners.forEach((l) => l({
    actionIdentifier: action,
    ...(userText === undefined ? {} : { userText }),
    notification: { date: Math.random(), request: { identifier: `req-${Math.random()}`, content: { categoryIdentifier: 'offer_actions', data: { notificationId: String(trackActionReply.notification_id) } } } },
  }))
  return { client, reply }
}

// feature: delivery.reply-text
describe('registerCategories with a reply action', () => {
  it('maps the input action to a textInput and leaves the buttons alone', async () => {
    const { client } = setup()
    await client.devices.registerCategories()

    const call = setCategory.mock.calls.find(([id]) => id === 'offer_actions')
    expect(call).toBeDefined()
    const actions = call![1] as any[]
    const reply = actions.find((a) => a.identifier === 'reply')
    expect(reply.buttonTitle).toBe('Reply')
    expect(reply.textInput).toEqual({ submitButtonTitle: 'Send', placeholder: 'Write a reply' })
    expect(reply.options).toEqual({ opensAppToForeground: false, isDestructive: false })
    for (const a of actions.filter((x) => x.identifier !== 'reply')) expect(a.textInput).toBeUndefined()
  })

  it('titles the send button by the action when the definition gives no input title', async () => {
    const { client } = setup()
    fetchMock.mockImplementation(async () => ({
      ok: true, status: 200, headers: { get: () => null },
      text: async () => JSON.stringify([{ identifier: 'c', actions: [{ identifier: 'r', buttonTitle: 'Answer', input: true }] }]),
      json: async () => [{ identifier: 'c', actions: [{ identifier: 'r', buttonTitle: 'Answer', input: true }] }],
    }))
    await client.devices.registerCategories()
    expect(setCategory.mock.calls[0][1][0].textInput).toEqual({ submitButtonTitle: 'Answer', placeholder: '' })
  })
})

// feature: delivery.reply-text
describe('a reply', () => {
  it('reaches the handlers as replyText and nowhere else', async () => {
    const { client, reply } = setup()
    const logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => jest.spyOn(console, m).mockImplementation(() => {}))
    const handler = jest.fn()
    client.onNotificationOpened(handler)

    reply('reply', TYPED)
    await flushPromises()

    expect(handler).toHaveBeenCalledTimes(1)
    expect(handler.mock.calls[0][0]).toMatchObject({ actionId: 'reply', replyText: TYPED })

    // no request body, header or url, and no log line, carries the text
    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain(TYPED)
    expect(JSON.stringify(logs.map((l) => l.mock.calls))).not.toContain(TYPED)
    logs.forEach((l) => l.mockRestore())
  })

  it('is recorded as one clicked event with the action id reply and no text', async () => {
    const { reply } = setup()
    reply('reply', TYPED)
    await flushPromises()

    const bodies = fetchMock.mock.calls
      .filter(([url]) => String(url).includes('/v1/notifications/track'))
      .flatMap(([, init]) => { const b = JSON.parse(init.body); return Array.isArray(b.events) ? b.events : [b] })
    expect(bodies).toHaveLength(1)
    const { event_id: _id, ...sent } = bodies[0]
    const { event_id: _fid, ...fixture } = trackActionReply
    expect(sent).toEqual(fixture)
    expect(Object.keys(bodies[0]).sort()).toEqual(['action_id', 'event', 'notification_id', 'push_token'])
  })

  it('leaves replyText undefined for a plain tap and for a button', async () => {
    const { client, reply } = setup()
    const handler = jest.fn()
    client.onNotificationOpened(handler)
    reply(DEFAULT_ACTION)
    reply('view', '')
    await flushPromises()
    expect(handler).toHaveBeenCalledTimes(2)
    for (const [event] of handler.mock.calls) expect(event.replyText).toBeUndefined()
  })
})
