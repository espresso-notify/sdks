import type { NativeInAppRuntime } from './index'

/**
 * The in-app engine the host component and `useInApp()` talk to. A client sets itself here when it is made (the last client made wins), so the component
 * needs no prop and no provider: the app mounts `InAppHost` once and the messages of its client appear.
 * @internal
 */
let active: NativeInAppRuntime | null = null
const listeners = new Set<() => void>()

export function setActiveRuntime(runtime: NativeInAppRuntime | null): void {
  active = runtime
  for (const listener of Array.from(listeners)) listener()
}

export function getActiveRuntime(): NativeInAppRuntime | null {
  return active
}

export function subscribeActiveRuntime(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
