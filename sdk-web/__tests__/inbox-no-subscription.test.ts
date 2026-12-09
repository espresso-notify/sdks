/**
 * @jest-environment jsdom
 */
// feature: inbox.api
//
// `push.inbox` for a visitor who never accepted push (INB-20.8, decision D2 of 2026-11-25): `identify` keeps the user and the token in the page when the
// browser has no subscription, nothing goes to the device routes, and the subscription that comes later carries the user to the server once.
import { WebPushClient } from "../src/index";
import { FakeInboxApi } from "../../sdk-core/__tests__/helpers/inboxApi";
import { FakeServer } from "../../sdk-core/__tests__/helpers/fakes";
import { FakeBrowser, installFakeBrowser } from "../test-support/fakeBrowser";
import { fakeIndexedDB } from "../test-support/fakeIndexedDB";
import { FakeStorage, fakeStorage, installStorage } from "../test-support/fakeStorage";

const PROJECT = "pk_live_test";
const FEED = "all";

let browser: FakeBrowser;
let local: FakeStorage;
let restore: Array<() => void>;
let server: FakeServer;
let api: FakeInboxApi;
let logs: string[];
const created: WebPushClient[] = [];

async function failure(call: Promise<unknown>): Promise<any> {
  try {
    await call;
  } catch (error) {
    return error;
  }
  throw new Error("the call did not reject");
}
const inboxCalls = () => server.calls.filter((c) => c.path.startsWith("/v1/inbox"));
const deviceCalls = () => server.calls.filter((c) => c.path.startsWith("/v1/web-push/") && c.path !== "/v1/web-push/vapid-key");
const identifyPosts = () => deviceCalls().filter((c) => c.method === "POST" && c.body && c.body.external_id !== undefined);

beforeEach(() => {
  if (typeof (globalThis as any).structuredClone !== "function") (globalThis as any).structuredClone = (value: unknown) => JSON.parse(JSON.stringify(value));
  browser = installFakeBrowser({ subscribed: false });
  const worker = new EventTarget();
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

afterEach(() => {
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

describe("identify without a push subscription (INB-20.8)", () => {
  it("serves the visitor: lists, marks read and deletes with the token of identify, and calls no device route", async () => {
    const client = makeClient();
    await client.identify("user-a", { identityToken: "tok-1" });
    await client.inbox.refresh();
    expect(client.inbox.getSnapshot().feeds[FEED].items.map((m) => m.id)).toEqual(["m1", "m2", "m3", "m4", "m5"]);
    await client.inbox.markRead("m1");
    expect(client.inbox.getSnapshot().unread).toBe(4);
    await client.inbox.remove("m2");
    expect(client.inbox.getSnapshot().feeds[FEED].items.map((m) => m.id)).toEqual(["m1", "m3", "m4", "m5"]);
    expect(inboxCalls().length).toBeGreaterThan(0);
    expect(inboxCalls().every((c) => c.headers["X-Identity-Token"] === "tok-1")).toBe(true);
    expect(deviceCalls()).toEqual([]);
    expect(browser.registration.pushManager.subscribe).not.toHaveBeenCalled();
  });

  it("serves the visitor with the provider of the client when identify carried no token", async () => {
    const provider = jest.fn(async () => "tok-1");
    const client = makeClient(provider);
    await client.identify("user-a");
    await client.inbox.refresh();
    expect(client.inbox.getSnapshot().feeds[FEED].items.length).toBe(5);
    expect(provider).toHaveBeenCalledTimes(1);
    expect(deviceCalls()).toEqual([]);
  });

  it("still rejects with inbox_not_identified and no request when there is no provider and no token", async () => {
    const client = makeClient();
    await client.identify("user-a");
    const error = await failure(client.inbox.refresh());
    expect({ code: error.code, status: error.status }).toEqual({ code: "inbox_not_identified", status: 0 });
    expect(inboxCalls()).toEqual([]);
    expect(deviceCalls()).toEqual([]);
  });

  it("a visitor who was never identified is rejected the same way", async () => {
    const client = makeClient(async () => "tok-1");
    const error = await failure(client.inbox.refresh());
    expect(error.code).toBe("inbox_not_identified");
    expect(inboxCalls()).toEqual([]);
  });

  it("identify with another externalId drops the list of the first person (INB-20.4)", async () => {
    const client = makeClient(async () => "tok-1");
    await client.identify("user-a");
    await client.inbox.refresh();
    expect(client.inbox.getSnapshot().unread).toBe(5);
    await client.identify("user-b");
    expect(client.inbox.getSnapshot().feeds[FEED].items).toEqual([]);
    expect(client.inbox.getSnapshot().unread).toBe(0);
    expect(deviceCalls()).toEqual([]);
  });

  it("logs neither a token, a title nor a body (INB-20.7)", async () => {
    const client = makeClient();
    await client.identify("user-a", { identityToken: "tok-1" });
    await client.inbox.refresh();
    await client.inbox.markRead("m1");
    for (const needle of ["tok-1", "Title 1", "Body 1"]) expect(logs.join("\n")).not.toContain(needle);
    expect([...local.data.values()].join("\n")).not.toContain("tok-1");
  });
});

describe("the subscription that comes after identify", () => {
  it("sends the held user, name and token to the server once", async () => {
    const client = makeClient();
    await client.identify("user-a", { name: "Ana", identityToken: "tok-1" });
    expect(identifyPosts()).toEqual([]);
    await client.subscribe();
    expect(identifyPosts()).toHaveLength(1);
    expect(identifyPosts()[0].body).toMatchObject({ external_id: "user-a", name: "Ana", identity_token: "tok-1" });
    await client.subscribe();
    expect(identifyPosts()).toHaveLength(1);
    await client.inbox.refresh();
    expect(client.inbox.getSnapshot().feeds[FEED].items.length).toBe(5);
  });

  it("trySubscribe sends it as well, and a refused permission sends nothing", async () => {
    (globalThis as any).Notification = { permission: "denied" };
    const denied = makeClient();
    await denied.identify("user-a", { identityToken: "tok-1" });
    expect(await denied.trySubscribe()).toMatchObject({ ok: false, reason: "permission_denied" });
    expect(deviceCalls()).toEqual([]);
    (globalThis as any).Notification = { permission: "granted" };
    expect(await denied.trySubscribe()).toEqual({ ok: true });
    expect(identifyPosts()).toHaveLength(1);
    expect(identifyPosts()[0].body).toMatchObject({ external_id: "user-a", identity_token: "tok-1" });
  });

  it("a subscribe that works is not turned into a failure when the identify of the held user fails, and the user stays held", async () => {
    const client = makeClient();
    await client.identify("user-a", { identityToken: "tok-1" });
    let refuse = true;
    const inner = server.handler;
    server.handler = (call, index) => (refuse && call.method === "POST" && call.body && call.body.external_id ? { status: 400, body: { error: "bad" } } : inner(call, index));
    await expect(client.subscribe()).resolves.toBe(true);
    refuse = false;
    await client.subscribe();
    expect(identifyPosts().filter((c) => c.body.external_id === "user-a").length).toBeGreaterThanOrEqual(2);
    await client.inbox.refresh();
    expect(client.inbox.getSnapshot().feeds[FEED].items.length).toBe(5);
  });
});

describe("what clears the held user (INB-20.4)", () => {
  it("unsubscribe drops it: the inbox rejects and a later subscription sends no user", async () => {
    const client = makeClient(async () => "tok-1");
    await client.identify("user-a");
    await client.inbox.refresh();
    await client.unsubscribe();
    expect(client.inbox.getSnapshot().feeds).toEqual({});
    expect((await failure(client.inbox.refresh())).code).toBe("inbox_not_identified");
    await client.subscribe();
    expect(identifyPosts()).toEqual([]);
  });

  it("forgetDevice drops it too, rejects no_subscription and calls no device route", async () => {
    const client = makeClient(async () => "tok-1");
    await client.identify("user-a");
    await client.inbox.refresh();
    const error = await failure(client.forgetDevice());
    expect(error.code).toBe("no_subscription");
    expect(client.inbox.getSnapshot().feeds).toEqual({});
    expect((await failure(client.inbox.refresh())).code).toBe("inbox_not_identified");
    expect(deviceCalls()).toEqual([]);
    await client.subscribe();
    expect(identifyPosts()).toEqual([]);
  });
});
