/**
 * The outside world the core needs, handed in by the host SDK. The core never reads `window`, `document`, `navigator` or any storage
 * global: time, timers, randomness and the network all come through these ports, so one engine runs on the web, in React Native and in tests.
 */
export type TimerHandle = unknown

export interface FetchInit {
  method?: string
  headers?: Record<string, string>
  body?: string
}

export interface FetchResponse {
  status: number
  headers: { get(name: string): string | null }
  text(): Promise<string>
}

export type FetchLike = (url: string, init?: FetchInit) => Promise<FetchResponse>

export interface Ports {
  /** Milliseconds since the epoch. */
  now(): number
  setTimer(fn: () => void, ms: number): TimerHandle
  clearTimer(handle: TimerHandle): void
  /** A number in [0, 1). */
  random(): number
  /** A new RFC 4122 version 4 uuid. */
  uuid(): string
  fetch: FetchLike
}

/** The ports built from the globals of the running environment. Only the SDK entry points call this. */
export function defaultPorts(): Ports {
  const g = globalThis as any
  const random = (): number => Math.random()
  return {
    now: () => Date.now(),
    setTimer: (fn, ms) => g.setTimeout(fn, ms),
    clearTimer: (handle) => g.clearTimeout(handle),
    random,
    uuid: () => {
      if (g.crypto && typeof g.crypto.randomUUID === 'function') return g.crypto.randomUUID()
      return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
        const r = Math.floor(random() * 16)
        return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16)
      })
    },
    fetch: (url, init) => g.fetch(url, init),
  }
}
