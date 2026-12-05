import type { Ports } from './ports';
export declare const BACKOFF_BASE_MS = 2000;
export declare const BACKOFF_CAP_MS: number;
export declare const BACKOFF_JITTER_RATIO = 0.25;
/**
 * The wait before retry number `attempt` (1 for the first): 2 s, doubled each time, at most 5 minutes, less up to 25% of jitter so a crowd of
 * devices does not come back together (IAM-12.8). The result never passes the cap.
 */
export declare function backoffDelayMs(attempt: number, ports: Pick<Ports, 'random'>): number;
