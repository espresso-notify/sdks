// feature: inapp.messages
// feature: inapp.triggers
import * as fs from 'fs'
import * as path from 'path'
import { createDelayRunner, conditionHolds, evaluate, matchFilter, matchUrlRule } from '../src/inapp/triggers'
import type { Trigger, TriggerFilter, UrlRule } from '../src/inapp/types'
import { FakeClock } from './helpers/fakes'
import { item } from './helpers/inapp'

const CASES: Array<{ name: string; url: string; include: UrlRule[]; exclude: UrlRule[]; match: boolean }> = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', '..', 'sdk-parity', 'fixtures', 'inapp-url-rules.json'), 'utf8'),
).cases

describe('matchUrlRule over the shared table (IAM-06.4, IAM-06.5, IAM-06.8)', () => {
  it('has at least 30 cases', () => {
    expect(CASES.length).toBeGreaterThanOrEqual(30)
  })
  it.each(CASES.map((c) => [c.name, c] as const))('%s', (_name, c) => {
    expect(matchUrlRule({ include: c.include, exclude: c.exclude }, c.url)).toBe(c.match)
  })
  it('the spec example: /products/:id', () => {
    const rule = { include: [{ part: 'path', op: 'pattern', value: '/products/:id' } as UrlRule] }
    expect([`/products/42`, `/products/42/`, `/products`, `/products/42/reviews`].map((p) => matchUrlRule(rule, 'https://x.test' + p))).toEqual([true, true, false, false])
  })
})

describe('filters of a custom event (IAM-06.2)', () => {
  const f = (op: TriggerFilter['op'], value?: TriggerFilter['value']): TriggerFilter => ({ property: 'total', op, value })
  it.each([
    ['eq', 100, { total: 100 }, { total: 99 }],
    ['eq', 'gold', { total: 'gold' }, { total: 'silver' }],
    ['eq', true, { total: true }, { total: false }],
    ['neq', 100, { total: 99 }, { total: 100 }],
    ['gt', 100, { total: 101 }, { total: 100 }],
    ['gte', 100, { total: 100 }, { total: 99.99 }],
    ['lt', 100, { total: 99 }, { total: 100 }],
    ['lte', 100, { total: 100 }, { total: 101 }],
    ['contains', 'ab', { total: 'xxabxx' }, { total: 'xxbaxx' }],
    ['exists', undefined, { total: 0 }, { other: 1 }],
  ] as const)('%s: matches and does not match', (op, value, yes, no) => {
    expect(matchFilter(f(op, value as any), yes as any)).toBe(true)
    expect(matchFilter(f(op, value as any), no as any)).toBe(false)
  })
  it('compares a number with a numeric string as numbers, and refuses a non-number for gt', () => {
    expect(matchFilter(f('eq', '100'), { total: 100 })).toBe(true)
    expect(matchFilter(f('gt', 5), { total: 'abc' })).toBe(false)
    expect(matchFilter(f('gt', 5), {})).toBe(false)
  })
  it('contains also looks inside a list, and neq is true for a missing property', () => {
    expect(matchFilter(f('contains', 'a'), { total: ['a', 'b'] })).toBe(true)
    expect(matchFilter(f('contains', 'z'), { total: ['a', 'b'] })).toBe(false)
    expect(matchFilter(f('neq', 1), {})).toBe(true)
  })
})

describe('evaluate (IAM-13.1)', () => {
  const ctx = { platform: 'web' as const, screen: null, url: null }
  const campaign = (id: string, triggers: Trigger[]) => item(id, { triggers }).item

  it('fires session_start, push_open (with the category), screen_view and custom_event', () => {
    const a = campaign('a', [{ type: 'session_start' }])
    const b = campaign('b', [{ type: 'push_open', category: 'promo' }])
    const c = campaign('c', [{ type: 'push_open' }])
    const d = campaign('d', [{ type: 'screen_view', screen: 'Cart' }])
    const e = campaign('e', [{ type: 'custom_event', name: 'order_completed', filters: [{ property: 'total', op: 'gte', value: 100 }] }])
    const all = [a, b, c, d, e]
    const ids = (ev: Parameters<typeof evaluate>[0]) => evaluate(ev, all, ctx).map((m) => m.item.id)
    expect(ids({ type: 'session_start' })).toEqual(['a'])
    expect(ids({ type: 'push_open', category: 'promo' })).toEqual(['b', 'c'])
    expect(ids({ type: 'push_open', category: 'other' })).toEqual(['c'])
    expect(ids({ type: 'screen_view', screen: 'Cart' })).toEqual(['d'])
    expect(ids({ type: 'screen_view', screen: 'Home' })).toEqual([])
    expect(ids({ type: 'custom_event', name: 'order_completed', properties: { total: 100 } })).toEqual(['e'])
    expect(ids({ type: 'custom_event', name: 'order_completed', properties: { total: 99 } })).toEqual([])
    expect(ids({ type: 'custom_event', name: 'other', properties: { total: 500 } })).toEqual([])
  })

  it('evaluates filters over the properties of that call only', () => {
    const e = campaign('e', [{ type: 'custom_event', name: 'order_completed', filters: [{ property: 'total', op: 'gte', value: 100 }] }])
    expect(evaluate({ type: 'custom_event', name: 'order_completed', properties: { total: 150 } }, [e], ctx)).toHaveLength(1)
    expect(evaluate({ type: 'custom_event', name: 'order_completed' }, [e], ctx)).toHaveLength(0)
  })

  it('combines triggers by or and matches a campaign once, with the delay of the trigger that fired', () => {
    const a = campaign('a', [{ type: 'screen_view', screen: 'Cart', delay_seconds: 7 }, { type: 'session_start' }, { type: 'session_start', delay_seconds: 9 }])
    const m = evaluate({ type: 'session_start' }, [a], ctx)
    expect(m).toHaveLength(1)
    expect(m[0].triggerIndex).toBe(1)
    expect(m[0].delaySeconds).toBe(0)
    expect(evaluate({ type: 'screen_view', screen: 'Cart' }, [a], ctx)[0].delaySeconds).toBe(7)
  })

  it('evaluates a url_rule only on web and only for an address change', () => {
    const u = campaign('u', [{ type: 'url_rule', include: [{ part: 'path', op: 'pattern', value: '/products/:id' }], exclude: [{ part: 'query', op: 'equals', value: '1', param: 'nope' }] }])
    expect(evaluate({ type: 'url_change', url: 'https://x.test/products/9' }, [u], ctx)).toHaveLength(1)
    expect(evaluate({ type: 'url_change', url: 'https://x.test/products/9?nope=1' }, [u], ctx)).toHaveLength(0)
    expect(evaluate({ type: 'url_change', url: 'https://x.test/products/9' }, [u], { platform: 'ios' })).toHaveLength(0)
    expect(evaluate({ type: 'session_start' }, [u], ctx)).toHaveLength(0)
  })

  it('knows when a screen or url condition no longer holds (IAM-08.1)', () => {
    const screen: Trigger = { type: 'screen_view', screen: 'Cart' }
    expect(conditionHolds(screen, { platform: 'ios', screen: 'Cart' })).toBe(true)
    expect(conditionHolds(screen, { platform: 'ios', screen: 'Home' })).toBe(false)
    const url: Trigger = { type: 'url_rule', include: [{ part: 'path', op: 'equals', value: '/a' }] }
    expect(conditionHolds(url, { platform: 'web', url: 'https://x.test/a' })).toBe(true)
    expect(conditionHolds(url, { platform: 'web', url: 'https://x.test/b' })).toBe(false)
    expect(conditionHolds({ type: 'session_start' }, { platform: 'ios' })).toBe(true)
  })
})

describe('delay_seconds (IAM-06.7)', () => {
  function setup(foreground = true) {
    const clock = new FakeClock()
    const fired: string[] = []
    const runner = createDelayRunner({ ports: clock.ports(), foreground, fire: (m) => fired.push(m.item.id) })
    const match = (id: string, trigger: Trigger, delaySeconds: number) => ({ item: item(id).item, triggerIndex: 0, trigger, delaySeconds })
    return { clock, fired, runner, match }
  }

  it('fires a zero delay at once and a delay after its seconds', async () => {
    const { clock, fired, runner, match } = setup()
    runner.schedule(match('now', { type: 'session_start' }, 0))
    runner.schedule(match('later', { type: 'session_start' }, 5))
    expect(fired).toEqual(['now'])
    await clock.advance(4_999)
    expect(fired).toEqual(['now'])
    await clock.advance(1)
    expect(fired).toEqual(['now', 'later'])
  })

  it('counts only the foreground: pauses in the background and goes on in the foreground', async () => {
    const { clock, fired, runner, match } = setup()
    runner.schedule(match('a', { type: 'session_start' }, 5))
    await clock.advance(3_000)
    runner.pause()
    await clock.advance(100_000)
    expect(fired).toEqual([])
    runner.resume()
    await clock.advance(1_999)
    expect(fired).toEqual([])
    await clock.advance(1)
    expect(fired).toEqual(['a'])
  })

  it('does not count while the app is already in the background when the delay starts', async () => {
    const { clock, fired, runner, match } = setup(false)
    runner.schedule(match('a', { type: 'session_start' }, 2))
    await clock.advance(60_000)
    expect(fired).toEqual([])
    runner.resume()
    await clock.advance(2_000)
    expect(fired).toEqual(['a'])
  })

  it('cancels every delay when the session ends', async () => {
    const { clock, fired, runner, match } = setup()
    runner.schedule(match('a', { type: 'session_start' }, 5))
    runner.schedule(match('b', { type: 'custom_event', name: 'x' }, 6))
    runner.cancelAll()
    await clock.advance(60_000)
    expect(fired).toEqual([])
    expect(runner.pending()).toBe(0)
  })

  it('cancels only the delays of screen triggers when the screen changes', async () => {
    const { clock, fired, runner, match } = setup()
    runner.schedule(match('screen', { type: 'screen_view', screen: 'Cart' }, 5))
    runner.schedule(match('event', { type: 'custom_event', name: 'x' }, 5))
    runner.cancelScreenTriggers()
    await clock.advance(5_000)
    expect(fired).toEqual(['event'])
  })
})
