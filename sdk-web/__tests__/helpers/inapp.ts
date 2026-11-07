import type { Ports } from '../../src/core/ports'
import type { HostSink, ShowRequest } from '../../src/core/inapp-render'
import type { DeviceFacts, InAppDocument } from '../../src/core/inapp/types'

export const NONCE_RE = /^[A-Za-z0-9_-]{24}$/

/** Timers the test moves by hand. */
export class FakeTimers {
  nowMs = 1_000_000
  private seq = 1
  timers: Array<{ id: number; at: number; fn: () => void }> = []
  ports(): Ports {
    return {
      now: () => this.nowMs,
      setTimer: (fn, ms) => {
        const id = this.seq++
        this.timers.push({ id, at: this.nowMs + ms, fn })
        return id
      },
      clearTimer: (handle) => {
        this.timers = this.timers.filter((t) => t.id !== handle)
      },
      random: () => 0.123456,
      uuid: () => '00000000-0000-4000-8000-000000000000',
      fetch: async () => {
        throw new Error('the host must not use the network')
      },
    }
  }
  advance(ms: number): void {
    const target = this.nowMs + ms
    for (;;) {
      const due = this.timers.filter((t) => t.at <= target).sort((a, b) => a.at - b.at)[0]
      if (!due) break
      this.timers = this.timers.filter((t) => t.id !== due.id)
      this.nowMs = Math.max(this.nowMs, due.at)
      due.fn()
    }
    this.nowMs = target
  }
}

export type SinkCall = [string, ...unknown[]]

export function recordingSink(): HostSink & { calls: SinkCall[]; names(): string[] } {
  const calls: SinkCall[] = []
  return {
    calls,
    names: () => calls.map((c) => c[0]),
    reportDisplayed: () => calls.push(['displayed']),
    reportRenderFailed: (c) => calls.push(['renderFailed', c]),
    reportError: (c) => calls.push(['error', c]),
    dismiss: (r) => calls.push(['dismiss', r]),
    setInteraction: (a) => calls.push(['interaction', a]),
    setScreenReader: (a) => calls.push(['screenReader', a]),
    runButton: (id) => calls.push(['button', id]),
  }
}

export const device: DeviceFacts = { platform: 'web', locale: 'en-US', permission: 'default' }

export function message(format: InAppDocument['format'] = 'modal', extra: Record<string, unknown> = {}, blocks?: any[]): InAppDocument {
  return {
    schema: 1,
    format,
    dismiss: { mode: 'dismissible', backdrop: true, escape: true, swipe: true },
    blocks: blocks || [
      { id: 'close1', type: 'close' },
      { id: 't1', type: 'title', text: 'Hello' },
      { id: 'b1', type: 'button', label: 'One', action: { type: 'dismiss' } },
      { id: 'b2', type: 'button', label: 'Two', action: { type: 'request_push_permission' } },
    ],
    ...extra,
  } as InAppDocument
}

export function showRequest(over: Partial<ShowRequest> = {}): ShowRequest {
  return { content: message(), images: {}, device, campaignName: 'Welcome tour', ...over }
}

/** Reads the nonce the host put in the frame page. */
export function nonceOf(srcdoc: string): string {
  const found = /<script nonce="([^"]+)">/.exec(srcdoc)
  if (!found) throw new Error('no script nonce in the frame page')
  return found[1]
}

/** What the frame would post: the bridge message with the version and the nonce. */
export function fromFrame(frame: HTMLIFrameElement, body: Record<string, unknown>, nonce?: string): MessageEvent {
  return new MessageEvent('message', { data: { v: 1, n: nonce || nonceOf(frame.srcdoc), ...body }, source: frame.contentWindow as Window })
}
