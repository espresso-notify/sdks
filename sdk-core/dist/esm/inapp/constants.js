/**
 * The behaviour numbers of the engine. The same values live in `sdk-parity/constants.json` (keys `inapp.*`) and a test fails when they differ.
 */
export const INAPP_QUEUE_MAX = 5;
export const INAPP_DEFAULT_MIN_INTERVAL_SECONDS = 30;
export const INAPP_STALE_TRIGGER_SECONDS = 120;
export const INAPP_RENDER_TIMEOUT_SECONDS = 2;
export const INAPP_PREFETCH_CONCURRENCY = 3;
export const INAPP_PREFETCH_BUDGET_BYTES = 3 * 1024 * 1024;
export const INAPP_EVENT_BATCH_MAX = 100;
export const INAPP_EVENT_FLUSH_SIZE = 20;
export const INAPP_EVENT_FLUSH_SECONDS = 30;
export const INAPP_EVENT_QUEUE_MAX = 500;
export const INAPP_SYNC_MIN_SECONDS = 60;
export const INAPP_FOREGROUND_RESYNC_MINUTES = 15;
export const INAPP_HOLD_BEFORE_SYNC_SECONDS = 5;
export const INAPP_BEFORE_DISPLAY_TIMEOUT_MS = 1000;
export const INAPP_TAB_LOCK_SECONDS = 10;
export const INAPP_ATTRIBUTE_KEYS_MAX = 20;
