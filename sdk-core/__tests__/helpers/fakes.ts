import type { FetchInit, FetchLike, FetchResponse, Ports } from '../../src/ports'

export interface FakeTimer {
  id: number
  at: number
  fn: () => void
}

/** A clock and timers the test moves by hand. */
export class FakeClock {
  nowMs: number
  private nextId = 1
  timers: FakeTimer[] = []
  constructor(start = Date.parse('2026-11-04T12:00:00Z')) {
    this.nowMs = start
  }
  ports(overrides: Partial<Ports> = {}): Ports {
    let seq = 0
    return {
      now: () => this.nowMs,
      setTimer: (fn, ms) => {
        const timer = { id: this.nextId++, at: this.nowMs + ms, fn }
        this.timers.push(timer)
        return timer.id
      },
      clearTimer: (handle) => {
        this.timers = this.timers.filter((t) => t.id !== handle)
      },
      random: () => 0,
      uuid: () => {
        seq += 1
        return `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`
      },
      fetch: async () => {
        throw new Error('fetch not configured')
      },
      ...overrides,
    }
  }
  /** Moves the clock and runs, in order, every timer that falls due; awaiting between them so promises settle. */
  async advance(ms: number): Promise<void> {
    const target = this.nowMs + ms
    for (;;) {
      const due = this.timers.filter((t) => t.at <= target).sort((a, b) => a.at - b.at || a.id - b.id)[0]
      if (!due) break
      this.timers = this.timers.filter((t) => t.id !== due.id)
      this.nowMs = Math.max(this.nowMs, due.at)
      due.fn()
      await flushPromises()
    }
    this.nowMs = target
    await flushPromises()
  }
}

export async function flushPromises(times = 25): Promise<void> {
  for (let i = 0; i < times; i++) await Promise.resolve()
}

export interface FakeReply {
  status: number
  body?: unknown
  headers?: Record<string, string>
}
export interface RecordedCall {
  method: string
  url: string
  path: string
  query: Record<string, string>
  headers: Record<string, string>
  body: any
}

/** A fake server: `reply` decides each call; every call is recorded. */
export class FakeServer {
  calls: RecordedCall[] = []
  handler: (call: RecordedCall, index: number) => FakeReply | Promise<FakeReply> = () => ({ status: 200, body: {} })
  fetch: FetchLike = async (url: string, init?: FetchInit): Promise<FetchResponse> => {
    const [pathPart, queryPart = ''] = url.replace(/^https?:\/\/[^/]+/, '').split('?')
    const query: Record<string, string> = {}
    for (const pair of queryPart.split('&').filter(Boolean)) {
      const [k, v = ''] = pair.split('=')
      query[decodeURIComponent(k)] = decodeURIComponent(v)
    }
    const call: RecordedCall = {
      method: init?.method || 'GET',
      url,
      path: pathPart,
      query,
      headers: { ...(init?.headers || {}) },
      body: init?.body ? JSON.parse(init.body) : undefined,
    }
    this.calls.push(call)
    const reply = await this.handler(call, this.calls.length - 1)
    if (reply.status === -1) throw new Error('network down')
    const headers = reply.headers || {}
    return {
      status: reply.status,
      headers: { get: (name: string) => headers[Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase()) as string] ?? null },
      text: async () => (reply.body === undefined ? '' : typeof reply.body === 'string' ? reply.body : JSON.stringify(reply.body)),
    }
  }
}
