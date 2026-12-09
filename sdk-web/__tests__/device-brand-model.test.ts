/**
 * @jest-environment node
 *
 * device-model-2026-11 (COLL-05, DVM-07): the Web SDK tells the server which browser the visitor has and which
 * phone, when the browser says. The UA Client Hints are asked once and waited at most 200 ms for; a browser with no
 * hints, a refusal or a slow answer leaves the fields empty and the subscription goes on as it was. Nothing is
 * probed: no canvas, no fonts, no timing.
 */
import { WebPushClient } from "../src/index";
import { browserFamily, collectDeviceBrandModel, HINT_TIMEOUT_MS } from "../src/device";
import { FakeBrowser, fakeFetch, installFakeBrowser, makeSubscription } from "../test-support/fakeBrowser";
import { fakeIndexedDB } from "../test-support/fakeIndexedDB";
import { fakeStorage, installStorage } from "../test-support/fakeStorage";

const UA_CHROME =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";
const BRANDS = [
  { brand: "Not A Brand", version: "99" },
  { brand: "Chromium", version: "120" },
  { brand: "Google Chrome", version: "120" },
];

describe("the brand and the model of the browser (COLL-05)", () => {
  it("asks for the high-entropy model hint and reads the brand and the model of the answer", async () => {
    const getHighEntropyValues = jest.fn(async () => ({ brands: BRANDS, model: "Pixel 8" }));

    const device = await collectDeviceBrandModel({ userAgent: UA_CHROME, userAgentData: { brands: BRANDS, getHighEntropyValues } });

    expect(getHighEntropyValues).toHaveBeenCalledWith(["model"]);
    expect(device.brand).toBe("Google Chrome");
    expect(device.model).toBe("Pixel 8");
  });

  it("a browser with no hints sends the family of the browser and no model", async () => {
    const device = await collectDeviceBrandModel({ userAgent: UA_CHROME });

    expect(device.brand).toBe("Google Chrome");
    expect(device.model).toBeUndefined();
  });

  it("a browser that refuses the hint sends no model and does not throw", async () => {
    const getHighEntropyValues = jest.fn(async () => {
      throw new Error("the browser refused");
    });
    const device = await collectDeviceBrandModel({
      userAgent: UA_CHROME,
      userAgentData: { brands: [], getHighEntropyValues },
    });

    // The hint is asked once: a refusal is not retried (no retry loop).
    expect(getHighEntropyValues).toHaveBeenCalledTimes(1);

    // The family of the browser is the fallback of the brand.
    expect(device.brand).toBe("Google Chrome");
    expect(device.model).toBeUndefined();
  });

  it("a browser that takes too long is not waited for", async () => {
    const getHighEntropyValues = jest.fn(() => new Promise<never>(() => {}));
    const device = await collectDeviceBrandModel(
      { userAgent: UA_CHROME, userAgentData: { brands: BRANDS, getHighEntropyValues } },
      20,
    );

    // The slow answer is not asked again (no retry loop).
    expect(getHighEntropyValues).toHaveBeenCalledTimes(1);

    expect(device.model).toBeUndefined();
    // The brands the browser has without asking are enough for the brand.
    expect(device.brand).toBe("Google Chrome");
  });

  it("a browser whose hint throws at once, before any answer, is asked once and does not throw", async () => {
    const getHighEntropyValues = jest.fn((): Promise<never> => {
      throw new Error("the browser threw synchronously");
    });

    const device = await collectDeviceBrandModel({ userAgent: UA_CHROME, userAgentData: { brands: BRANDS, getHighEntropyValues } });

    expect(getHighEntropyValues).toHaveBeenCalledTimes(1);
    expect(device.model).toBeUndefined();
    expect(device.brand).toBe("Google Chrome");
  });

  it("the family of the browser is read from the user agent", () => {
    expect(browserFamily("Mozilla/5.0 Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0")).toBe("Microsoft Edge");
    expect(browserFamily("Mozilla/5.0 Chrome/120.0.0.0 Safari/537.36 OPR/106.0.0.0")).toBe("Opera");
    expect(browserFamily("Mozilla/5.0 Firefox/121.0")).toBe("Firefox");
    expect(browserFamily("Mozilla/5.0 Chrome/120.0.0.0 Safari/537.36")).toBe("Google Chrome");
    expect(browserFamily("Mozilla/5.0 Version/17.0 Safari/605.1.15")).toBe("Safari");
    expect(browserFamily("")).toBeUndefined();
  });

  it("the hint is waited at most 200 ms for", () => {
    expect(HINT_TIMEOUT_MS).toBe(200);
  });
});

describe("the subscription carries the brand and the model", () => {
  let browser: FakeBrowser;
  let restores: Array<() => void>;
  let fetchMock: jest.Mock;

  const PROJECT = "pk_live_test";
  const SUBSCRIBE = "POST /v1/web-push/subscribe";

  const posts = () =>
    fetchMock.mock.calls
      .filter(([url, init]) => `${init?.method ?? "GET"} ${String(url).replace(/^.*?(?=\/v1\/)/, "")}` === SUBSCRIBE)
      .map(([, init]) => JSON.parse(init.body));

  const loadPage = () => new WebPushClient({ projectId: PROJECT });

  /** The hints of the browser of the test; without them the browser has no hints. */
  const withHints = (hints: unknown) => {
    Object.defineProperty(globalThis.navigator, "userAgentData", { value: hints, writable: true, configurable: true });
    return () => {
      delete (globalThis.navigator as unknown as Record<string, unknown>).userAgentData;
    };
  };

  beforeEach(() => {
    browser = installFakeBrowser();
    (globalThis as any).indexedDB = fakeIndexedDB();
    restores = [installStorage("localStorage", fakeStorage()), installStorage("sessionStorage", fakeStorage())];
    fetchMock = fakeFetch({ [SUBSCRIBE]: { status: 200 } });
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  afterEach(() => {
    jest.restoreAllMocks();
    restores.forEach((undo) => undo());
    browser.uninstall();
    delete (globalThis as any).indexedDB;
  });

  it("sends the brand and the model the browser reported", async () => {
    const undo = withHints({ brands: BRANDS, getHighEntropyValues: async () => ({ brands: BRANDS, model: "Pixel 8" }) });
    try {
      await loadPage().subscribe();
    } finally {
      undo();
    }

    expect(posts()).toHaveLength(1);
    expect(posts()[0].device_brand).toBe("Google Chrome");
    expect(posts()[0].device_model).toBe("Pixel 8");
  });

  it("a browser with no hints sends neither field and the subscription goes on", async () => {
    await loadPage().subscribe();

    expect(posts()).toHaveLength(1);
    expect(posts()[0].device_brand).toBeUndefined();
    expect(posts()[0].device_model).toBeUndefined();
  });
});

// feature: devices.brand-model
