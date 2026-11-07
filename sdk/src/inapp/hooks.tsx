import * as React from 'react'
import { InAppNativeHost } from './Host'
import type { NativeModules } from './Host'
import { getActiveRuntime, subscribeActiveRuntime } from './registry'
import type { NativeInAppRuntime } from './index'
import type { MessageRef } from '../core/inapp/types'
import type { ShowRequest } from '../core/inapp-render'

/**
 * The React side of the in-app messages (IAM-18.3): `InAppHost`, mounted once at the root of the app, draws the message the engine chose; `useInApp()` tells a
 * screen what is on and holds or releases the messages. Neither takes the client: the client sets itself as the active one when it is made.
 */
export interface InAppHostProps {
  /** The parts of `react-native` the host uses; loaded from the package by default (tests hand in fakes). */
  native?: NativeModules
  /** The WebView component; `react-native-webview` by default. */
  loadWebView?: () => React.ComponentType<any> | null
}

function useActiveRuntime(): NativeInAppRuntime | null {
  const [runtime, setRuntime] = React.useState<NativeInAppRuntime | null>(getActiveRuntime())
  React.useEffect(() => {
    setRuntime(getActiveRuntime())
    return subscribeActiveRuntime(() => setRuntime(getActiveRuntime()))
  }, [])
  return runtime
}

export function InAppHost(props: InAppHostProps): React.ReactElement | null {
  const { native, loadWebView } = props || {}
  const runtime = useActiveRuntime()
  const [request, setRequest] = React.useState<ShowRequest | null>(runtime ? runtime.hostStore.get() : null)
  React.useEffect(() => {
    if (!runtime) return undefined
    const store = runtime.hostStore
    setRequest(store.get())
    const off = store.subscribe(() => setRequest(store.get()))
    store.mounted()
    // An app that left `autoStart` out gets its messages started by the host: it is the sign that the app draws them.
    if (runtime.hostStartsIt) void runtime.api.start().catch(() => undefined)
    return () => {
      off()
      store.unmounted()
    }
  }, [runtime])
  if (!runtime) return null
  return (
    <InAppNativeHost
      request={request}
      sink={runtime.api.control.sink}
      ports={runtime.ports}
      renderer={() => runtime.api.control.renderer()}
      loadWebView={loadWebView}
      native={native}
    />
  )
}

export interface UseInApp {
  /** The message on the screen now (or about to be), or null. */
  current: MessageRef | null
  /** True after `pause()` and until `resume()`. */
  paused: boolean
  /** Holds every message; the queue is kept. */
  pause(): void
  resume(): void
}

export function useInApp(): UseInApp {
  const runtime = useActiveRuntime()
  const [current, setCurrent] = React.useState<MessageRef | null>(null)
  const [paused, setPaused] = React.useState(false)
  React.useEffect(() => {
    if (!runtime) return undefined
    const api = runtime.api
    const offs = [
      api.on('willDisplay', (ref) => setCurrent(ref)),
      api.on('didDismiss', () => setCurrent(null)),
      // A message that could not be drawn is gone, whatever the reason.
      api.on('error', (event) => setCurrent((now) => (now && event.campaignId === now.campaignId ? null : now))),
    ]
    // A message taken off the screen before it was drawn (dismissed, hidden, replaced by a render failure) has no didDismiss.
    offs.push(runtime.hostStore.subscribe(() => (runtime.hostStore.get() === null ? setCurrent(null) : undefined)))
    return () => {
      for (const off of offs) off()
    }
  }, [runtime])
  const pause = React.useCallback(() => {
    if (!runtime) return
    runtime.api.pause()
    setPaused(true)
  }, [runtime])
  const resume = React.useCallback(() => {
    if (!runtime) return
    runtime.api.resume()
    setPaused(false)
  }, [runtime])
  return { current, paused, pause, resume }
}
