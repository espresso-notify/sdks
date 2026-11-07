import type { Ports, TimerHandle } from './ports'

/** The part of `BroadcastChannel` the core uses; the host hands in a factory so the core reads no global (INB-17.1). */
export interface ChannelLike {
  postMessage(data: unknown): void
  onmessage: ((event: { data: unknown }) => void) | null
  close(): void
}
export type ChannelFactory = (name: string) => ChannelLike

export interface BroadcastSync {
  readonly id: string
  /** Sends a message to the other tabs of the same user and project. */
  post(type: string, payload?: unknown): void
  /** Receives the messages of the other tabs. */
  onMessage(handler: (type: string, payload: unknown) => void): () => void
  setVisible(visible: boolean): void
  /** True for the one tab that should do the work for a hint: the visible tab with the lowest id. */
  isLeader(): boolean
  close(): void
}

const HEARTBEAT_MS = 10_000
const PEER_TTL_MS = 25_000

export function createBroadcastSync(opts: { factory?: ChannelFactory; name: string; ports: Ports; visible?: boolean }): BroadcastSync {
  const { ports } = opts
  const id = ports.uuid()
  const peers = new Map<string, { at: number; visible: boolean }>()
  const handlers: Array<(type: string, payload: unknown) => void> = []
  let visible = opts.visible !== false
  let channel: ChannelLike | null = null
  let beat: TimerHandle | null = null

  const send = (t: string, p?: unknown): void => {
    try {
      if (channel) channel.postMessage({ s: id, t, p })
    } catch {
      /* a channel that fails is a tab without peers */
    }
  }
  const announce = (t: 'hello' | 'here'): void => send(t, visible)

  try {
    channel = opts.factory ? opts.factory(opts.name) : null
    if (channel) {
      channel.onmessage = (event) => {
        const m = event && (event.data as { s?: string; t?: string; p?: unknown })
        if (!m || typeof m.s !== 'string' || typeof m.t !== 'string' || m.s === id) return
        if (m.t === 'bye') peers.delete(m.s)
        else if (m.t === 'hello' || m.t === 'here') {
          peers.set(m.s, { at: ports.now(), visible: m.p === true })
          if (m.t === 'hello') announce('here')
        } else {
          for (const h of handlers.slice()) {
            try {
              h(m.t, m.p)
            } catch {
              /* one handler never blocks the others */
            }
          }
        }
      }
      const tick = (): void => {
        announce('here')
        beat = ports.setTimer(tick, HEARTBEAT_MS)
      }
      announce('hello')
      beat = ports.setTimer(tick, HEARTBEAT_MS)
    }
  } catch {
    channel = null
  }

  return {
    id,
    post: (type, payload) => send(type, payload),
    onMessage(handler) {
      handlers.push(handler)
      return () => void handlers.splice(handlers.indexOf(handler) >>> 0, 1)
    },
    setVisible(next) {
      if (visible === next) return
      visible = next
      announce('here')
    },
    isLeader() {
      if (!visible) return false
      const now = ports.now()
      for (const [peer, info] of peers) if (info.visible && now - info.at <= PEER_TTL_MS && peer < id) return false
      return true
    },
    close() {
      if (beat !== null) ports.clearTimer(beat)
      beat = null
      send('bye')
      if (channel) {
        channel.onmessage = null
        try {
          channel.close()
        } catch {
          /* already closed */
        }
      }
      channel = null
      handlers.length = 0
    },
  }
}
