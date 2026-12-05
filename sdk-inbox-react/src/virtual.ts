/** The list is windowed above this many rows (INB-21.7). */
export const VIRTUAL_THRESHOLD = 100
export const ROW_ESTIMATE = 84
export const OVERSCAN = 6

export interface WindowInput {
  count: number
  /** The height of a row, measured or estimated. */
  heightOf(index: number): number
  /** How far the top of the list is above the top of the viewport (0 when it is still in view). */
  scrollTop: number
  viewport: number
}

export interface WindowResult {
  start: number
  /** One past the last row to render. */
  end: number
  /** Height of the rows before `start` and after `end`, for the spacers. */
  before: number
  after: number
  total: number
}

/** Which rows are in view, plus a few rows of margin on each side. */
export function computeWindow(input: WindowInput): WindowResult {
  const { count, heightOf, scrollTop, viewport } = input
  const offsets: number[] = new Array(count + 1)
  offsets[0] = 0
  for (let i = 0; i < count; i++) offsets[i + 1] = offsets[i] + heightOf(i)
  const total = offsets[count]
  if (count === 0) return { start: 0, end: 0, before: 0, after: 0, total: 0 }
  const top = Math.max(0, scrollTop)
  const bottom = top + Math.max(0, viewport)
  let first = 0
  while (first < count - 1 && offsets[first + 1] <= top) first++
  let last = first
  while (last < count - 1 && offsets[last + 1] < bottom) last++
  const start = Math.max(0, first - OVERSCAN)
  const end = Math.min(count, last + 1 + OVERSCAN)
  return { start, end, before: offsets[start], after: total - offsets[end], total }
}
