"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BACKOFF_JITTER_RATIO = exports.BACKOFF_CAP_MS = exports.BACKOFF_BASE_MS = void 0;
exports.backoffDelayMs = backoffDelayMs;
exports.BACKOFF_BASE_MS = 2000;
exports.BACKOFF_CAP_MS = 5 * 60 * 1000;
exports.BACKOFF_JITTER_RATIO = 0.25;
/**
 * The wait before retry number `attempt` (1 for the first): 2 s, doubled each time, at most 5 minutes, less up to 25% of jitter so a crowd of
 * devices does not come back together (IAM-12.8). The result never passes the cap.
 */
function backoffDelayMs(attempt, ports) {
    const exponent = Math.min(Math.max(attempt, 1) - 1, 30);
    const raw = Math.min(exports.BACKOFF_CAP_MS, exports.BACKOFF_BASE_MS * Math.pow(2, exponent));
    return Math.round(raw * (1 - exports.BACKOFF_JITTER_RATIO * ports.random()));
}
