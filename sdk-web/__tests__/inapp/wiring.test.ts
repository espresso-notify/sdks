/**
 * @jest-environment jsdom
 */
// feature: inapp.triggers
// feature: inapp.actions
//
// The wiring of the page (IAM-18.4, IAM-18.6, IAM-16.3): the address of a single-page app, the push the worker hands over, the permission button and the
// attribute the message sets. The tests run the real engine, host and wiring against a fake API and read what the page shows and what the app was asked.
import { createDeviceCredential } from "../../src/inapp/device";
import { createWebInApp } from "../../src/inapp";
import { attachWebWiring } from "../../src/inapp/wiring";
import { sha256Hex } from "../../src/core/sha256";
import { fakeIndexedDB } from "../../test-support/fakeIndexedDB";
import { fakeStorage } from "../../test-support/fakeStorage";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(cond: () => boolean, ms = 3000): Promise<void> {
  const end = Date.now() + ms;
  while (!cond() && Date.now() < end) await sleep(5);
  if (!cond()) throw new Error("condition not reached");
}
const shown = () => document.querySelector("[data-espresso-inapp]");
const frameText = () => (document.querySelector("[data-espresso-inapp] iframe") as HTMLIFrameElement | null)?.srcdoc ?? "";

function reply(status: number, body: unknown, headers: Record<string, string> = {}) {
  const text = typeof body === "string" ? body : JSON.stringify(body ?? {});
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => text,
    arrayBuffer: async () => new Uint8Array(Array.from(text).map((c) => c.charCodeAt(0))).buffer,
    headers: { get: (name: string) => headers[name] ?? (name.toLowerCase() === "content-type" ? "application/json" : null) },
  };
}

interface Campaign {
  id: string;
  triggers: unknown[];
  blocks?: unknown[];
}

const OK = { id: "b-ok", type: "button", label: "Got it", action: { type: "dismiss" } };

function build(campaigns: Campaign[]) {
  const texts: Record<string, string> = {};
  const items = campaigns.map((c, i) => {
    const doc = { schema: 1, format: "modal", dismiss: { mode: "dismissible", backdrop: true }, blocks: c.blocks ?? [{ id: "t", type: "title", text: "Hello " + c.id }, OK], data: {} };
    const text = JSON.stringify(doc);
    const hash = sha256Hex(text);
    texts[`https://cdn.example.test/${hash}.json`] = text;
    return { id: c.id, version: i + 1, content_hash: hash, content_url: `https://cdn.example.test/${hash}.json`, asset_urls: [], assets: {}, kit: {}, triggers: c.triggers, targeting: {}, controls: { frequency: { mode: "every_trigger" } }, priority: "normal", variant: "", control: false, state: null, conversion: null };
  });
  return { items, texts };
}

let restore: Array<() => void> = [];
const bundleCalls: string[] = [];

function setup(campaigns: Campaign[], opts: { permission?: () => "default" | "granted" | "denied"; requestPermission?: jest.Mock; setAttribute?: jest.Mock; start?: boolean } = {}) {
  const { items, texts } = build(campaigns);
  global.fetch = jest.fn(async (url: string) => {
    if (texts[url]) return reply(200, texts[url]);
    if (String(url).includes("/v1/in-app/bundle")) {
      bundleCalls.push(String(url));
      return reply(200, { version: "v1", server_time: new Date().toISOString(), settings: { paused: false, min_interval_seconds: 0, daily_cap: null }, campaigns: items, grants: [] }, { ETag: 'W/"b"' });
    }
    return reply(404, { code: "not_found" });
  }) as unknown as typeof fetch;
  const requestPermission = opts.requestPermission || jest.fn(async () => "granted");
  const setAttribute = opts.setAttribute || jest.fn(async () => undefined);
  const controller = createWebInApp({
    projectKey: "pk_live_test",
    apiUrl: "https://api.example.test",
    headers: () => ({ Authorization: "Bearer pk_live_test" }),
    credential: createDeviceCredential({ projectKey: "pk_live_test", storage: fakeStorage() }),
    tokenSource: { get: async () => null },
    externalId: () => undefined,
    permission: opts.permission || (() => "default"),
    requestPermission,
    setAttribute,
    win: window,
    local: fakeStorage(),
  });
  return { controller, requestPermission, setAttribute };
}

beforeEach(() => {
  if (typeof (globalThis as any).structuredClone !== "function") (globalThis as any).structuredClone = (value: unknown) => JSON.parse(JSON.stringify(value));
  (globalThis as any).indexedDB = fakeIndexedDB();
  document.body.innerHTML = "";
  window.history.replaceState({}, "", "/");
  bundleCalls.length = 0;
  restore = [];
});

afterEach(() => {
  restore.forEach((undo) => undo());
  delete (globalThis as any).indexedDB;
  jest.restoreAllMocks();
});

const productRule = { type: "url_rule", include: [{ part: "path", op: "pattern", value: "/products/:id" }], exclude: [{ part: "path", op: "equals", value: "/products/99" }] };

describe("single-page navigation re-evaluates the url_rule triggers (IAM-18.6)", () => {
  it.each([
    ["pushState", () => window.history.pushState({}, "", "/products/7")],
    ["replaceState", () => window.history.replaceState({}, "", "/products/7")],
  ])("%s to a page the rule includes shows the message, and a page it excludes shows nothing", async (_name, go) => {
    const { controller } = setup([{ id: "c1", triggers: [productRule] }]);
    await controller.start();
    await until(() => bundleCalls.length === 1);
    expect(shown()).toBeNull();
    go();
    await until(() => shown() !== null);
    controller.dismissCurrent();
    await until(() => shown() === null);
    window.history.pushState({}, "", "/products/99");
    await sleep(60);
    expect(shown()).toBeNull();
    controller.control.destroy();
  });

  it("popstate (the back button) shows the message when the page it returns to is included", async () => {
    window.history.replaceState({}, "", "/cart");
    const { controller } = setup([{ id: "c1", triggers: [productRule] }]);
    await controller.start();
    await until(() => bundleCalls.length === 1);
    window.history.pushState({}, "", "/products/3");
    await until(() => shown() !== null);
    controller.dismissCurrent();
    await until(() => shown() === null);
    window.history.pushState({}, "", "/cart");
    await sleep(30);
    expect(shown()).toBeNull();
    // The browser moves back to the product page: it changes the address and fires popstate.
    window.history.back();
    await until(() => shown() !== null);
    controller.control.destroy();
  });

  it("the page the visitor opens on is evaluated when the messages start", async () => {
    window.history.replaceState({}, "", "/products/5");
    const { controller } = setup([{ id: "c1", triggers: [productRule] }]);
    await controller.start();
    await until(() => shown() !== null);
    controller.control.destroy();
  });

  it("reports an address once, calls the original history method and gives its result back, and restores the method on clear()", async () => {
    const urls: string[] = [];
    const original = window.history.pushState;
    const detach = attachWebWiring({ win: window, control: { urlChanged: (u) => urls.push(u), pushReceived: jest.fn(), pushOpened: jest.fn() } });
    window.history.pushState({}, "", "/a");
    window.history.replaceState({}, "", "/a");
    window.history.replaceState({}, "", "/b");
    expect(urls.map((u) => new URL(u).pathname)).toEqual(["/a", "/b"]);
    detach();
    expect(window.history.pushState).toBe(original);
    window.history.pushState({}, "", "/c");
    expect(urls).toHaveLength(2);
  });
});

describe("push open and push received (IAM-18.4)", () => {
  function post(data: unknown): void {
    const target = (window.navigator as any).serviceWorker;
    target.dispatch({ data });
  }
  let listener: ((e: { data: unknown }) => void) | null = null;
  beforeEach(() => {
    listener = null;
    Object.defineProperty(window.navigator, "serviceWorker", {
      configurable: true,
      value: {
        addEventListener: (_: string, fn: (e: { data: unknown }) => void) => (listener = fn),
        removeEventListener: () => (listener = null),
        dispatch: (e: { data: unknown }) => listener && listener(e),
      },
    });
    restore.push(() => Reflect.deleteProperty(window.navigator, "serviceWorker"));
  });

  it("push_open fires with the category: a trigger for another category does not fire", async () => {
    const { controller } = setup([
      { id: "promo", triggers: [{ type: "push_open", category: "promo" }] },
      { id: "news", triggers: [{ type: "push_open", category: "news" }], blocks: [{ id: "t", type: "title", text: "News" }, OK] },
    ]);
    await controller.start();
    await until(() => bundleCalls.length === 1);
    post({ type: "espresso:open", category: "promo" });
    await until(() => shown() !== null);
    expect(frameText()).toContain("Hello promo");
    expect(frameText()).not.toContain("News");
    controller.control.destroy();
  });

  it("a push received while the page is open refreshes the set, but never more than once a minute", async () => {
    const { controller } = setup([{ id: "c1", triggers: [{ type: "custom_event", name: "never" }] }]);
    await controller.start();
    await until(() => bundleCalls.length === 1);
    post({ type: "espresso:push", data: { title: "x" } });
    post({ type: "espresso:push", data: { title: "y" } });
    await sleep(60);
    expect(bundleCalls).toHaveLength(1);
    await controller.refresh();
    expect(bundleCalls).toHaveLength(2);
    controller.control.destroy();
  });

  it("ignores a message that is not one of the worker's, and stops listening on clear()", async () => {
    const control = { urlChanged: jest.fn(), pushReceived: jest.fn(), pushOpened: jest.fn() };
    const detach = attachWebWiring({ win: window, control });
    post("espresso:open");
    post({ type: "other" });
    post(null);
    expect(control.pushOpened).not.toHaveBeenCalled();
    post({ type: "espresso:open", category: 42 });
    expect(control.pushOpened).toHaveBeenCalledWith(undefined);
    detach();
    post({ type: "espresso:open", category: "x" });
    expect(control.pushOpened).toHaveBeenCalledTimes(1);
  });
});

describe("the permission button (IAM-16.3)", () => {
  const permissionDoc: Campaign = {
    id: "ask",
    triggers: [{ type: "session_start" }],
    blocks: [
      { id: "t", type: "title", text: "Stay in touch" },
      { id: "b-allow", type: "button", label: "Allow notifications", action: { type: "request_push_permission" } },
      { id: "b-more", type: "button", label: "Read more", action: { type: "open_url", url: "https://example.com/more" } },
      OK,
    ],
  };

  it.each(["granted", "denied"] as const)("the permission is %s: the button is not drawn", async (state) => {
    const { controller } = setup([permissionDoc], { permission: () => state });
    await controller.start();
    await until(() => shown() !== null);
    expect(frameText()).toContain("Read more");
    expect(frameText()).not.toContain("Allow notifications");
    controller.control.destroy();
  });

  it("the permission is default: the button is drawn and the request is made from its click, once", async () => {
    const { controller, requestPermission } = setup([permissionDoc], { permission: () => "default" });
    await controller.start();
    await until(() => shown() !== null);
    expect(frameText()).toContain("Allow notifications");
    expect(requestPermission).not.toHaveBeenCalled();
    controller.control.sink.runButton("b-allow");
    await until(() => requestPermission.mock.calls.length === 1);
    controller.control.destroy();
  });
});

describe("set_attribute (IAM-16)", () => {
  it("stores the attribute through the metadata call of the client, with the key and value of the document", async () => {
    const { controller, setAttribute } = setup([
      { id: "plan", triggers: [{ type: "session_start" }], blocks: [{ id: "t", type: "title", text: "Plan" }, { id: "b-pro", type: "button", label: "Pro", action: { type: "set_attribute", key: "plan", value: "pro" } }] },
    ]);
    await controller.start();
    await until(() => shown() !== null);
    controller.control.sink.runButton("b-pro");
    await until(() => setAttribute.mock.calls.length === 1);
    expect(setAttribute).toHaveBeenCalledWith("plan", "pro");
    controller.control.destroy();
  });
});
