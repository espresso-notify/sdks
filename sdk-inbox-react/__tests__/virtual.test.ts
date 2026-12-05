// feature: inbox.ui
import { OVERSCAN, VIRTUAL_THRESHOLD, computeWindow } from '../src/virtual'

const fixed = (h: number) => (): number => h

describe('the window of a long list (INB-21.7)', () => {
  it('starts above 100 rows', () => {
    expect(VIRTUAL_THRESHOLD).toBe(100)
  })

  it('at the top it renders the rows in view plus the margin, and the spacer below holds the rest', () => {
    const w = computeWindow({ count: 1000, heightOf: fixed(80), scrollTop: 0, viewport: 800 })
    expect(w.start).toBe(0)
    expect(w.end).toBe(10 + OVERSCAN)
    expect(w.before).toBe(0)
    expect(w.after).toBe((1000 - w.end) * 80)
    expect(w.total).toBe(80000)
  })

  it('in the middle the spacers on both sides add up to the rows that are not rendered', () => {
    const w = computeWindow({ count: 1000, heightOf: fixed(80), scrollTop: 40000, viewport: 800 })
    expect(w.start).toBe(500 - OVERSCAN)
    expect(w.end).toBe(510 + OVERSCAN)
    expect(w.before + w.after + (w.end - w.start) * 80).toBe(80000)
  })

  it('at the end it renders the last rows and no spacer after', () => {
    const w = computeWindow({ count: 1000, heightOf: fixed(80), scrollTop: 79200, viewport: 800 })
    expect(w.end).toBe(1000)
    expect(w.after).toBe(0)
  })

  it('follows rows of different heights', () => {
    const heightOf = (i: number): number => (i < 5 ? 200 : 50)
    const w = computeWindow({ count: 300, heightOf, scrollTop: 1000, viewport: 500 })
    // The first five rows are 1000 px; the view starts at row 5 and holds 10 rows of 50.
    expect(w.start).toBe(5 - OVERSCAN < 0 ? 0 : 5 - OVERSCAN)
    expect(w.end).toBe(5 + 10 + OVERSCAN)
    expect(w.total).toBe(5 * 200 + 295 * 50)
  })

  it('a list scrolled out of view above still renders its first rows when it is about to appear, and nothing breaks for an empty one', () => {
    expect(computeWindow({ count: 0, heightOf: fixed(80), scrollTop: 0, viewport: 800 })).toEqual({ start: 0, end: 0, before: 0, after: 0, total: 0 })
    const w = computeWindow({ count: 500, heightOf: fixed(80), scrollTop: -300, viewport: 800 })
    expect(w.start).toBe(0)
  })
})
