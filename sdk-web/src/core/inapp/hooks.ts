import { Emitter, createEmitter } from '../events'
import type { Ports } from '../ports'
import { INAPP_BEFORE_DISPLAY_TIMEOUT_MS } from './constants'
import type { BeforeDisplayDecision, BeforeDisplayHook, InAppEventMap, MessageRef } from './types'

/**
 * The hooks of the developer and the lifecycle events (IAM-17). One implementation for the web and React Native adapters: the types it exports
 * (`BeforeDisplayHook`, `InAppEventMap`) are the ones both packages re-export.
 *
 * `onBeforeDisplay` is asked once the engine has chosen a message and is about to draw it. It has one second to answer; an error, a timeout or an
 * unknown value counts as `defer`, never as `show`, so a broken hook cannot put a message on top of a payment form.
 */
export interface HoldTarget {
  setHold(reason: 'api' | 'suppress', held: boolean): void
  evaluateQueue(): Promise<void>
  dismiss(reason: 'programmatic'): void
}

export interface InAppHooks {
  /** Registers the hook (one at a time) and returns the function that removes it. */
  onBeforeDisplay(hook: BeforeDisplayHook): () => void
  /** What the scheduler calls before it draws: the decision, always one of the valid ones. */
  beforeDisplay(ref: MessageRef): Promise<BeforeDisplayDecision>
  on: Emitter<InAppEventMap>['on']
  emit: Emitter<InAppEventMap>['emit']
  /** Connects the engine so pause, resume, suppressUntil, notifyReady and dismissCurrent act on it. */
  attach(target: HoldTarget): void
  pause(): void
  resume(): void
  /** Holds every message until `screen(name)` is called with a name other than `screen`. */
  suppressUntil(screen: string): void
  /** The app is ready after a `defer`: the queue is asked again. */
  notifyReady(): void
  dismissCurrent(): void
  /** The engine tells the hooks that the app showed another screen. */
  onScreenChange(screen: string): void
}

function normalize(value: unknown): BeforeDisplayDecision {
  if (value === 'show' || value === 'defer' || value === 'discard') return value
  if (value && typeof value === 'object' && (value as { action?: unknown }).action === 'discard') {
    return { action: 'discard', countAgainstFrequency: (value as { countAgainstFrequency?: unknown }).countAgainstFrequency === true }
  }
  return 'defer'
}

export function createHooks(opts: { ports: Ports; log?: (code: string) => void }): InAppHooks {
  const { ports } = opts
  const emitter = createEmitter<InAppEventMap>(() => {
    // A listener that throws is caught: only the code is logged, never the error text, which could carry a message.
    if (opts.log) opts.log('listener_error')
  })
  let hook: BeforeDisplayHook | null = null
  let target: HoldTarget | null = null
  let suppressedScreen: string | null = null

  return {
    onBeforeDisplay(fn) {
      hook = fn
      return () => {
        if (hook === fn) hook = null
      }
    },
    beforeDisplay(ref) {
      const current = hook
      if (!current) return Promise.resolve('show')
      return new Promise<BeforeDisplayDecision>((resolve) => {
        let settled = false
        const finish = (decision: BeforeDisplayDecision): void => {
          if (settled) return
          settled = true
          ports.clearTimer(timer)
          resolve(decision)
        }
        const timer = ports.setTimer(() => finish('defer'), INAPP_BEFORE_DISPLAY_TIMEOUT_MS)
        try {
          Promise.resolve(current(ref)).then(
            (value) => finish(normalize(value)),
            () => finish('defer'),
          )
        } catch {
          finish('defer')
        }
      })
    },
    on: emitter.on,
    emit: emitter.emit,
    attach(next) {
      target = next
    },
    pause() {
      if (target) target.setHold('api', true)
    },
    resume() {
      if (target) target.setHold('api', false)
    },
    suppressUntil(screen) {
      suppressedScreen = screen
      if (target) target.setHold('suppress', true)
    },
    notifyReady() {
      if (target) void target.evaluateQueue()
    },
    dismissCurrent() {
      if (target) target.dismiss('programmatic')
    },
    onScreenChange(screen) {
      if (suppressedScreen !== null && screen !== suppressedScreen) {
        suppressedScreen = null
        if (target) target.setHold('suppress', false)
      }
    },
  }
}
