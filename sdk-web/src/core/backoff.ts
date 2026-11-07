import type { Ports } from './ports'

export const BACKOFF_BASE_MS = 2000
export const BACKOFF_CAP_MS = 5 * 60 * 1000
export const BACKOFF_JITTER_RATIO = 0.25

/**
 * The wait before retry number `attempt` (1 for the first): 2 s, doubled each time, at most 5 minutes, less up to 25% of jitter so a crowd of
 * devices does not come back together (IAM-12.8). The result never passes the cap.
 */
export function backoffDelayMs(attempt: number, ports: Pick<Ports, 'random'>): number {
  const exponent = Math.min(Math.max(attempt, 1) - 1, 30)
  const raw = Math.min(BACKOFF_CAP_MS, BACKOFF_BASE_MS * Math.pow(2, exponent))
  return Math.round(raw * (1 - BACKOFF_JITTER_RATIO * ports.random()))
}
