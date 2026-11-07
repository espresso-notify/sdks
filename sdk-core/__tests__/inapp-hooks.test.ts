// feature: inapp.messages
// feature: inapp.hooks
import * as fs from 'fs'
import * as path from 'path'
import type { BeforeDisplayDecision, BeforeDisplayHook, InAppEventMap, MessageRef } from '../src/inapp/types'
import type { InAppHooks } from '../src/inapp/hooks'
import { doc } from './helpers/inapp'
import { harness, ready } from './helpers/engine'

const START = { type: 'session_start' } as const

async function hooked(over: Parameters<typeof harness>[0] = {}) {
  const h = harness({ hooks: true, ...over })
  return h
}

describe('onBeforeDisplay (IAM-17.1, IAM-17.2)', () => {
  it('show draws the message', async () => {
    const h = await hooked()
    h.add('a')
    await ready(h)
    const asked: MessageRef[] = []
    h.hooks!.onBeforeDisplay((ref) => {
      asked.push(ref)
      return 'show'
    })
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.displayedIds()).toEqual(['a'])
    expect(asked).toEqual([{ campaignId: 'a', version: 1, variant: '', data: { campaign: 'x' } }])
  })

  it('defer keeps it queued, asks again at notifyReady(), and the 120 s rule still applies', async () => {
    const h = await hooked()
    h.add('a')
    await ready(h)
    let answer: BeforeDisplayDecision = 'defer'
    h.hooks!.onBeforeDisplay(() => answer)
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.displays).toEqual([])
    expect(h.scheduler.queued()).toEqual(['a'])
    await h.advance(60_000)
    answer = 'show'
    h.hooks!.notifyReady()
    await h.settle()
    expect(h.displayedIds()).toEqual(['a'])

    const late = await hooked()
    late.add('a')
    await ready(late)
    late.hooks!.onBeforeDisplay(() => 'defer')
    late.scheduler.trigger(START)
    await late.settle()
    await late.advance(121_000)
    late.hooks!.onBeforeDisplay(() => 'show')
    late.hooks!.notifyReady()
    await late.settle()
    expect(late.displays).toEqual([])
    expect(late.scheduler.queued()).toEqual([])
  })

  it('discard drops the occurrence without spending the frequency', async () => {
    const h = await hooked()
    h.add('a')
    await ready(h)
    const off = h.hooks!.onBeforeDisplay(() => 'discard')
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.displays).toEqual([])
    expect(h.scheduler.queued()).toEqual([])
    off()
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.displayedIds()).toEqual(['a']) // `once` was not spent
  })

  it('discard with countAgainstFrequency spends it', async () => {
    const h = await hooked()
    h.add('a')
    await ready(h)
    h.hooks!.onBeforeDisplay(() => ({ action: 'discard', countAgainstFrequency: true }))
    h.scheduler.trigger(START)
    await h.settle()
    h.hooks!.onBeforeDisplay(() => 'show')
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.displays).toEqual([])
  })

  it.each([
    ['throws', () => { throw new Error('boom') }],
    ['rejects', () => Promise.reject(new Error('boom'))],
    ['returns an unknown value', () => 'maybe' as any],
    ['returns nothing', () => undefined as any],
    ['returns an object that is not a discard', () => ({ action: 'show' }) as any],
  ])('a hook that %s counts as defer', async (_n, fn) => {
    const h = await hooked()
    h.add('a')
    await ready(h)
    h.hooks!.onBeforeDisplay(fn as BeforeDisplayHook)
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.displays).toEqual([])
    expect(h.scheduler.queued()).toEqual(['a'])
  })

  it('waits up to one second: 999 ms is honoured, 1000 ms is a defer', async () => {
    for (const [wait, shown] of [[999, true], [1000, false], [5000, false]] as const) {
      const h = await hooked()
      h.add('a')
      await ready(h)
      // the hook answers `show` after `wait` ms of the fake clock
      let release!: (d: BeforeDisplayDecision) => void
      h.hooks!.onBeforeDisplay(() => new Promise<BeforeDisplayDecision>((r) => (release = r)))
      h.scheduler.trigger(START)
      await h.settle()
      await h.advance(wait - 1)
      release('show')
      await h.advance(1)
      if (shown) expect(h.displayedIds()).toEqual(['a'])
      else expect(h.displays).toEqual([])
    }
  })
})

describe('pause, resume and suppressUntil (IAM-17.3, IAM-08.7)', () => {
  it('pause keeps the triggers queued and resume evaluates them again', async () => {
    const h = await hooked()
    h.add('a')
    await ready(h)
    h.hooks!.pause()
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.displays).toEqual([])
    expect(h.scheduler.queued()).toEqual(['a'])
    h.hooks!.resume()
    await h.settle()
    expect(h.displayedIds()).toEqual(['a'])
  })

  it('suppressUntil(screen) holds the message until screen() is called with another name', async () => {
    const h = await hooked()
    h.add('a', { triggers: [{ type: 'custom_event', name: 'go' }] })
    await ready(h)
    h.scheduler.trigger({ type: 'screen_view', screen: 'Payment' })
    h.hooks!.suppressUntil('Payment')
    h.scheduler.trigger({ type: 'custom_event', name: 'go' })
    await h.settle()
    expect(h.displays).toEqual([])
    h.scheduler.trigger({ type: 'screen_view', screen: 'Payment' }) // the same screen does not release it
    await h.settle()
    expect(h.displays).toEqual([])
    h.scheduler.trigger({ type: 'screen_view', screen: 'Home' })
    await h.settle()
    expect(h.displayedIds()).toEqual(['a'])
  })

  it('pause and a suppressUntil are independent: releasing one keeps the other', async () => {
    const h = await hooked()
    h.add('a')
    await ready(h)
    h.hooks!.pause()
    h.hooks!.suppressUntil('X')
    h.scheduler.trigger(START)
    h.scheduler.trigger({ type: 'screen_view', screen: 'Y' })
    await h.settle()
    expect(h.displays).toEqual([])
    h.hooks!.resume()
    await h.settle()
    expect(h.displayedIds()).toEqual(['a'])
  })

  it('dismissCurrent dismisses with the reason programmatic (IAM-17.6)', async () => {
    const h = await hooked()
    h.add('a')
    await ready(h)
    h.scheduler.trigger(START)
    await h.settle()
    h.hooks!.dismissCurrent()
    expect(h.scheduler.current()).toBeNull()
    expect(h.records('dismiss')).toEqual([expect.objectContaining({ reason: 'programmatic' })])
    expect(h.events('didDismiss')).toEqual([expect.objectContaining({ reason: 'programmatic' })])
  })
})

describe('lifecycle events (IAM-17.4, IAM-17.5)', () => {
  it('emits willDisplay, didDisplay with timing_ms, click, didDismiss, suppressed and error, each with the id, version, variant and data', async () => {
    const h = await hooked()
    h.add('a', { version: 4, variant: 'b' }, doc({ blocks: [{ id: 't', type: 'title', text: 'Olá Ana' }, { id: 'ok', type: 'button', label: 'Ok', action: { type: 'dismiss' } }], data: { campaign: 'welcome' } }))
    h.add('gone', { targeting: { platforms: ['web'] } })
    await ready(h)
    const seen: Array<[string, any]> = []
    for (const name of ['willDisplay', 'didDisplay', 'click', 'didDismiss', 'suppressed', 'error'] as Array<keyof InAppEventMap>) h.hooks!.on(name, (p) => seen.push([name, p]))
    h.scheduler.trigger(START)
    await h.advance(120)
    h.scheduler.reportClick('ok', 'dismiss')
    h.scheduler.dismiss('action')
    h.scheduler.reportRenderFailed('render_timeout') // nothing on screen: ignored
    const byName = Object.fromEntries(seen.map(([n, p]) => [n, p]))
    const base = { campaignId: 'a', version: 4, variant: 'b', data: { campaign: 'welcome' } }
    expect(byName.willDisplay).toEqual(base)
    expect(byName.didDisplay).toEqual({ ...base, timing_ms: expect.any(Number) })
    expect(byName.click).toEqual({ ...base, button_id: 'ok', action: 'dismiss' })
    expect(byName.didDismiss).toEqual({ ...base, reason: 'action' })
    expect(byName.suppressed).toEqual(expect.objectContaining({ campaignId: 'gone', reason: 'targeting_platform' }))
    // an error from the engine
    const failing = await hooked({ facts: { permission: 'granted' } })
    failing.add('prime', {}, doc({ blocks: [{ id: 'p', type: 'button', label: 'Allow', action: { type: 'request_push_permission' } }, { id: 'x', type: 'close' }] }))
    await ready(failing)
    const errors: any[] = []
    failing.hooks!.on('error', (p) => errors.push(p))
    failing.scheduler.trigger(START)
    await failing.settle()
    expect(errors).toEqual([expect.objectContaining({ campaignId: 'prime', code: 'no_actions_left' })])
  })

  it('never carries the text of the message or a resolved variable value', async () => {
    const h = await hooked()
    h.add('a', {}, doc({ blocks: [{ id: 't', type: 'title', text: 'Olá {{first_name|"você"}} Ana Souza' }, { id: 'ok', type: 'button', label: 'Quero o cupom', action: { type: 'dismiss' } }], data: { campaign: 'welcome' } }))
    await ready(h)
    const all: unknown[] = []
    for (const name of ['willDisplay', 'didDisplay', 'click', 'didDismiss', 'suppressed', 'error'] as Array<keyof InAppEventMap>) h.hooks!.on(name, (p) => all.push(p))
    h.scheduler.trigger(START)
    await h.settle()
    h.scheduler.reportClick('ok', 'dismiss')
    h.scheduler.dismiss('action')
    const json = JSON.stringify(all)
    expect(all.length).toBeGreaterThanOrEqual(4)
    expect(json).not.toContain('Ana')
    expect(json).not.toContain('cupom')
    expect(json).not.toContain('Souza')
    expect(json).not.toContain('first_name')
    expect(json).toContain('welcome')
  })

  it('catches a listener that throws, logs only the code, and runs the other listeners and the display', async () => {
    const h = await hooked()
    h.add('a')
    await ready(h)
    const ran: string[] = []
    h.hooks!.on('willDisplay', () => {
      throw new Error('secret text of a message')
    })
    h.hooks!.on('willDisplay', () => ran.push('second'))
    h.hooks!.on('didDisplay', () => ran.push('third'))
    h.scheduler.trigger(START)
    await h.settle()
    expect(ran).toEqual(['second', 'third'])
    expect(h.displayedIds()).toEqual(['a'])
    expect(h.logs).toEqual(['listener_error'])
    expect(JSON.stringify(h.logs)).not.toContain('secret')
  })

  it('removes a listener with the function that on() returns', async () => {
    const h = await hooked()
    h.add('a')
    await ready(h)
    const ran: string[] = []
    const off = h.hooks!.on('willDisplay', () => ran.push('x'))
    off()
    h.scheduler.trigger(START)
    await h.settle()
    expect(ran).toEqual([])
  })
})

describe('the types are the same for the web and React Native packages (IAM-17.7)', () => {
  type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
  const yes = <T extends true>(): T | undefined => undefined

  it('the hook and the event types are one set, exported from the core entry point', () => {
    // compile-time: a change that makes the listener payload differ from the event map stops the build of this file
    yes<Equal<Parameters<Parameters<InAppHooks['on']>[1]>[0], InAppEventMap[keyof InAppEventMap]>>
    yes<Equal<Parameters<BeforeDisplayHook>[0], MessageRef>>
    yes<Equal<ReturnType<InAppHooks['beforeDisplay']>, Promise<BeforeDisplayDecision>>>
    expect(Object.keys({} as InAppEventMap)).toEqual([])
  })

  it('the built declaration of the in-app entry point exports the shared types and the hooks', () => {
    const dts = fs.readFileSync(path.join(__dirname, '..', 'src', 'inapp', 'index.ts'), 'utf8')
    expect(dts).toContain("export * from './types'")
    expect(dts).toContain("export * from './hooks'")
    const types = fs.readFileSync(path.join(__dirname, '..', 'src', 'inapp', 'types.ts'), 'utf8')
    for (const name of ['BeforeDisplayHook', 'BeforeDisplayDecision', 'InAppEventMap', 'MessageRef']) expect(types).toContain(`export ${name === 'InAppEventMap' ? 'interface' : name === 'MessageRef' ? 'interface' : 'type'} ${name}`)
  })
})
