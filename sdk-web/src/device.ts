/**
 * The brand and the model of the browser (device-model-2026-11, COLL-05).
 *
 * Only what the browser itself reports: the UA Client Hints (`navigator.userAgentData`) and, when the browser has no
 * hints, the family of the browser read from the user agent. The model comes from the high-entropy `model` hint
 * alone, which only some browsers answer (Chrome on Android answers the model of the phone).
 *
 * Nothing here probes: no canvas, no fonts, no timing, no screen. The SDK asks the browser one question and waits
 * at most {@link HINT_TIMEOUT_MS} for the answer; a browser that has no hints, that refuses or that takes too long
 * leaves the two fields empty and the subscription goes on as it was.
 */

/** The UA Client Hints the SDK reads. */
export interface UserAgentDataLike {
  brands?: Array<{ brand?: string; version?: string }>;
  getHighEntropyValues?: (hints: string[]) => Promise<{ brands?: Array<{ brand?: string; version?: string }>; model?: string }>;
}

/** The part of the browser the SDK reads. */
export interface NavigatorLike {
  userAgent?: string;
  userAgentData?: UserAgentDataLike;
}

/** What the SDK tells the server about the browser. */
export interface DeviceBrandModel {
  /** The brand of the browser ("Google Chrome"), empty when the browser says nothing. */
  brand?: string;
  /** The model of the device ("Pixel 8"), empty when the browser does not answer the hint. */
  model?: string;
}

/** How long the SDK waits for the browser to answer the hint before it goes on without it. */
export const HINT_TIMEOUT_MS = 200;

/**
 * The answer of the browser, or `undefined` when it does not come in time or it fails.
 *
 * The timer is cleared when the answer wins, so a page that waits for the hint does not keep a pending timer.
 */
function withTimeout<T>(work: Promise<T>, ms: number): Promise<T | undefined> {
  return new Promise<T | undefined>((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(undefined);
      }
    }, ms);
    const finish = (value: T | undefined) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(value);
      }
    };
    work.then((value) => finish(value), () => finish(undefined));
  });
}

/**
 * The brand of the browser, from the brands of the hints.
 *
 * The list of the hints names the browser and the engine it runs on ("Chromium" and a brand of grease the browser
 * makes up); the brand that names the browser itself is the one that is neither of those.
 */
function brandOfHints(brands?: Array<{ brand?: string; version?: string }>): string | undefined {
  const names = (brands ?? []).map((entry) => (entry.brand ?? "").trim()).filter((name) => name !== "");
  if (names.length === 0) return undefined;
  const named = names.find((name) => name !== "Not A Brand" && name !== "Chromium");
  return named ?? names.find((name) => name !== "Not A Brand") ?? names[0];
}

/**
 * The family of the browser, read from the user agent: the name a person would say ("Google Chrome").
 *
 * It is the fallback for the brand when the browser has no hints, and never a model.
 */
export function browserFamily(userAgent: string): string | undefined {
  if (!userAgent) return undefined;
  if (/Edg\//.test(userAgent)) return "Microsoft Edge";
  if (/OPR\/|OPiOS\//.test(userAgent)) return "Opera";
  if (/SamsungBrowser\//.test(userAgent)) return "Samsung Internet";
  if (/Firefox\//.test(userAgent)) return "Firefox";
  if (/Chrome\//.test(userAgent)) return "Google Chrome";
  if (/Safari\//.test(userAgent)) return "Safari";
  return undefined;
}

/**
 * The brand and the model of the browser, as the browser reports them.
 *
 * Never throws and never waits long: the question of the high-entropy hint is raced against
 * {@link HINT_TIMEOUT_MS}, and a browser with no hints, a refusal or a slow answer gives empty fields.
 *
 * @param navigator The browser to ask; the one of the page when the caller gives none.
 * @param timeoutMs How long to wait for the answer of the hint.
 */
export async function collectDeviceBrandModel(
  navigator?: NavigatorLike,
  timeoutMs: number = HINT_TIMEOUT_MS,
): Promise<DeviceBrandModel> {
  const nav = navigator ?? (globalThis as { navigator?: NavigatorLike }).navigator;
  if (!nav) return {};

  const family = browserFamily(nav.userAgent ?? "");
  const data = nav.userAgentData;

  // A browser with no hints: the family is all the SDK knows, and no model is invented.
  if (!data || typeof data.getHighEntropyValues !== "function") {
    return family ? { brand: family } : {};
  }

  let hints: { brands?: Array<{ brand?: string; version?: string }>; model?: string } | undefined;
  try {
    hints = await withTimeout(Promise.resolve(data.getHighEntropyValues(["model"])), timeoutMs);
  } catch {
    hints = undefined;
  }

  const brand = brandOfHints(hints?.brands) ?? brandOfHints(data.brands) ?? family;
  const model = typeof hints?.model === "string" && hints.model.trim() ? hints.model.trim() : undefined;

  const out: DeviceBrandModel = {};
  if (brand) out.brand = brand;
  if (model) out.model = model;
  return out;
}
