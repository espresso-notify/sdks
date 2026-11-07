import { Emitter, createEmitter } from './events'
import type { Ports } from './ports'

/**
 * What the host SDK tells the core about the life of the app. The web SDK feeds it from `visibilitychange` and `online`; the React Native SDK
 * from `AppState` and the network listener. The core itself reads no global (INB-17.1).
 */
export interface LifecycleHandlers {
  foreground(): void
  background(): void
  online(): void
}

export type LifecycleHooks = (handlers: LifecycleHandlers) => () => void

export type SessionRule =
  /** React Native: a new session at a new process and at the first foreground after `outOfFocusMs` out of focus (30 s). */
  | { kind: 'app'; outOfFocusMs: number }
  /** Web: a new session after `inactivityMs` without activity (30 min). */
  | { kind: 'web'; inactivityMs: number }

export const APP_SESSION_OUT_OF_FOCUS_MS = 30_000
export const WEB_SESSION_INACTIVITY_MS = 30 * 60_000

export interface SessionEvents {
  sessionStart: { id: string; startedAt: number }
  sessionEnd: { id: string }
  foreground: undefined
  background: undefined
  online: undefined
}

export interface Session {
  readonly events: Emitter<SessionEvents>
  start(): void
  stop(): void
  isForeground(): boolean
  /** The id of the session now running, or null before `start()`. */
  id(): string | null
  /** Marks activity (a screen, a tracked event): on the web a quiet session of 30 minutes ends at the next activity. */
  activity(): void
  /** Ends the running session and starts another (logout, identify(null)). */
  restart(): void
}

export function createSession(opts: { ports: Ports; rule: SessionRule; lifecycle?: LifecycleHooks; foreground?: boolean }): Session {
  const events = createEmitter<SessionEvents>()
  let current: string | null = null
  let foreground = opts.foreground !== false
  let backgroundedAt = 0
  let lastActivity = 0
  let unsubscribe: (() => void) | null = null

  function begin(): void {
    const now = opts.ports.now()
    if (current) events.emit('sessionEnd', { id: current })
    current = opts.ports.uuid()
    lastActivity = now
    events.emit('sessionStart', { id: current, startedAt: now })
  }

  function webQuiet(now: number): boolean {
    return opts.rule.kind === 'web' && lastActivity > 0 && now - lastActivity >= opts.rule.inactivityMs
  }

  return {
    events,
    start() {
      if (unsubscribe) return
      begin()
      if (opts.lifecycle) {
        unsubscribe = opts.lifecycle({
          foreground: () => {
            const now = opts.ports.now()
            const wasBackground = !foreground
            foreground = true
            if (wasBackground) {
              if (opts.rule.kind === 'app' && backgroundedAt > 0 && now - backgroundedAt >= opts.rule.outOfFocusMs) begin()
              else if (webQuiet(now)) begin()
              events.emit('foreground', undefined)
            }
          },
          background: () => {
            if (!foreground) return
            foreground = false
            backgroundedAt = opts.ports.now()
            events.emit('background', undefined)
          },
          online: () => events.emit('online', undefined),
        })
      } else {
        unsubscribe = () => undefined
      }
    },
    stop() {
      if (unsubscribe) unsubscribe()
      unsubscribe = null
      if (current) events.emit('sessionEnd', { id: current })
      current = null
    },
    isForeground: () => foreground,
    id: () => current,
    activity() {
      if (!current) return
      const now = opts.ports.now()
      if (webQuiet(now)) begin()
      lastActivity = now
    },
    restart() {
      if (current) begin()
    },
  }
}
