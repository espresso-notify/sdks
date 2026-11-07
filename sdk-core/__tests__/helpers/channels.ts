import type { ChannelFactory, ChannelLike } from '../../src/sync'

/** A BroadcastChannel hub for tests: every channel of the same name hears the others, in the next microtask, like the browser does. */
export class ChannelHub {
  private channels = new Map<string, Set<FakeChannel>>()
  /** Channels whose messages are dropped (a tab that froze without saying goodbye). */
  muted = new Set<FakeChannel>()
  messages: Array<{ name: string; data: any }> = []
  /** The channels in the order the tabs made them. */
  created: FakeChannel[] = []
  factory: ChannelFactory = (name) => {
    const channel = new FakeChannel(this, name)
    const set = this.channels.get(name) || new Set()
    set.add(channel)
    this.channels.set(name, set)
    this.created.push(channel)
    return channel
  }
  deliver(from: FakeChannel, data: unknown): void {
    if (this.muted.has(from)) return
    const copy = JSON.parse(JSON.stringify(data))
    this.messages.push({ name: from.name, data: copy })
    for (const other of this.channels.get(from.name) || []) {
      if (other !== from && !other.closed) Promise.resolve().then(() => other.onmessage && !other.closed && other.onmessage({ data: copy }))
    }
  }
  remove(channel: FakeChannel): void {
    this.channels.get(channel.name)?.delete(channel)
  }
}

export class FakeChannel implements ChannelLike {
  onmessage: ((event: { data: unknown }) => void) | null = null
  closed = false
  constructor(private hub: ChannelHub, readonly name: string) {}
  postMessage(data: unknown): void {
    if (this.closed) throw new Error('closed')
    this.hub.deliver(this, data)
  }
  close(): void {
    this.closed = true
    this.hub.remove(this)
  }
}
