/**
 * @jest-environment node
 *
 * feature: metadata.language
 * feature: metadata.override-locale
 *
 * i18n-11-languages T45 (I18N-48, I18N-50): the Web SDK follows the language contract of the SDKs
 * (`i18n/sdk-locale-contract.json`, read here). `locale` is the language of the browser (`navigator.language`) and goes at the top of
 * every subscription call, where the API keeps it in the metadata of the subscription; `language` is written only by `setLanguage`, the
 * explicit choice of the page (see set-language.test.ts); and the service worker shows no fixed word of its own: a push with no title gets
 * the title the site configured, else the host name. The wire names (the row of this SDK may name its own), the shape of the example and
 * the status of the row are read from the contract, so a change of the contract fails this test until the SDK follows it.
 */
import { readFileSync } from "fs";
import { join } from "path";
import * as fs from "fs";
import * as ts from "typescript";
import { WebPushClient } from "../src/index";
import { FakeBrowser, fakeFetch, installFakeBrowser } from "../test-support/fakeBrowser";
import { fakeIndexedDB } from "../test-support/fakeIndexedDB";
import { fakeStorage, installStorage } from "../test-support/fakeStorage";

type Row = { status: string; source?: string; closedBy?: string; wire?: string };
const contract = JSON.parse(readFileSync(join(__dirname, "..", "..", "i18n", "sdk-locale-contract.json"), "utf8")) as {
  fields: { locale: { wire: string; example: string }; language: { wire: string; example: string }; ownText: { wire: null } };
  sdks: Record<string, { locale: Row; language: Row; ownText: Row }>;
};
const row = contract.sdks["sdk-web"];
const localeWire = row.locale.wire ?? contract.fields.locale.wire;
const languageWire = row.language.wire ?? contract.fields.language.wire;

const SUBSCRIBE = "POST /v1/web-push/subscribe";
let browser: FakeBrowser;
let restores: Array<() => void>;
let fetchMock: jest.Mock;
let idb: ReturnType<typeof fakeIndexedDB>;
let languageBefore: PropertyDescriptor | undefined;

function setBrowserLanguage(tag: string | undefined) {
  Object.defineProperty(global.navigator, "language", { value: tag, configurable: true, writable: true });
}

beforeEach(() => {
  languageBefore = Object.getOwnPropertyDescriptor(global.navigator, "language");
  browser = installFakeBrowser();
  idb = fakeIndexedDB();
  (globalThis as any).indexedDB = idb;
  restores = [installStorage("localStorage", fakeStorage()), installStorage("sessionStorage", fakeStorage())];
  fetchMock = fakeFetch({ [SUBSCRIBE]: { status: 200 } });
  global.fetch = fetchMock as unknown as typeof fetch;
});

afterEach(() => {
  restores.forEach((undo) => undo());
  browser.uninstall();
  delete (globalThis as any).indexedDB;
  if (languageBefore) Object.defineProperty(global.navigator, "language", languageBefore);
  else delete (global.navigator as unknown as Record<string, unknown>).language;
});

const posts = () => fetchMock.mock.calls.filter(([url, init]) => `${init?.method ?? "GET"} ${String(url).replace(/^.*?(?=\/v1\/)/, "")}` === SUBSCRIBE).map(([, init]) => JSON.parse(init.body));
const at = (body: any, wire: string) => wire.split(".").reduce((value, key) => value?.[key], body);

describe("the language contract of the SDKs, Web row", () => {
  it("the contract has the row of this SDK, with the wire names this test reads", () => {
    expect(row).toBeDefined();
    expect(contract.fields.locale.wire).toBe("metadata.locale");
    expect(contract.fields.language.wire).toBe("language");
    expect(contract.fields.ownText.wire).toBeNull();
    expect(localeWire).toBe("locale");
    expect(languageWire).toBe("language");
  });

  it("every row of this SDK is ok: the SDK follows the contract", () => {
    expect({ locale: row.locale.status, language: row.language.status, ownText: row.ownText.status }).toEqual({ locale: "ok", language: "ok", ownText: "ok" });
  });

  it("locale: the language of the browser, with its region, at the top of the subscription and of identify, and no language field", async () => {
    setBrowserLanguage(contract.fields.locale.example);
    const client = new WebPushClient({ projectId: "pk_live_test" });
    await client.subscribe();
    await client.identify("user-1");

    const sent = posts();
    expect(sent).toHaveLength(2);
    for (const body of sent) {
      expect(at(body, localeWire)).toBe(contract.fields.locale.example);
      expect(at(body, languageWire)).toBeUndefined();
      expect(body).not.toHaveProperty("language");
      expect(body).not.toHaveProperty("metadata");
    }
  });

  it("locale is the language of the browser even when its region is another: a pt-BR browser sends pt-BR, never the region alone", async () => {
    setBrowserLanguage("pt-BR");
    await new WebPushClient({ projectId: "pk_live_test" }).subscribe();
    expect(at(posts()[0], localeWire)).toBe("pt-BR");
    expect(JSON.stringify(posts()[0])).not.toMatch(/"(US|BR)"/);
  });

  it("a browser that cannot say its language sends no locale at all", async () => {
    for (const none of [undefined, "", "   "]) {
      fetchMock.mockClear();
      setBrowserLanguage(none);
      await new WebPushClient({ projectId: "pk_live_test" }).subscribe();
      if (posts().length) expect(posts()[0]).not.toHaveProperty("locale");
      browser.current = null;
      restores.forEach((undo) => undo());
      restores = [installStorage("localStorage", fakeStorage()), installStorage("sessionStorage", fakeStorage())];
    }
  });

  it("a change of the browser language is sent at the next page load, even in the same session", async () => {
    setBrowserLanguage("en-US");
    await new WebPushClient({ projectId: "pk_live_test" }).subscribe();
    await new WebPushClient({ projectId: "pk_live_test" }).subscribe();
    expect(posts()).toHaveLength(1);

    setBrowserLanguage("es-MX");
    await new WebPushClient({ projectId: "pk_live_test" }).subscribe();
    expect(posts()).toHaveLength(2);
    expect(at(posts()[1], localeWire)).toBe("es-MX");
  });

  it("ownText: the source of the row says the worker never shows a fixed Notification", () => {
    expect(row.ownText.source).toMatch(/never a fixed/);
  });
});

// The service worker, loaded the way sw.test.ts loads it: its source compiled, run over a fake ServiceWorkerGlobalScope.
const ORIGIN = "https://shop.example";
function loadWorker(extra: Record<string, unknown> = {}, hostname: string | null = "shop.example") {
  const listeners: Record<string, (event: any) => void> = {};
  const raw = fs.readFileSync(join(__dirname, "..", "src", "sw.ts"), "utf8").replace("__ESPRESSO_API_URL__", "https://api.espressonotify.com");
  const code = ts.transpileModule(raw, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2017 } }).outputText;
  const fakeSelf: Record<string, any> = {
    ...extra,
    location: hostname === null ? { origin: ORIGIN } : { origin: ORIGIN, hostname },
    addEventListener: (type: string, listener: (event: any) => void) => {
      listeners[type] = listener;
    },
    registration: { showNotification: jest.fn().mockResolvedValue(undefined), pushManager: { getSubscription: jest.fn() } },
    clients: { matchAll: jest.fn().mockResolvedValue([]), openWindow: jest.fn() },
  };
  new Function("self", code)(fakeSelf);
  return { self: fakeSelf, listeners };
}
function firePush(listeners: Record<string, (event: any) => void>, data: unknown) {
  const event = { data: data === undefined ? null : { json: () => data }, waitUntil: jest.fn() };
  listeners.push(event);
  return event.waitUntil.mock.calls[0][0] as Promise<unknown>;
}
const shownTitle = (self: Record<string, any>) => self.registration.showNotification.mock.calls[0][0];

describe("the service worker shows no fixed word of its own", () => {
  it("a push with no title gets the title the site configured at initialization", async () => {
    const { self, listeners } = loadWorker({ indexedDB: fakeIndexedDB({ "web-push": { projectKey: "pk_live_test", endpoint: "https://push.example/e", fallbackTitle: "Minha Loja" } }) });
    await firePush(listeners, { body: "x" });
    expect(shownTitle(self)).toBe("Minha Loja");
  });

  it("a push with no title and no configured title gets the host name, never the word Notification", async () => {
    const { self, listeners } = loadWorker({ indexedDB: fakeIndexedDB() });
    await firePush(listeners, undefined);
    expect(shownTitle(self)).toBe("shop.example");
    expect(shownTitle(self)).not.toBe("Notification");
  });

  it("the title of the push wins over the configured one", async () => {
    const { self, listeners } = loadWorker({ indexedDB: fakeIndexedDB({ "web-push": { fallbackTitle: "Minha Loja" } }) });
    await firePush(listeners, { title: "Oferta", body: "x" });
    expect(shownTitle(self)).toBe("Oferta");
  });

  it("a blank or non-text configured title is ignored and a worker with no host name shows an empty title, not a fixed word", async () => {
    for (const bad of ["   ", 7, null, {}]) {
      const { self, listeners } = loadWorker({ indexedDB: fakeIndexedDB({ "web-push": { fallbackTitle: bad } }) }, null);
      await firePush(listeners, { body: "x" });
      expect(shownTitle(self)).toBe("");
    }
  });

  it("a worker whose state cannot be opened still shows the host name", async () => {
    const { self, listeners } = loadWorker({ indexedDB: fakeIndexedDB({}, { failOpen: true }) });
    await firePush(listeners, { body: "x" });
    expect(shownTitle(self)).toBe("shop.example");
  });

  it("the source of the worker has no fixed Notification title", () => {
    const source = fs.readFileSync(join(__dirname, "..", "src", "sw.ts"), "utf8");
    expect(source).not.toMatch(/\|\|\s*"Notification"/);
  });
});

describe("the page hands the configured title to the worker", () => {
  it("fallbackTitle is kept in the state record the worker reads, trimmed", async () => {
    await new WebPushClient({ projectId: "pk_live_test", fallbackTitle: "  Minha Loja  " }).subscribe();
    expect((idb.data.get("web-push") as Record<string, unknown>).fallbackTitle).toBe("Minha Loja");
  });

  it("without the option the record carries none", async () => {
    await new WebPushClient({ projectId: "pk_live_test" }).subscribe();
    expect(idb.data.get("web-push") as Record<string, unknown>).not.toHaveProperty("fallbackTitle");
  });
});
