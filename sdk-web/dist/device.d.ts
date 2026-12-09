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
    brands?: Array<{
        brand?: string;
        version?: string;
    }>;
    getHighEntropyValues?: (hints: string[]) => Promise<{
        brands?: Array<{
            brand?: string;
            version?: string;
        }>;
        model?: string;
    }>;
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
export declare const HINT_TIMEOUT_MS = 200;
/**
 * The family of the browser, read from the user agent: the name a person would say ("Google Chrome").
 *
 * It is the fallback for the brand when the browser has no hints, and never a model.
 */
export declare function browserFamily(userAgent: string): string | undefined;
/**
 * The brand and the model of the browser, as the browser reports them.
 *
 * Never throws and never waits long: the question of the high-entropy hint is raced against
 * {@link HINT_TIMEOUT_MS}, and a browser with no hints, a refusal or a slow answer gives empty fields.
 *
 * @param navigator The browser to ask; the one of the page when the caller gives none.
 * @param timeoutMs How long to wait for the answer of the hint.
 */
export declare function collectDeviceBrandModel(navigator?: NavigatorLike, timeoutMs?: number): Promise<DeviceBrandModel>;
