/**
 * @jest-environment jsdom
 */
// feature: inapp.api
// feature: inapp.events
// feature: inapp.bundle-sync
//
// The React Native SDK end to end: the real engine, the real host (a WebView in a Modal, driven the way the page drives it) and a fake API. Fetch, preload,
// show, click on b1, dismiss by the action, one batch of three events, a lost answer sent again, and the second open with the network down (IAM-12, IAM-13, IAM-18).
import * as React from 'react'
import { act, render } from '@testing-library/react'
import { createHash } from 'crypto'
import { createNativeInApp } from '../src/inapp'
import type { NativeInAppRuntime } from '../src/inapp'
import { InAppHost } from '../src/inapp/hooks'
import type { NativeModules } from '../src/inapp/Host'
import { setActiveRuntime } from '../src/inapp/registry'

const sha = (text: string) => createHash('sha256').update(text).digest('hex')
const DOC = {
  schema: 1,
  format: 'modal',
  dismiss: { mode: 'dismissible', backdrop: true },
  blocks: [
    { id: 't1', type: 'title', text: 'Welcome' },
    { id: 'b1', type: 'button', label: 'Go', action: { type: 'custom', name: 'go' } },
    { id: 'b2', type: 'button', label: 'More', action: { type: 'open_url', url: 'https://example.com/more' } },
  ],
  data: {},
}
const TEXT = JSON.stringify(DOC)
const ITEM = { id: '11111111-1111-4111-8111-111111111111', version: 1, content_hash: sha(TEXT), content_url: `https://cdn.example.test/${sha(TEXT)}.json`, asset_urls: [], assets: {}, kit: {}, triggers: [{ type: 'session_start' }], targeting: {}, controls: { frequency: { mode: 'every_trigger' } }, priority: 'normal', variant: '', control: false, state: null, conversion: null }

interface Server {
  posts: Array<{ ids: string[]; types: string[]; headers: Record<string, string> }>
  recorded: Set<string>
  down: boolean
  lose: number
}

function fakes() {
  const state = { props: null as any }
  const WebView = React.forwardRef((props: any, ref: any) => {
    state.props = props
    React.useImperativeHandle(ref, () => ({ postMessage: jest.fn() }))
    return React.createElement('div', { 'data-testid': 'webview' })
  })
  const Modal = (props: any) => (props.visible ? React.createElement('div', { 'data-testid': 'modal' }, props.children) : null)
  const View = React.forwardRef((props: any, ref: any) => React.createElement('div', { ref, 'data-testid': props.testID }, props.children))
  const Pressable = (props: any) => React.createElement('div', { 'data-testid': 'backdrop', onClick: props.onPress })
  const native = {
    Modal,
    View,
    Pressable,
    AccessibilityInfo: { isReduceMotionEnabled: async () => true, isScreenReaderEnabled: async () => false, addEventListener: () => ({ remove: () => undefined }) },
    useWindowDimensions: () => ({ width: 390, height: 800 }),
  } as unknown as NativeModules
  return { state, native, loadWebView: () => WebView }
}

class Store {
  readonly map = new Map<string, string>()
  async getItem(key: string) {
    return this.map.get(key) ?? null
  }
  async setItem(key: string, value: string) {
    this.map.set(key, value)
  }
  async removeItem(key: string) {
    this.map.delete(key)
  }
}

function boot(server: Server, store: Store): NativeInAppRuntime {
  const transport = {
    request: jest.fn(async (path: string, init: any = {}): Promise<unknown> => {
      if (server.down) throw new TypeError('Network request failed')
      if (path.indexOf('/v1/in-app/bundle') === 0) return { version: 'v1', server_time: new Date().toISOString(), settings: { paused: false, min_interval_seconds: 0, daily_cap: null }, campaigns: [ITEM], grants: [] }
      if (path.indexOf('/v1/in-app/events') === 0) {
        const events = JSON.parse(init.body).events as Array<{ id: string; type: string }>
        server.posts.push({ ids: events.map((e) => e.id), types: events.map((e) => e.type), headers: { ...(init.headers ?? {}) } })
        const accepted = events.filter((e) => !server.recorded.has(e.id))
        const duplicates = events.filter((e) => server.recorded.has(e.id))
        for (const e of accepted) server.recorded.add(e.id)
        if (server.lose > 0) {
          server.lose -= 1
          throw new TypeError('Network request failed')
        }
        return { accepted: accepted.map((e) => ({ id: e.id, reason: 'accepted' })), duplicates: duplicates.map((e) => ({ id: e.id, reason: 'duplicate' })), rejected: [] }
      }
      return {}
    }),
  }
  return createNativeInApp({
    projectKey: 'pk_live_e2e',
    baseUrl: 'https://api.example.test',
    transport,
    secretStore: store,
    cacheStore: store,
    deviceId: async () => 'abcdef0123456789abcdef0123456789',
    externalId: () => undefined,
    tokenSource: { get: async () => null },
    platform: () => 'ios',
    appVersion: () => '1.0.0',
    locale: () => 'en-US',
    setAttribute: async () => undefined,
  })
}

const nonceOf = (html: string) => /<script nonce="([^"]+)">/.exec(html)![1]
const wire = (html: string, body: Record<string, unknown>) => ({ nativeEvent: { data: JSON.stringify({ v: 1, n: nonceOf(html), ...body }) } })

let server: Server
beforeEach(() => {
  server = { posts: [], recorded: new Set(), down: false, lose: 0 }
  jest.useFakeTimers()
  ;(global as any).fetch = jest.fn(async (url: string): Promise<any> => {
    if (server.down) throw new TypeError('network down')
    const body = url === ITEM.content_url ? TEXT : ''
    return { status: body ? 200 : 404, headers: { get: () => 'application/json' }, text: async () => body, arrayBuffer: async () => new Uint8Array(Array.from(body).map((c) => c.charCodeAt(0))).buffer }
  })
})
afterEach(() => {
  setActiveRuntime(null)
  jest.useRealTimers()
  jest.restoreAllMocks()
})

const tick = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)))

/** The page inside the WebView says it is ready: the host shows the message and the impression is recorded. */
async function ready(f: ReturnType<typeof fakes>): Promise<string> {
  await tick(50)
  expect(f.state.props).not.toBeNull()
  const html = f.state.props.source.html as string
  await act(async () => {
    f.state.props.onMessage(wire(html, { t: 'size', height: 300 }))
    f.state.props.onMessage(wire(html, { t: 'ready' }))
  })
  return html
}

describe('the React Native SDK against a fake server', () => {
  it('shows the message, takes the click on b1 and the dismissal by action, and sends one batch of three events with unique ids', async () => {
    const f = fakes()
    const rt = boot(server, new Store())
    const clicks: string[] = []
    rt.api.on('click', (e) => clicks.push(e.button_id))
    render(React.createElement(InAppHost, { native: f.native, loadWebView: f.loadWebView }))
    const html = await ready(f)
    expect(html).toContain('Welcome')
    await act(async () => f.state.props.onMessage(wire(html, { t: 'action', button_id: 'b1' })))
    await tick(50)
    expect(clicks).toEqual(['b1'])
    expect(rt.hostStore.get()).toBeNull()
    expect(server.posts).toHaveLength(0)
    await tick(31_000)
    expect(server.posts).toHaveLength(1)
    expect(server.posts[0].types).toEqual(['impression', 'click', 'dismiss'])
    expect(new Set(server.posts[0].ids).size).toBe(3)
    expect(server.posts[0].headers['X-Device-Id']).toBe('abcdef0123456789abcdef0123456789')
  })

  it('sends the same three ids again after a lost answer and the server records each once', async () => {
    server.lose = 1
    const f = fakes()
    boot(server, new Store())
    render(React.createElement(InAppHost, { native: f.native, loadWebView: f.loadWebView }))
    const html = await ready(f)
    await act(async () => f.state.props.onMessage(wire(html, { t: 'action', button_id: 'b1' })))
    await tick(31_000)
    expect(server.posts).toHaveLength(1)
    await tick(10_000) // the backoff
    await tick(60_000)
    expect(server.posts.length).toBeGreaterThanOrEqual(2)
    expect(server.posts[1].ids).toEqual(server.posts[0].ids)
    expect(server.recorded.size).toBe(3)
  })

  it('opens again with the network down: the cached message is shown and the events are sent when the network is back', async () => {
    const store = new Store()
    const f1 = fakes()
    const first = boot(server, store)
    render(React.createElement(InAppHost, { native: f1.native, loadWebView: f1.loadWebView }))
    await ready(f1)
    await act(async () => first.api.dismissCurrent())
    await tick(31_000)
    first.api.control.destroy()
    setActiveRuntime(null)
    server.posts.length = 0
    server.recorded.clear()

    server.down = true
    const f2 = fakes()
    const second = boot(server, store)
    render(React.createElement(InAppHost, { native: f2.native, loadWebView: f2.loadWebView }))
    const html = await ready(f2)
    expect(html).toContain('Welcome')
    await act(async () => second.api.dismissCurrent())
    await tick(31_000)
    expect(server.posts).toHaveLength(0)
    server.down = false
    await tick(120_000)
    expect(server.posts.length).toBeGreaterThanOrEqual(1)
    expect(server.posts[0].types).toContain('impression')
  })
})
