/**
 * @jest-environment jsdom
 */
// feature: inbox.api
//
// The stored inbox of a person does not outlive them across a page load (INB-19.4): `unsubscribe`, `identify` of another user and `forgetDevice` of a
// new page erase the cache and the queued actions, whether or not that page ever touched `push.inbox`. Reading `push.inbox` before anyone is
// identified erases nothing.
import { WebPushClient } from "../src/index";
import { attachInbox } from "../src/inbox";
import { seed, stored } from "../test-support/storedInbox";
import { FakeInboxApi } from "../../sdk-core/__tests__/helpers/inboxApi";
import { FakeServer } from "../../sdk-core/__tests__/helpers/fakes";
import { FakeBrowser, installFakeBrowser } from "../test-support/fakeBrowser";
import { fakeIndexedDB } from "../test-support/fakeIndexedDB";
import { FakeStorage, fakeStorage, installStorage } from "../test-support/fakeStorage";

const PROJECT = "pk_live_test";
const FEED = "all";
const CALLS = ["refresh", "loadMore", "summary", "counts", "markSeen", "markRead", "markUnread", "archive", "unarchive", "remove", "click", "markAllSeen", "markAllRead", "archiveRead", "archiveAll", "removeAll", "getConfig", "hint"] as const;

let browser: FakeBrowser;
let local: FakeStorage;
let restore: Array<() => void>;
let server: FakeServer;
let api: FakeInboxApi;
let logs: string[];
let worker: EventTarget;
const created: WebPushClient[] = [];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(cond: () => boolean, ms = 3000): Promise<void> {
  const end = Date.now() + ms;
  while (!cond() && Date.now() < end) await sleep(5);
  if (!cond()) throw new Error("condition not reached");
}
async function failure(call: Promise<unknown>): Promise<any> {
  try {
    await call;
  } catch (error) {
    return error;
  }
  throw new Error("the call did not reject");
}
const inboxCalls = () => server.calls.filter((c) => c.path.startsWith("/v1/inbox"));

beforeEach(() => {
  if (typeof (globalThis as any).structuredClone !== "function") (globalThis as any).structuredClone = (value: unknown) => JSON.parse(JSON.stringify(value));
  browser = installFakeBrowser({ subscribed: true });
  worker = new EventTarget();
  const sw = (global.navigator as any).serviceWorker;
  sw.addEventListener = worker.addEventListener.bind(worker);
  sw.removeEventListener = worker.removeEventListener.bind(worker);
  (globalThis as any).indexedDB = fakeIndexedDB();
  local = fakeStorage();
  restore = [installStorage("localStorage", local), installStorage("sessionStorage", fakeStorage())];
  logs = [];
  for (const level of ["log", "warn", "error", "debug", "info"] as const) jest.spyOn(console, level).mockImplementation((...args: unknown[]) => void logs.push(args.map(String).join(" ")));
  jest.spyOn(Math, "random").mockReturnValue(0);
  server = new FakeServer();
  api = new FakeInboxApi(5);
  api.valid = new Set(["tok-1"]);
  server.handler = (call) => {
    if (call.path === "/v1/web-push/vapid-key") return { status: 200, body: { vapid_public_key: "BNabc123" } };
    if (call.path.startsWith("/v1/web-push/")) return { status: 200, body: {} };
    return api.handler(call);
  };
  global.fetch = (async (url: string, init?: any) => {
    const res = await server.fetch("https://api.test" + String(url).replace(/^.*?(?=\/v1\/)/, ""), init);
    return { ...res, ok: res.status >= 200 && res.status < 300, json: async () => JSON.parse((await res.text()) || "{}") };
  }) as unknown as typeof fetch;
});

afterEach(async () => {
  // A client left alive would send what it still has queued to the API of the next case.
  server.handler = () => ({ status: 200, body: {} });
  for (const client of created.splice(0)) await client.unsubscribe().catch(() => undefined);
  restore.forEach((undo) => undo());
  browser.uninstall();
  delete (globalThis as any).indexedDB;
  jest.restoreAllMocks();
});

function makeClient(provider?: (id: string) => Promise<string>): WebPushClient {
  const client = new WebPushClient({ projectId: PROJECT, inApp: { autoStart: false }, ...(provider ? { identityTokenProvider: provider } : {}) });
  created.push(client);
  return client;
}
async function signedIn(user = "user-a", provider: ((id: string) => Promise<string>) | null = async () => "tok-1", token?: string): Promise<WebPushClient> {
  const client = makeClient(provider || undefined);
  await client.subscribe();
  await client.identify(user, token ? { identityToken: token } : {});
  return client;
}


const dump = () => [...local.data.keys()].filter((k) => k.startsWith("espresso:inbox:"));
const ofA = () => dump().filter((k) => k.includes(":user-a:"));
async function firstPageAsA() {
  const client = await signedIn("user-a");
  await client.inbox.refresh();
  await until(() => ofA().length > 0);
  // an action taken offline stays queued
  server.handler = (call) => { if (call.path.startsWith("/v1/web-push/")) return { status: 200, body: {} }; throw new TypeError("Failed to fetch"); };
  void client.inbox.markRead("m1").catch(() => undefined);
  await until(() => ofA().some((k) => k.endsWith(":queue") && (local.getItem(k) || "").includes("m1")), 10000);
  expect(local.getItem(ofA().find((k) => k.endsWith(":queue"))!)).toContain("m1");
  server.handler = (call) => { if (call.path === "/v1/web-push/vapid-key") return { status: 200, body: { vapid_public_key: "BNabc123" } }; if (call.path.startsWith("/v1/web-push/")) return { status: 200, body: {} }; return api.handler(call); };
}

// Each case starts a first run and waits for what it stores; a loaded machine needs more than the default.
jest.setTimeout(30_000);

describe("push.inbox after a page load", () => {
  it("control: unsubscribe() in the same page erases A", async () => {
    const client = await signedIn("user-a");
    await client.inbox.refresh();
    await until(() => ofA().length > 0);
    await client.unsubscribe();
    await sleep(60);
    expect(ofA()).toEqual([]);
  });
  it.each([
    ["unsubscribe()", async (c: WebPushClient) => { await c.unsubscribe(); }],
    ["subscribe() then unsubscribe()", async (c: WebPushClient) => { await c.subscribe(); await c.unsubscribe(); }],
    ["unsubscribe() after the inbox was touched", async (c: WebPushClient) => { await c.inbox.hint("manual"); await c.subscribe(); await c.unsubscribe(); }],
    ["identify(B), inbox used", async (c: WebPushClient) => { await c.subscribe(); await c.identify("user-b"); await c.inbox.refresh(); }],
    ["inbox used by B after identify(B), no subscription call first", async (c: WebPushClient) => { await c.identify("user-b"); await c.inbox.refresh(); }],
    ["forgetDevice()", async (c: WebPushClient) => { await c.forgetDevice(); }],
  ])("after a reload, %s leaves nothing of A", async (_name, act) => {
    await firstPageAsA();
    const next = makeClient(async () => "tok-1");
    await act(next);
    await until(() => ofA().length === 0);
    expect(ofA()).toEqual([]);
  });

  it("push.inbox read before anyone is identified keeps the copy and the queued action, and the same person finds them", async () => {
    await firstPageAsA();
    const next = makeClient(async () => "tok-1");
    expect((await failure(next.inbox.refresh())).code).toBe("inbox_not_identified");
    await sleep(100);
    expect(ofA().length).toBe(2);
    await next.identify("user-a");
    await sleep(100);
    expect(ofA().some((k) => k.endsWith(":cache"))).toBe(true);
  });

  it("a forgetDevice() the API refused keeps the copy, so the call can be repeated", async () => {
    await firstPageAsA();
    server.handler = (call) => (call.path === "/v1/web-push/device" ? { status: 500, body: {} } : { status: 200, body: {} });
    const next = makeClient(async () => "tok-1");
    await failure(next.forgetDevice());
    await sleep(100);
    expect(ofA().length).toBe(2);
  });

  it("forgetDevice() in a browser with no subscription still erases the copy", async () => {
    await firstPageAsA();
    browser.uninstall();
    browser = installFakeBrowser({ subscribed: false });
    const next = makeClient(async () => "tok-1");
    expect((await failure(next.forgetDevice())).code).toBe("no_subscription");
    await until(() => ofA().length === 0);
    expect(ofA()).toEqual([]);
  });
});

describe("whose stored copy a call that changes the user leaves", () => {
  it("an identify that failed leaves the copy of the user asked for and of the user the page is left with, nobody else's", async () => {
    class Page {
      projectId = PROJECT;
      identifiedExternalId: string | undefined = "user-a";
      async identify(_id: string): Promise<void> {
        throw new Error("refused");
      }
      async forgetDevice(): Promise<void> {}
      async unsubscribe(): Promise<void> {}
    }
    attachInbox(Page as any, { apiUrl: "https://api.test", version: "0" });
    seed(local, ["user-a", "user-b", "user-c"]);
    await failure(new Page().identify("user-b"));
    expect(stored(local)).toEqual(["user-a", "user-b"]);
  });
});
