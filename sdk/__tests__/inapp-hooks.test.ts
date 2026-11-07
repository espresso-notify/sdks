/**
 * @jest-environment jsdom
 */
// feature: inapp.host
//
// InAppHost and useInApp (IAM-18.3): the component shows the message the engine chose, the hook reflects it and holds or releases the messages, and a message
// with no host mounted logs `host_not_mounted` once in development. react-native and react-native-webview are replaced by fakes that keep their props.
import * as React from 'react'
import { act, render } from '@testing-library/react'
import { createHash } from 'crypto'
import { createNativeInApp } from '../src/inapp'
import type { NativeInAppRuntime } from '../src/inapp'
import { InAppHost, useInApp } from '../src/inapp/hooks'
import type { NativeModules } from '../src/inapp/Host'
import { setActiveRuntime } from '../src/inapp/registry'
import type { UseInApp } from '../src/inapp/hooks'

const sha = (text: string) => createHash('sha256').update(text).digest('hex')
const DOC = { schema: 1, format: 'modal', dismiss: { mode: 'dismissible', backdrop: true }, blocks: [{ id: 't', type: 'title', text: 'Hello host' }, { id: 'b', type: 'button', label: 'Go', action: { type: 'open_url', url: 'https://example.com/x' } }], data: { k: 1 } }
const TEXT = JSON.stringify(DOC)
const ITEM = {
  id: '11111111-2222-4333-8444-555555555555',
  version: 1,
  content_hash: sha(TEXT),
  content_url: `https://cdn.example.test/${sha(TEXT)}.json`,
  asset_urls: [],
  assets: {},
  kit: {},
  triggers: [{ type: 'session_start' }],
  targeting: {},
  controls: {},
  priority: 'normal',
  variant: '',
  control: false,
  state: null,
  conversion: null,
}

interface Fakes {
  native: NativeModules
  webview: { props: any | null }
  loadWebView: () => React.ComponentType<any>
}

function fakes(): Fakes {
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
    AccessibilityInfo: {
      isReduceMotionEnabled: async () => true,
      isScreenReaderEnabled: async () => false,
      addEventListener: () => ({ remove: () => undefined }),
    },
    useWindowDimensions: () => ({ width: 390, height: 800 }),
  } as unknown as NativeModules
  return { native, webview: state as any, loadWebView: () => WebView }
}

let bundleCalls = 0

function runtime(autoStart?: boolean): NativeInAppRuntime {
  bundleCalls = 0
  const transport = {
    request: jest.fn(async (path: string) => {
      if (path.indexOf('/v1/in-app/bundle') === 0) {
        bundleCalls += 1
        return { version: 'v1', server_time: new Date().toISOString(), settings: { paused: false, min_interval_seconds: 0, daily_cap: null }, campaigns: [ITEM], grants: [] }
      }
      return { accepted: [], duplicates: [], rejected: [] }
    }),
  }
  const memory = new Map<string, string>()
  const store = { getItem: async (k: string) => memory.get(k) ?? null, setItem: async (k: string, v: string) => void memory.set(k, v) }
  return createNativeInApp({
    projectKey: 'pk_live_host',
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
    autoStart,
  })
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
async function until(cond: () => boolean, ms = 3000): Promise<void> {
  const end = Date.now() + ms
  while (!cond() && Date.now() < end) await act(async () => void (await sleep(5)))
  if (!cond()) throw new Error('condition not reached')
}

beforeEach(() => {
  ;(global as any).fetch = jest.fn(async (url: string): Promise<any> => {
    const body = url === ITEM.content_url ? TEXT : ''
    return { status: body ? 200 : 404, headers: { get: () => 'application/json' }, text: async () => body, arrayBuffer: async () => new Uint8Array(Array.from(body).map((c) => c.charCodeAt(0))).buffer }
  })
})
afterEach(() => {
  setActiveRuntime(null)
  jest.useRealTimers()
  jest.restoreAllMocks()
  delete (global as any).__DEV__
})

describe('InAppHost (IAM-18.3)', () => {
  it('draws the message the engine chooses in the web view and removes it when the message goes', async () => {
    const f = fakes()
    const rt = runtime()
    render(React.createElement(InAppHost, { native: f.native, loadWebView: f.loadWebView }))
    await until(() => f.webview.props !== null)
    expect(f.webview.props.source.html).toContain('Hello host')
    expect(rt.hostStore.get()).not.toBeNull()
    await act(async () => {
      rt.api.dismissCurrent()
      await sleep(10)
    })
    expect(rt.hostStore.get()).toBeNull()
  })

  it('starts the messages when it mounts if the app left autoStart out, and not when autoStart is false', async () => {
    const f = fakes()
    runtime(false)
    render(React.createElement(InAppHost, { native: f.native, loadWebView: f.loadWebView }))
    await act(async () => void (await sleep(60)))
    expect(bundleCalls).toBe(0)
    setActiveRuntime(null)
    runtime()
    render(React.createElement(InAppHost, { native: f.native, loadWebView: f.loadWebView }))
    await until(() => bundleCalls === 1)
  })
})

describe('useInApp() (IAM-18.3)', () => {
  function Probe(props: { out: { value: UseInApp | null } }): null {
    props.out.value = useInApp()
    return null
  }

  it('reflects the message on the screen in current, and clears it when it is dismissed', async () => {
    const f = fakes()
    const rt = runtime()
    const out: { value: UseInApp | null } = { value: null }
    render(React.createElement(React.Fragment, null, React.createElement(Probe, { out }), React.createElement(InAppHost, { native: f.native, loadWebView: f.loadWebView })))
    await until(() => out.value !== null && out.value.current !== null)
    expect(out.value?.current?.campaignId).toBe(ITEM.id)
    expect(out.value?.current?.data).toEqual({ k: 1 })
    await act(async () => {
      rt.api.dismissCurrent()
      await sleep(10)
    })
    expect(out.value?.current).toBeNull()
  })

  it('pause() holds the messages and sets paused, resume() lets the held one through', async () => {
    const f = fakes()
    const rt = runtime(false)
    const out: { value: UseInApp | null } = { value: null }
    render(React.createElement(React.Fragment, null, React.createElement(Probe, { out }), React.createElement(InAppHost, { native: f.native, loadWebView: f.loadWebView })))
    await act(async () => void (await sleep(20)))
    expect(out.value?.paused).toBe(false)
    act(() => out.value?.pause())
    expect(out.value?.paused).toBe(true)
    await act(async () => {
      await rt.api.start()
      await sleep(60)
    })
    expect(rt.hostStore.get()).toBeNull()
    act(() => out.value?.resume())
    expect(out.value?.paused).toBe(false)
    await until(() => rt.hostStore.get() !== null)
  })
})

describe('host_not_mounted (IAM-18.3)', () => {
  it('logs once after 5 seconds in development when a message waits and no host is mounted', async () => {
    jest.useFakeTimers()
    ;(global as any).__DEV__ = true
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined)
    const rt = runtime(true)
    await jest.advanceTimersByTimeAsync(100)
    expect(rt.hostStore.get()).not.toBeNull()
    await jest.advanceTimersByTimeAsync(4000)
    expect(warn).not.toHaveBeenCalled()
    await jest.advanceTimersByTimeAsync(1500)
    expect(warn.mock.calls.filter((c) => String(c[0]).includes('host_not_mounted'))).toHaveLength(1)
    await jest.advanceTimersByTimeAsync(20000)
    expect(warn.mock.calls.filter((c) => String(c[0]).includes('host_not_mounted'))).toHaveLength(1)
  })

  it('logs nothing in production', async () => {
    jest.useFakeTimers()
    ;(global as any).__DEV__ = false
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined)
    const rt = runtime(true)
    await jest.advanceTimersByTimeAsync(100)
    expect(rt.hostStore.get()).not.toBeNull()
    await jest.advanceTimersByTimeAsync(10000)
    expect(warn).not.toHaveBeenCalled()
  })

  it('logs nothing when the host is mounted in time', async () => {
    jest.useFakeTimers()
    ;(global as any).__DEV__ = true
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined)
    const f = fakes()
    const rt = runtime(true)
    render(React.createElement(InAppHost, { native: f.native, loadWebView: f.loadWebView }))
    await jest.advanceTimersByTimeAsync(10000)
    expect(rt.hostStore.get()).not.toBeNull()
    expect(warn).not.toHaveBeenCalled()
  })
})
