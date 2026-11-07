// feature: inapp.messages
// feature: inapp.display-controls
import * as fs from 'fs'
import * as path from 'path'
import {
  INAPP_DEFAULT_MIN_INTERVAL_SECONDS,
  INAPP_PREFETCH_BUDGET_BYTES,
  INAPP_PREFETCH_CONCURRENCY,
  INAPP_QUEUE_MAX,
  INAPP_RENDER_TIMEOUT_SECONDS,
  INAPP_STALE_TRIGGER_SECONDS,
  INAPP_EVENT_BATCH_MAX,
} from '../src/inapp/constants'
import { doc } from './helpers/inapp'
import { harness, ready } from './helpers/engine'

const constants = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'sdk-parity', 'constants.json'), 'utf8')).constants

const START = { type: 'session_start' } as const
const iso = (ms: number) => new Date(ms).toISOString()

describe('the constants of the engine are the shared ones (sdk-parity/constants.json)', () => {
  it('reads queue 5, interval 30 s, 120 s rule, render 2 s, 3 downloads, 3 MB and batch 100 from the shared file', () => {
    expect(INAPP_QUEUE_MAX).toBe(constants['inapp.queue_max'].value)
    expect(INAPP_DEFAULT_MIN_INTERVAL_SECONDS).toBe(constants['inapp.min_interval_seconds'].value)
    expect(INAPP_STALE_TRIGGER_SECONDS).toBe(constants['inapp.stale_trigger_seconds'].value)
    expect(INAPP_RENDER_TIMEOUT_SECONDS).toBe(constants['inapp.render_timeout_seconds'].value)
    expect(INAPP_PREFETCH_CONCURRENCY).toBe(constants['inapp.prefetch_concurrency'].value)
    expect(INAPP_PREFETCH_BUDGET_BYTES).toBe(constants['inapp.prefetch_budget_bytes'].value)
    expect(INAPP_EVENT_BATCH_MAX).toBe(constants['inapp.event_batch_max'].value)
  })
})

describe('order, one at a time and the minimum interval (IAM-08.1, 08.2, 08.8, IAM-13.2)', () => {
  it('shows the higher priority first and the other only after the dismissal and the 30 s interval', async () => {
    const h = harness()
    h.add('normal', { priority: 'normal' })
    h.add('high', { priority: 'high' })
    await ready(h)
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.displayedIds()).toEqual(['high'])
    expect(h.scheduler.current()?.campaignId).toBe('high')
    expect(h.scheduler.queued()).toEqual(['normal'])

    await h.advance(60_000)
    expect(h.displayedIds()).toEqual(['high']) // still on screen: one at a time (and the 120 s rule has not passed)

    h.scheduler.dismiss('close_button')
    await h.settle()
    expect(h.displayedIds()).toEqual(['high'])
    await h.advance(29_999)
    expect(h.displayedIds()).toEqual(['high'])
    await h.advance(1)
    expect(h.displayedIds()).toEqual(['high', 'normal'])
  })

  it('breaks a tie of priority by the newest published version (IAM-13.2)', async () => {
    const h = harness()
    h.add('old', { version: 1 })
    h.add('newest', { version: 3 })
    h.add('mid', { version: 2 })
    await ready(h)
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.displayedIds()).toEqual(['newest'])
    expect(h.scheduler.queued()).toEqual(['mid', 'old'])
  })

  it('uses the interval of the project settings', async () => {
    const h = harness()
    h.settings.min_interval_seconds = 600
    h.add('a')
    h.add('b')
    await ready(h)
    h.scheduler.trigger(START)
    await h.settle()
    h.scheduler.dismiss('close_button')
    await h.advance(119_000) // the queued message is waiting; the 120 s rule will drop it first
    expect(h.displayedIds()).toEqual(['a'])
    await h.advance(2_000)
    expect(h.scheduler.queued()).toEqual([])
    await h.advance(600_000)
    expect(h.displayedIds()).toEqual(['a'])
  })

  it('holds a queue of 5: the sixth, if it ranks lowest, is dropped, and a better one takes the place of the worst', async () => {
    const h = harness()
    h.add('shown', { priority: 'critical', triggers: [{ type: 'custom_event', name: 'first' }] })
    for (let i = 0; i < 5; i++) h.add('q' + i, { priority: 'normal', version: 10 - i })
    h.add('worst', { priority: 'low', version: 1 })
    await ready(h)
    h.scheduler.trigger({ type: 'custom_event', name: 'first' })
    await h.settle()
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.displayedIds()).toEqual(['shown'])
    expect(h.scheduler.queued()).toEqual(['q0', 'q1', 'q2', 'q3', 'q4'])
    expect(h.events('suppressed').filter((e) => e.campaignId === 'worst')).toEqual([expect.objectContaining({ reason: 'queue_full' })])

    h.add('high', { priority: 'high' })
    await h.sync()
    h.scheduler.trigger({ type: 'session_start' })
    await h.settle()
    expect(h.scheduler.queued()).toEqual(['high', 'q0', 'q1', 'q2', 'q3'])
    expect(h.events('suppressed').some((e) => e.campaignId === 'q4' && e.reason === 'queue_full')).toBe(true)
  })

  it('drops a waiting message whose trigger is older than 120 seconds, and keeps it at 120', async () => {
    const h = harness()
    h.settings.min_interval_seconds = 300
    h.add('first')
    h.add('second', { triggers: [{ type: 'custom_event', name: 'later' }] })
    await ready(h)
    h.scheduler.trigger(START)
    await h.settle()
    h.scheduler.dismiss('close_button')
    h.scheduler.trigger({ type: 'custom_event', name: 'later' })
    await h.settle()
    expect(h.scheduler.queued()).toEqual(['second'])
    await h.advance(120_000)
    expect(h.scheduler.queued()).toEqual(['second'])
    await h.advance(1_001)
    expect(h.scheduler.queued()).toEqual([])
    expect(h.events('suppressed')).toEqual([expect.objectContaining({ campaignId: 'second', reason: 'stale' })])
    await h.advance(400_000)
    expect(h.displayedIds()).toEqual(['first'])
  })

  it('drops a waiting message whose screen condition no longer holds (IAM-08.1)', async () => {
    const h = harness()
    h.settings.min_interval_seconds = 60
    h.add('first')
    h.add('cart', { triggers: [{ type: 'screen_view', screen: 'Cart' }] })
    await ready(h)
    h.scheduler.trigger(START)
    await h.settle()
    h.scheduler.dismiss('close_button')
    h.scheduler.trigger({ type: 'screen_view', screen: 'Cart' })
    await h.settle()
    expect(h.scheduler.queued()).toEqual(['cart'])
    h.scheduler.trigger({ type: 'screen_view', screen: 'Home' })
    await h.advance(1_000)
    expect(h.scheduler.queued()).toEqual([])
    expect(h.events('suppressed')).toEqual([expect.objectContaining({ campaignId: 'cart', reason: 'condition_lost' })])
    await h.advance(120_000)
    expect(h.displayedIds()).toEqual(['first'])
  })
})

describe('critical (IAM-08.5)', () => {
  it('shows inside the interval, over the limit mode and above the daily cap', async () => {
    const h = harness()
    h.settings.daily_cap = 1
    h.add('plain', { triggers: [{ type: 'custom_event', name: 'a' }] })
    h.add('urgent', { priority: 'critical', triggers: [{ type: 'custom_event', name: 'b' }], controls: { frequency: { mode: 'limit', max_count: 2, interval_seconds: 3600 } } })
    await ready(h)
    h.scheduler.trigger({ type: 'custom_event', name: 'a' })
    await h.settle()
    h.scheduler.dismiss('close_button')
    await h.settle()
    h.scheduler.trigger({ type: 'custom_event', name: 'b' })
    await h.settle()
    expect(h.displayedIds()).toEqual(['plain', 'urgent'])
    h.scheduler.dismiss('close_button')
    // two more in a row: the limit (2 within an hour) and the daily cap (1) do not stop a critical message
    h.scheduler.trigger({ type: 'custom_event', name: 'b' })
    await h.settle()
    h.scheduler.dismiss('close_button')
    h.scheduler.trigger({ type: 'custom_event', name: 'b' })
    await h.settle()
    expect(h.displayedIds()).toEqual(['plain', 'urgent', 'urgent', 'urgent'])
  })

  it('never shows with another message on the screen', async () => {
    const h = harness()
    h.add('plain', { triggers: [{ type: 'custom_event', name: 'a' }] })
    h.add('urgent', { priority: 'critical', triggers: [{ type: 'custom_event', name: 'b' }] })
    await ready(h)
    h.scheduler.trigger({ type: 'custom_event', name: 'a' })
    await h.settle()
    h.scheduler.trigger({ type: 'custom_event', name: 'b' })
    await h.settle()
    expect(h.displayedIds()).toEqual(['plain'])
    expect(h.scheduler.queued()).toEqual(['urgent'])
    h.scheduler.dismiss('close_button')
    await h.settle()
    expect(h.displayedIds()).toEqual(['plain', 'urgent'])
  })

  it('never shows while the app is paused, and the project pause also holds it', async () => {
    const h = harness()
    h.add('urgent', { priority: 'critical' })
    await ready(h)
    h.scheduler.setHold('api', true)
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.displayedIds()).toEqual([])
    expect(h.scheduler.queued()).toEqual(['urgent'])
    h.scheduler.setHold('api', false)
    await h.settle()
    expect(h.displayedIds()).toEqual(['urgent'])

    const p = harness()
    p.settings.paused = true
    p.add('urgent', { priority: 'critical' })
    await ready(p)
    p.scheduler.trigger(START)
    await p.settle()
    expect(p.displayedIds()).toEqual([])
  })
})

describe('pause keeps the triggers (IAM-08.7)', () => {
  it('a project pause shows nothing and keeps the queue; the end of the pause evaluates it again', async () => {
    const h = harness()
    h.settings.paused = true
    h.add('a')
    await ready(h)
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.displayedIds()).toEqual([])
    expect(h.scheduler.queued()).toEqual(['a'])
    expect(h.scheduler.explain('a')).toBe('paused')
    h.settings.paused = false
    await h.sync()
    expect(h.displayedIds()).toEqual(['a'])
  })
})

describe('frequency (IAM-08.3, IAM-13.7)', () => {
  it('once: a person with the campaign in the server state never sees it again, even on a new device', async () => {
    const h = harness()
    h.add('a', { state: { shown_count: 1, last_shown_at: iso(h.clock.nowMs - 86_400_000) } })
    await ready(h)
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.displayedIds()).toEqual([])
    expect(h.events('suppressed')).toEqual([expect.objectContaining({ campaignId: 'a', reason: 'frequency' })])
  })

  it('once: what was shown here and not yet synced blocks the repeat, also after a restart of the state', async () => {
    const state = (await import('../src/storage')).createMemoryStorage()
    const h = harness({ state })
    h.add('a', { triggers: [{ type: 'custom_event', name: 'go' }] })
    await ready(h)
    h.scheduler.trigger({ type: 'custom_event', name: 'go' })
    await h.settle()
    h.scheduler.dismiss('close_button')
    await h.advance(40_000)
    h.scheduler.trigger({ type: 'custom_event', name: 'go' })
    await h.settle()
    expect(h.displayedIds()).toEqual(['a'])

    const again = harness({ state })
    again.add('a', { triggers: [{ type: 'custom_event', name: 'go' }] })
    await ready(again)
    again.scheduler.trigger({ type: 'custom_event', name: 'go' })
    await again.settle()
    expect(again.displayedIds()).toEqual([])
  })

  it('every_trigger shows on every trigger (after the interval)', async () => {
    const h = harness()
    h.add('a', { controls: { frequency: { mode: 'every_trigger' } }, triggers: [{ type: 'custom_event', name: 'go' }] })
    await ready(h)
    for (let i = 0; i < 3; i++) {
      h.scheduler.trigger({ type: 'custom_event', name: 'go' })
      await h.settle()
      h.scheduler.dismiss('close_button')
      await h.advance(31_000)
    }
    expect(h.displayedIds()).toEqual(['a', 'a', 'a'])
  })

  const limit = (max: number, interval: number) => ({ frequency: { mode: 'limit' as const, max_count: max, interval_seconds: interval } })
  it.each([
    ['2 of 2 reached', 2, 2, 60, 3_600_000, false],
    ['1 of 2, interval 60 s, 59.999 s after', 1, 2, 60, 59_999, false],
    ['1 of 2, interval 60 s, exactly 60 s after', 1, 2, 60, 60_000, true],
    ['19 of 20 after the interval', 19, 20, 60, 61_000, true],
    ['20 of 20 reached', 20, 20, 60, 999_999_000, false],
    ['interval of 30 days, 1 s short', 1, 5, 2_592_000, 2_592_000_000 - 1_000, false],
    ['interval of 30 days, exactly', 1, 5, 2_592_000, 2_592_000_000, true],
  ])('limit: %s', async (_name, count, max, interval, sinceMs, shown) => {
    const h = harness()
    h.add('a', { controls: limit(max, interval), state: { shown_count: count, last_shown_at: iso(h.clock.nowMs - sinceMs) } })
    await ready(h)
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.displayedIds()).toEqual(shown ? ['a'] : [])
  })

  it('daily cap of the project: the third message of the day waits for the next day', async () => {
    const h = harness()
    h.settings.daily_cap = 2
    for (const id of ['a', 'b', 'c']) h.add(id, { triggers: [{ type: 'custom_event', name: id }] })
    await ready(h)
    for (const id of ['a', 'b', 'c']) {
      h.scheduler.trigger({ type: 'custom_event', name: id })
      await h.settle()
      h.scheduler.dismiss('close_button')
      await h.advance(31_000)
    }
    expect(h.displayedIds()).toEqual(['a', 'b'])
    expect(h.scheduler.explain('c')).toBe('frequency')
    await h.advance(86_400_000)
    h.scheduler.trigger({ type: 'custom_event', name: 'c' })
    await h.settle()
    expect(h.displayedIds()).toEqual(['a', 'b', 'c'])
  })
})

describe('control group, variant and grants (IAM-13.3 to 13.5)', () => {
  it('a control assignment runs the same rules, records control_eligible instead of drawing, and counts the occasion', async () => {
    const h = harness()
    h.add('ctl', { control: true, content_url: '', content_hash: '', variant: '' })
    await ready(h)
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.displays).toEqual([])
    expect(h.records('control_eligible')).toEqual([{ type: 'control_eligible', campaignId: 'ctl', version: 1, conversion: null }])
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.records('control_eligible')).toHaveLength(1) // once: the occasion counted as if shown
    expect(h.records('impression')).toEqual([])
  })

  it('a control waits for the same interval as a shown message (the rules are the same)', async () => {
    const h = harness()
    h.add('shown', { priority: 'high' })
    h.add('ctl', { control: true, content_url: '', content_hash: '' })
    await ready(h)
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.records('control_eligible')).toEqual([])
    h.scheduler.dismiss('close_button')
    await h.advance(30_000)
    expect(h.records('control_eligible')).toHaveLength(1)
  })

  it('a variant uses the assigned content and sends its variant in every event', async () => {
    const h = harness()
    h.add('exp', { variant: 'b' }, doc({ blocks: [{ id: 'b1', type: 'title', text: 'B' }, { id: 'x', type: 'close' }] }))
    await ready(h)
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.displays[0].content.blocks[0].text).toBe('B')
    expect(h.displays[0].ref.variant).toBe('b')
    h.scheduler.reportClick('b1', 'dismiss')
    h.scheduler.dismiss('action')
    expect(h.recorded.map((r) => [r.type, r.variant])).toEqual([['impression', 'b'], ['click', 'b'], ['dismiss', 'b']])
  })

  it('a grant enters the queue at the sync as normal priority, shows once, and sends grant_id in the events', async () => {
    const h = harness()
    h.addGrant('promo', 'grant-1')
    h.add('other', { priority: 'low' })
    await ready(h)
    expect(h.displayedIds()).toEqual(['promo'])
    expect(h.displays[0].ref.grantId).toBe('grant-1')
    h.scheduler.reportClick('b2', 'dismiss')
    h.scheduler.dismiss('action')
    expect(h.recorded.map((r) => [r.type, r.grantId])).toEqual([['impression', 'grant-1'], ['click', 'grant-1'], ['dismiss', 'grant-1']])
    await h.advance(31_000)
    await h.sync() // the next sync does not queue it again
    expect(h.displayedIds()).toEqual(['promo'])
  })

  it('a grant respects pause, the interval and one at a time', async () => {
    const h = harness()
    h.add('plain', { priority: 'high' })
    h.addGrant('promo', 'g1')
    h.scheduler.setHold('api', true)
    await ready(h)
    expect(h.displayedIds()).toEqual([]) // paused: the grant waits in the queue
    expect(h.scheduler.queued()).toEqual(['promo'])
    h.scheduler.trigger(START)
    await h.settle()
    h.scheduler.setHold('api', false)
    await h.settle()
    expect(h.displayedIds()).toEqual(['plain'])
    expect(h.scheduler.queued()).toEqual(['promo'])
    h.scheduler.dismiss('close_button')
    await h.advance(29_000)
    expect(h.displayedIds()).toEqual(['plain'])
    await h.advance(1_000)
    expect(h.displayedIds()).toEqual(['plain', 'promo'])
  })
})

describe('device rules (IAM-07.4, IAM-07.5)', () => {
  it('follows the server clock, not the device clock, for starts_at and ends_at (IAM-07.5)', async () => {
    const h = harness()
    const serverNow = h.clock.nowMs
    h.offset.ms = -3 * 86_400_000 // the device runs 3 days ahead of the server
    h.add('later', { targeting: { starts_at: iso(serverNow - 3 * 86_400_000 + 3_600_000) } })
    await ready(h)
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.displayedIds()).toEqual([]) // the device clock says it started 2 days ago; the server clock says in an hour
    expect(h.events('suppressed')).toEqual([expect.objectContaining({ campaignId: 'later', reason: 'not_started' })])
    expect(h.scheduler.explain('later')).toBe('not_started')

    const e = harness()
    e.offset.ms = 3 * 86_400_000 // the device runs 3 days behind
    e.add('over', { targeting: { ends_at: iso(e.clock.nowMs + 3 * 86_400_000 - 3_600_000) } })
    await ready(e)
    e.scheduler.trigger(START)
    await e.settle()
    expect(e.displayedIds()).toEqual([]) // the device clock says it ends in 3 days; the server clock says it ended an hour ago
    expect(e.scheduler.explain('over')).toBe('ended')
  })

  it.each([
    ['min bound by component, not by text', { min: '2.9.0' }, '2.10.0', true],
    ['min above the device', { min: '2.1.0' }, '2.0.9', false],
    ['max by component', { max: '2.9' }, '2.10.0', false],
    ['max equal to the device', { max: '2.0.0' }, '2.0.0', true],
    ['min and max around the device', { min: '1', max: '3' }, '2.5.1', true],
    ['a missing component is zero', { min: '2.0.0' }, '2', true],
    ['a version rule and an unknown device version', { min: '1.0.0' }, undefined, false],
  ])('app version: %s', async (_n, range, device, shown) => {
    const h = harness({ facts: { appVersion: device as any } })
    h.add('a', { targeting: { app_version: range } })
    await ready(h)
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.displayedIds()).toEqual(shown ? ['a'] : [])
    if (!shown) expect(h.scheduler.explain('a')).toBe('targeting_version')
  })

  it.each([
    ['ios', ['ios'], true],
    ['ios', ['android', 'web'], false],
    ['web', ['web'], true],
  ])('platform %s with %j', async (platform, platforms, shown) => {
    const h = harness({ facts: { platform: platform as any } })
    h.add('a', { targeting: { platforms: platforms as any } })
    await ready(h)
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.displayedIds()).toEqual(shown ? ['a'] : [])
    if (!shown) expect(h.scheduler.explain('a')).toBe('targeting_platform')
  })

  it.each([
    ['pt', 'pt-BR', true],
    ['pt-BR', 'pt-BR', true],
    ['pt-BR', 'pt', false],
    ['en', 'pt-BR', false],
    ['pt', 'pt_BR', true],
    ['pt', undefined, false],
  ])('locale %s on a %s device', async (wanted, device, shown) => {
    const h = harness({ facts: { locale: device as any } })
    h.add('a', { targeting: { locales: [wanted] } })
    await ready(h)
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.displayedIds()).toEqual(shown ? ['a'] : [])
    if (!shown) expect(h.scheduler.explain('a')).toBe('targeting_locale')
  })
})

describe('actions left (IAM-13.6)', () => {
  const push = { id: 'allow', type: 'button', label: 'Allow', action: { type: 'request_push_permission' } } as any
  const later = { id: 'later', type: 'button', label: 'Later', action: { type: 'dismiss' } } as any
  const close = { id: 'x', type: 'close' } as any

  it('does not show a message whose only usable button asks for a permission already granted, and emits no_actions_left', async () => {
    const h = harness({ facts: { permission: 'granted' } })
    h.add('prime', {}, doc({ blocks: [push, close] }))
    await ready(h)
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.displayedIds()).toEqual([])
    expect(h.events('error')).toEqual([expect.objectContaining({ campaignId: 'prime', code: 'no_actions_left' })])
  })

  it('a dismiss button does not count as a useful one: the push button gone leaves nothing to show', async () => {
    const h = harness({ facts: { permission: 'granted' } })
    h.add('prime', {}, doc({ blocks: [push, later] }))
    await ready(h)
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.displayedIds()).toEqual([])
    expect(h.events('error')[0].code).toBe('no_actions_left')
  })

  it('shows the same message to a device that has not granted the permission', async () => {
    const h = harness({ facts: { permission: 'default' } })
    h.add('prime', {}, doc({ blocks: [push, later] }))
    await ready(h)
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.displayedIds()).toEqual(['prime'])
  })

  it('does not show a message with no button, no close control, no backdrop and no timer', async () => {
    const h = harness()
    h.add('stuck', {}, doc({ blocks: [{ id: 't', type: 'title', text: 'x' }], dismiss: { mode: 'dismissible', backdrop: false } }))
    await ready(h)
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.displayedIds()).toEqual([])
    expect(h.events('error')).toEqual([expect.objectContaining({ campaignId: 'stuck', code: 'no_actions_left' })])
  })

  it('shows an informational message that only has a dismiss button, a close block, a timer or a backdrop', async () => {
    for (const document of [
      doc({ blocks: [later] }),
      doc({ blocks: [close], dismiss: { mode: 'dismissible', backdrop: false } }),
      doc({ blocks: [{ id: 't', type: 'title', text: 'x' }], dismiss: { mode: 'dismissible', backdrop: false, auto_dismiss_seconds: 5 } }),
      doc({ blocks: [{ id: 't', type: 'title', text: 'x' }], dismiss: { mode: 'dismissible', backdrop: true } }),
    ]) {
      const h = harness()
      h.add('info', {}, document)
      await ready(h)
      h.scheduler.trigger(START)
      await h.settle()
      expect(h.displayedIds()).toEqual(['info'])
    }
  })

  it('does not show open_store where the kit has no store address', async () => {
    const store = { id: 'u', type: 'button', label: 'Update', action: { type: 'open_store' } } as any
    const h = harness({ facts: { platform: 'ios' } })
    h.add('update', { kit: { android_store_url: 'https://play.example.test/x' } }, doc({ blocks: [store, close] }))
    await ready(h)
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.displayedIds()).toEqual([])
    const ok = harness({ facts: { platform: 'ios' } })
    ok.add('update', { kit: { ios_store_url: 'https://apps.example.test/x' } }, doc({ blocks: [store, close] }))
    await ready(ok)
    ok.scheduler.trigger(START)
    await ok.settle()
    expect(ok.displayedIds()).toEqual(['update'])
  })
})

describe('the first sync (IAM-13.8)', () => {
  it('holds a trigger that fires before the first sync for up to 5 seconds and evaluates it with what is there', async () => {
    const h = harness()
    h.add('a')
    await h.scheduler.init()
    h.scheduler.trigger(START)
    await h.advance(3_000)
    expect(h.displayedIds()).toEqual([])
    await h.sync()
    expect(h.displayedIds()).toEqual(['a'])
  })

  it('forgets the occurrence after 5 seconds', async () => {
    const h = harness()
    h.add('a')
    await h.scheduler.init()
    h.scheduler.trigger(START)
    await h.advance(5_001)
    await h.sync()
    expect(h.displayedIds()).toEqual([])
  })

  it('markReady evaluates the held trigger with the cache', async () => {
    const h = harness()
    h.add('a')
    await h.scheduler.init()
    await h.scheduler.setBundle({ version: 'cached', server_time: iso(h.clock.nowMs), settings: { ...h.settings }, campaigns: h.items, grants: [] })
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.displayedIds()).toEqual(['a'])
  })
})

describe('explain (IAM-08.9)', () => {
  it('names the first rule that blocks the message, in the order of the spec', async () => {
    const h = harness({ facts: { platform: 'web' } })
    h.add('a', { targeting: { platforms: ['ios'] } })
    h.add('b')
    h.add('c', { triggers: [{ type: 'custom_event', name: 'go' }] })
    await ready(h)
    expect(h.scheduler.explain('a')).toBe('targeting_platform')
    expect(h.scheduler.explain('c')).toBe('no_trigger_yet')
    expect(h.scheduler.explain('nope')).toBe('no_trigger_yet')
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.scheduler.explain('b')).toBeNull() // on the screen
    h.scheduler.dismiss('close_button')
    expect(h.scheduler.explain('b')).toBe('frequency') // once, already shown
    h.scheduler.setHold('api', true)
    expect(h.scheduler.explain('c')).toBe('paused')
    h.scheduler.setHold('api', false)
    h.scheduler.trigger({ type: 'custom_event', name: 'go' })
    await h.settle()
    expect(h.scheduler.explain('c')).toBe('min_interval')
  })

  it('says queue_wait for a message waiting behind another one on the screen', async () => {
    const h = harness()
    h.add('a', { priority: 'high' })
    h.add('b')
    await ready(h)
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.scheduler.explain('b')).toBe('queue_wait')
  })
})

describe('two tabs (IAM-08)', () => {
  it('only one tab shows: the other waits for the lock of 10 s and shows after the first closes', async () => {
    const lock = { holder: '' as string, acquire(who: string) { if (this.holder && this.holder !== who) return false; this.holder = who; return true }, release(who: string) { if (this.holder === who) this.holder = '' } }
    const clockHarness = harness()
    const a = harness({ clock: clockHarness.clock, tabLock: { acquire: () => lock.acquire('a'), release: () => lock.release('a') } })
    const b = harness({ clock: clockHarness.clock, tabLock: { acquire: () => lock.acquire('b'), release: () => lock.release('b') } })
    for (const t of [a, b]) {
      t.add('m')
      await ready(t)
    }
    a.scheduler.trigger(START)
    b.scheduler.trigger(START)
    await a.settle()
    expect(a.displayedIds()).toEqual(['m'])
    expect(b.displayedIds()).toEqual([])
    a.scheduler.dismiss('close_button')
    await a.advance(1_000)
    expect(b.displayedIds()).toEqual(['m'])
  })
})

describe('automatic dismissal (IAM-08.6, IAM-08.10)', () => {
  const timed = (seconds: number) => doc({ blocks: [{ id: 't', type: 'title', text: 'x' }], dismiss: { mode: 'dismissible', backdrop: false, auto_dismiss_seconds: seconds } })

  it('dismisses with the reason timeout after the seconds', async () => {
    const h = harness()
    h.add('a', {}, timed(5))
    await ready(h)
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.displays[0].autoDismissSeconds).toBe(5)
    await h.advance(4_999)
    expect(h.scheduler.current()).not.toBeNull()
    await h.advance(1)
    expect(h.scheduler.current()).toBeNull()
    expect(h.records('dismiss')).toEqual([expect.objectContaining({ reason: 'timeout' })])
    expect(h.events('didDismiss')).toEqual([expect.objectContaining({ reason: 'timeout' })])
    expect(h.hides.count).toBe(1)
  })

  it('pauses the countdown while the pointer, a touch or the focus is on the message, and goes on after', async () => {
    const h = harness()
    h.add('a', {}, timed(5))
    await ready(h)
    h.scheduler.trigger(START)
    await h.settle()
    await h.advance(3_000)
    h.scheduler.setInteraction(true)
    await h.advance(100_000)
    expect(h.scheduler.current()).not.toBeNull()
    h.scheduler.setInteraction(false)
    await h.advance(1_999)
    expect(h.scheduler.current()).not.toBeNull()
    await h.advance(1)
    expect(h.scheduler.current()).toBeNull()
  })

  it('never dismisses by timeout while a screen reader is on the message', async () => {
    const h = harness()
    h.add('a', {}, timed(5))
    await ready(h)
    h.scheduler.trigger(START)
    await h.settle()
    h.scheduler.setScreenReader(true)
    await h.advance(600_000)
    expect(h.scheduler.current()).not.toBeNull()
    expect(h.records('dismiss')).toEqual([])
  })

  it('also reads auto_dismiss_seconds from the controls of the campaign', async () => {
    const h = harness()
    h.add('a', { controls: { auto_dismiss_seconds: 3 } }, doc({ blocks: [{ id: 't', type: 'title', text: 'x' }], dismiss: { mode: 'dismissible', backdrop: false } }))
    await ready(h)
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.displays[0].autoDismissSeconds).toBe(3)
  })
})

describe('events and counts', () => {
  it('records the impression when the host reports the first frame, with timing from the trigger, and not before', async () => {
    const h = harness({ autoRender: false })
    h.add('a')
    await ready(h)
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.displays).toHaveLength(1)
    expect(h.records('impression')).toEqual([])
    await h.advance(180)
    h.scheduler.reportDisplayed()
    expect(h.records('impression')).toEqual([{ type: 'impression', campaignId: 'a', version: 1, conversion: null }])
    expect(h.events('didDisplay')).toEqual([expect.objectContaining({ campaignId: 'a', timing_ms: 180 })])
    expect(h.events('willDisplay')).toHaveLength(1)
  })

  it('a render that fails records no impression and does not count against the frequency', async () => {
    const h = harness({ autoRender: false })
    h.add('a')
    await ready(h)
    h.scheduler.trigger(START)
    await h.settle()
    h.scheduler.reportRenderFailed('render_timeout')
    expect(h.records('impression')).toEqual([])
    expect(h.events('error')).toEqual([expect.objectContaining({ campaignId: 'a', code: 'render_timeout' })])
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.displays).toHaveLength(2)
  })

  it('skips a campaign whose resources are not ready, with the error content_unavailable', async () => {
    const h = harness()
    h.add('a')
    h.docs.delete('a')
    await ready(h)
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.displays).toEqual([])
    expect(h.events('error')).toEqual([expect.objectContaining({ campaignId: 'a', code: 'content_unavailable' })])
  })

  it('ignores a campaign the new bundle no longer lists, also from the queue', async () => {
    const h = harness()
    h.settings.paused = true
    h.add('a')
    await ready(h)
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.scheduler.queued()).toEqual(['a'])
    h.items.length = 0
    h.settings.paused = false
    await h.sync()
    expect(h.scheduler.queued()).toEqual([])
    expect(h.displays).toEqual([])
  })
})

describe('the hook decisions at the scheduler (IAM-17.1, 17.2)', () => {
  it('defer keeps it queued and asks again at the next evaluation; discard drops it; discard that counts spends the frequency', async () => {
    const h = harness()
    h.add('a')
    await ready(h)
    h.beforeDisplay.fn = async () => 'defer'
    h.scheduler.trigger(START)
    await h.settle()
    expect(h.displays).toEqual([])
    expect(h.scheduler.queued()).toEqual(['a'])
    h.beforeDisplay.fn = async () => 'show'
    await h.scheduler.evaluateQueue()
    await h.settle()
    expect(h.displayedIds()).toEqual(['a'])

    const d = harness()
    d.add('a', { controls: { frequency: { mode: 'every_trigger' } } })
    await ready(d)
    d.beforeDisplay.fn = async () => 'discard'
    d.scheduler.trigger(START)
    await d.settle()
    expect(d.scheduler.queued()).toEqual([])
    d.beforeDisplay.fn = async () => 'show'
    d.scheduler.trigger(START)
    await d.settle()
    expect(d.displayedIds()).toEqual(['a'])

    const c = harness()
    c.add('a')
    await ready(c)
    c.beforeDisplay.fn = async () => ({ action: 'discard', countAgainstFrequency: true })
    c.scheduler.trigger(START)
    await c.settle()
    c.beforeDisplay.fn = async () => 'show'
    c.scheduler.trigger(START)
    await c.settle()
    expect(c.displays).toEqual([]) // once: the discarded occurrence counted
  })
})

describe('the session (IAM-06.6, IAM-06.7)', () => {
  it('fires session_start on a new session and cancels pending delays when the session ends', async () => {
    const h = harness({ withSession: true })
    h.add('s', { triggers: [{ type: 'session_start', delay_seconds: 5 }] })
    await ready(h)
    h.session!.start()
    await h.advance(2_000)
    h.session!.restart()
    await h.advance(2_000)
    expect(h.displays).toEqual([])
    await h.advance(1_000) // the second session's own delay has run 3 s of 5... still waiting
    expect(h.displays).toEqual([])
    await h.advance(2_000)
    expect(h.displayedIds()).toEqual(['s'])
  })
})
