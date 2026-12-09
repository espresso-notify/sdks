"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.HINT_TIMEOUT_MS = void 0;
exports.browserFamily = browserFamily;
exports.collectDeviceBrandModel = collectDeviceBrandModel;
/** How long the SDK waits for the browser to answer the hint before it goes on without it. */
exports.HINT_TIMEOUT_MS = 200;
/**
 * The answer of the browser, or `undefined` when it does not come in time or it fails.
 *
 * The timer is cleared when the answer wins, so a page that waits for the hint does not keep a pending timer.
 */
function withTimeout(work, ms) {
    return new Promise((resolve) => {
        let settled = false;
        const timer = setTimeout(() => {
            if (!settled) {
                settled = true;
                resolve(undefined);
            }
        }, ms);
        const finish = (value) => {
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
function brandOfHints(brands) {
    var _a;
    const names = (brands !== null && brands !== void 0 ? brands : []).map((entry) => { var _a; return ((_a = entry.brand) !== null && _a !== void 0 ? _a : "").trim(); }).filter((name) => name !== "");
    if (names.length === 0)
        return undefined;
    const named = names.find((name) => name !== "Not A Brand" && name !== "Chromium");
    return (_a = named !== null && named !== void 0 ? named : names.find((name) => name !== "Not A Brand")) !== null && _a !== void 0 ? _a : names[0];
}
/**
 * The family of the browser, read from the user agent: the name a person would say ("Google Chrome").
 *
 * It is the fallback for the brand when the browser has no hints, and never a model.
 */
function browserFamily(userAgent) {
    if (!userAgent)
        return undefined;
    if (/Edg\//.test(userAgent))
        return "Microsoft Edge";
    if (/OPR\/|OPiOS\//.test(userAgent))
        return "Opera";
    if (/SamsungBrowser\//.test(userAgent))
        return "Samsung Internet";
    if (/Firefox\//.test(userAgent))
        return "Firefox";
    if (/Chrome\//.test(userAgent))
        return "Google Chrome";
    if (/Safari\//.test(userAgent))
        return "Safari";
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
async function collectDeviceBrandModel(navigator, timeoutMs = exports.HINT_TIMEOUT_MS) {
    var _a, _b, _c;
    const nav = navigator !== null && navigator !== void 0 ? navigator : globalThis.navigator;
    if (!nav)
        return {};
    const family = browserFamily((_a = nav.userAgent) !== null && _a !== void 0 ? _a : "");
    const data = nav.userAgentData;
    // A browser with no hints: the family is all the SDK knows, and no model is invented.
    if (!data || typeof data.getHighEntropyValues !== "function") {
        return family ? { brand: family } : {};
    }
    let hints;
    try {
        hints = await withTimeout(Promise.resolve(data.getHighEntropyValues(["model"])), timeoutMs);
    }
    catch (_d) {
        hints = undefined;
    }
    const brand = (_c = (_b = brandOfHints(hints === null || hints === void 0 ? void 0 : hints.brands)) !== null && _b !== void 0 ? _b : brandOfHints(data.brands)) !== null && _c !== void 0 ? _c : family;
    const model = typeof (hints === null || hints === void 0 ? void 0 : hints.model) === "string" && hints.model.trim() ? hints.model.trim() : undefined;
    const out = {};
    if (brand)
        out.brand = brand;
    if (model)
        out.model = model;
    return out;
}
