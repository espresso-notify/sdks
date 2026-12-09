/**
 * @jest-environment node
 *
 * feature: metadata.override-locale
 *
 * native-parity-2026-12 T65 (NPA-16, NPA-49, decision Q11): the page never sets the time zone; the Web SDK reads it from the browser and,
 * when the page gets the focus and the browser reports a zone other than the one last sent, posts the subscription again once (debounced 5 s).
 * `setLanguage(null)` returns to the language of the browser.
 */
import { WebPushClient } from "../src/index";
import { FakeBrowser, fakeFetch, installFakeBrowser } from "../test-support/fakeBrowser";
import { fakeIndexedDB } from "../test-support/fakeIndexedDB";
import { fakeStorage, installStorage } from "../test-support/fakeStorage";

const SUBSCRIBE = "POST /v1/web-push/subscribe";
let browser: FakeBrowser;
let restores: Array<() => void>;
let fetchMock: jest.Mock;
let zone = "America/Sao_Paulo";
let focusListeners: Array<() => void> = [];
let formatSpy: jest.SpyInstance;
let languageBefore: PropertyDescriptor | undefined;

beforeEach(() => {
  zone = "America/Sao_Paulo";
  focusListeners = [];
  languageBefore = Object.getOwnPropertyDescriptor(global.navigator, "language");
  Object.defineProperty(global.navigator, "language", { value: "en-US", configurable: true, writable: true });
  formatSpy = jest.spyOn(Intl, "DateTimeFormat").mockImplementation((() => ({ resolvedOptions: () => ({ timeZone: zone }) })) as never);
  (globalThis as any).addEventListener = (type: string, cb: () => void) => { if (type === "focus") focusListeners.push(cb); };
  browser = installFakeBrowser();
  (globalThis as any).indexedDB = fakeIndexedDB();
  restores = [installStorage("localStorage", fakeStorage()), installStorage("sessionStorage", fakeStorage())];
  fetchMock = fakeFetch({ [SUBSCRIBE]: { status: 200 }, "DELETE /v1/web-push/subscribe": { status: 200 } });
  global.fetch = fetchMock as unknown as typeof fetch;
});

afterEach(() => {
  jest.useRealTimers();
  formatSpy.mockRestore();
  delete (globalThis as any).addEventListener;
  restores.forEach((undo) => undo());
  browser.uninstall();
  delete (globalThis as any).indexedDB;
  if (languageBefore) Object.defineProperty(global.navigator, "language", languageBefore);
  else delete (global.navigator as unknown as Record<string, unknown>).language;
});

const posts = () => fetchMock.mock.calls.filter(([url, init]) => `${init?.method ?? "GET"} ${String(url).replace(/^.*?(?=\/v1\/)/, "")}` === SUBSCRIBE).map(([, init]) => JSON.parse(init.body));
const focus = () => focusListeners.forEach((cb) => cb());
const flush = (ms = 5000) => jest.advanceTimersByTimeAsync(ms);

describe("the time zone follows the browser", () => {
  it("a zone change at focus posts the subscription once, with the new zone and the language of the browser", async () => {
    const push = new WebPushClient({ projectId: "pk_live_test" });
    await push.subscribe();
    jest.useFakeTimers(); // after the subscription: its own waits run on real time
    const before = posts().length;
    expect(posts()[0].timezone).toBe("America/Sao_Paulo");

    zone = "Europe/Lisbon";
    focus();
    expect(posts()).toHaveLength(before); // debounced
    await flush();
    const sent = posts().slice(before);
    expect(sent).toHaveLength(1);
    expect(sent[0].timezone).toBe("Europe/Lisbon");
    expect(sent[0].locale).toBe("en-US");
  });

  it("the same zone sends nothing, and focuses inside the delay or after the send make one call", async () => {
    const push = new WebPushClient({ projectId: "pk_live_test" });
    await push.subscribe();
    jest.useFakeTimers(); // after the subscription: its own waits run on real time
    const before = posts().length;
    focus();
    await flush();
    expect(posts()).toHaveLength(before);

    zone = "Asia/Tokyo";
    focus();
    focus();
    await flush(2000);
    focus();
    await flush(5000);
    expect(posts().slice(before)).toHaveLength(1);
    focus();
    await flush();
    expect(posts().slice(before)).toHaveLength(1);
  });

  it("a page with no subscription, or after unsubscribe, sends nothing", async () => {
    const push = new WebPushClient({ projectId: "pk_live_test" });
    jest.useFakeTimers();
    zone = "Asia/Tokyo";
    focus();
    await flush();
    expect(posts()).toHaveLength(0);

    zone = "America/Sao_Paulo";
    jest.useRealTimers();
    await push.subscribe();
    await push.unsubscribe();
    jest.useFakeTimers();
    const mark = posts().length;
    zone = "Asia/Tokyo";
    focus();
    await flush();
    expect(posts()).toHaveLength(mark);
  });

  it("setLanguage sends the tag and null makes later calls carry none", async () => {
    const push = new WebPushClient({ projectId: "pk_live_test" });
    await push.subscribe();
    jest.useFakeTimers(); // after the subscription: its own waits run on real time
    await push.setLanguage("pt-BR");
    expect(posts().at(-1).language).toBe("pt-BR");
    await push.setLanguage(null);
    zone = "Asia/Tokyo";
    focus();
    await flush();
    const last = posts().at(-1);
    expect(last.timezone).toBe("Asia/Tokyo");
    expect(last).not.toHaveProperty("language");
    expect(last.locale).toBe("en-US");
  });
});
