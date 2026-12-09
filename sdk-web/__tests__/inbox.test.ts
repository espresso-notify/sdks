/**
 * @jest-environment jsdom
 */
// feature: inbox.api
//
// `push.inbox` on the web client (INB-20.1 to INB-20.7). The tests read what the client sends to a fake API (the stateful fake of the six inbox routes
// that the core tests use) and what it keeps in the page; they never read the code that builds either.
import { WebPushClient } from "../src/index";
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
async function signedIn(user = "user-a", provider: ((id: string) => Promise<string>) | null = async () => "tok-1", token?: string): Promise<WebPushClient> {
  const client = makeClient(provider || undefined);
  await client.subscribe();
  await client.identify(user, token ? { identityToken: token } : {});
  return client;
}

describe("a person who is not identified (INB-20.3)", () => {
  it("rejects every method with inbox_not_identified and sends nothing to the inbox routes", async () => {
    const client = makeClient(async () => "tok-1");
    await client.subscribe();
    for (const name of CALLS) {
      const args = name === "counts" ? [[]] : name === "removeAll" ? [{ confirm: true }] : name === "hint" ? ["manual"] : name.startsWith("mark") || name === "archive" || name === "unarchive" || name === "remove" || name === "click" ? ["m1"] : [];
      if (name === "hint") {
        await expect((client.inbox as any)[name](...args)).resolves.toBeUndefined();
        continue;
      }
      const error = await failure((client.inbox as any)[name](...args));
      expect({ name, code: error.code, status: error.status }).toEqual({ name, code: "inbox_not_identified", status: 0 });
    }
    expect(inboxCalls()).toEqual([]);
  });

  it("rejects the same way when the user is identified but the page has no provider and passed no token", async () => {
    const client = await signedIn("user-a", null);
    const error = await failure(client.inbox.refresh());
    expect(error.code).toBe("inbox_not_identified");
    expect(inboxCalls()).toEqual([]);
  });

  it("works without a provider when identify carried the token", async () => {
    const client = await signedIn("user-a", null, "tok-1");
    await client.inbox.refresh();
    expect(client.inbox.getSnapshot().feeds[FEED].items.length).toBe(5);
    expect(inboxCalls().every((c) => c.headers["X-Identity-Token"] === "tok-1")).toBe(true);
  });

  it("never calls a listener that unsubscribed before the core loaded", async () => {
    const client = makeClient();
    const listener = jest.fn();
    client.inbox.subscribe(listener)();
    await sleep(60);
    expect(listener).not.toHaveBeenCalled();
  });

  it("has an empty snapshot before the core loads and subscribe works from the start", () => {
    const client = makeClient();
    const first = client.inbox.getSnapshot();
    expect(first).toEqual({ feeds: {}, unseen: 0, unread: 0, badge: 0, capped: false, counts: {}, status: "idle", error: null });
    expect(client.inbox.getSnapshot()).toBe(first);
    const off = client.inbox.subscribe(() => undefined);
    expect(typeof off).toBe("function");
    off();
  });
});

describe("the list, the badge and the renewal", () => {
  it("lists, marks read and lowers the badge, and the token comes from the provider once", async () => {
    const provider = jest.fn(async () => "tok-1");
    const client = await signedIn("user-a", provider);
    await client.inbox.refresh();
    const snap = client.inbox.getSnapshot();
    expect(snap.feeds[FEED].items.map((m) => m.id)).toEqual(["m1", "m2", "m3", "m4", "m5"]);
    expect(snap.unread).toBe(5);
    await client.inbox.markRead("m1");
    expect(client.inbox.getSnapshot().unread).toBe(4);
    expect(provider).toHaveBeenCalledTimes(1);
  });

  it("renews an expired token once, without the app noticing", async () => {
    api.valid = new Set(["tok-2"]);
    let issued = 0;
    const provider = jest.fn(async () => (issued++ === 0 ? "tok-1" : "tok-2"));
    const client = await signedIn("user-a", provider);
    await client.inbox.refresh();
    expect(client.inbox.getSnapshot().feeds[FEED].items.length).toBe(5);
    expect(provider).toHaveBeenCalledTimes(2);
    const calls = inboxCalls().filter((c) => c.path === "/v1/inbox/messages");
    expect(calls.map((c) => c.headers["X-Identity-Token"])).toEqual(["tok-1", "tok-2"]);
  });

  it("notifies the subscribers once the snapshot changes", async () => {
    const client = await signedIn();
    const seen: number[] = [];
    client.inbox.subscribe(() => seen.push(client.inbox.getSnapshot().unread));
    await client.inbox.refresh();
    await until(() => seen.includes(5));
    expect(seen[seen.length - 1]).toBe(5);
  });
});

describe("a change of user clears the inbox (INB-20.4)", () => {
  it("identify with another externalId drops the list, the cache and the memory of the first person", async () => {
    const client = await signedIn("user-a");
    await client.inbox.refresh();
    await until(() => [...local.data.keys()].some((k) => k.startsWith("espresso:inbox:v1:") && k.endsWith(":cache")));
    const keyOfA = [...local.data.keys()].find((k) => k.startsWith("espresso:inbox:v1:") && k.endsWith(":cache"))!;
    expect(keyOfA).toContain("user-a");
    await client.identify("user-b");
    expect(client.inbox.getSnapshot().feeds[FEED].items).toEqual([]);
    expect(client.inbox.getSnapshot().unread).toBe(0);
    await until(() => !local.data.has(keyOfA));
    expect([...local.data.keys()].some((k) => k.includes("user-a") && k.startsWith("espresso:inbox:v1:"))).toBe(false);
  });

  it("forgetDevice (the logout of the web client) clears the inbox and later calls reject without a request", async () => {
    const client = await signedIn("user-a");
    await client.inbox.refresh();
    await client.forgetDevice();
    expect(client.inbox.getSnapshot().feeds).toEqual({});
    const before = inboxCalls().length;
    const error = await failure(client.inbox.refresh());
    expect(error.code).toBe("inbox_not_identified");
    expect(inboxCalls().length).toBe(before);
  });
});

describe("every change of the user clears the inbox (INB-20.4)", () => {
  it("unsubscribe (a logout on a shared browser) drops the list, the unread count and the cache, and later calls reject without a request", async () => {
    const client = await signedIn("user-a");
    await client.inbox.refresh();
    expect(client.inbox.getSnapshot().unread).toBe(5);
    await client.unsubscribe();
    expect(client.inbox.getSnapshot().feeds).toEqual({});
    expect(client.inbox.getSnapshot().unread).toBe(0);
    await until(() => ![...local.data.keys()].some((k) => k.includes("user-a") && k.startsWith("espresso:inbox:v1:")));
    const before = inboxCalls().length;
    const error = await failure(client.inbox.refresh());
    expect(error.code).toBe("inbox_not_identified");
    expect(inboxCalls().length).toBe(before);
  });

  it("unsubscribe clears the inbox even when the browser has no subscription left", async () => {
    const client = await signedIn("user-a");
    await client.inbox.refresh();
    (client as any).subscription = null;
    await client.unsubscribe();
    expect(client.inbox.getSnapshot().unread).toBe(0);
    expect(client.inbox.getSnapshot().feeds).toEqual({});
  });

  it("forgetDevice drops the unread count too", async () => {
    const client = await signedIn("user-a");
    await client.inbox.refresh();
    await client.forgetDevice();
    expect(client.inbox.getSnapshot().unread).toBe(0);
    expect(client.inbox.getSnapshot().feeds).toEqual({});
  });
});

describe("the 403 answers (INB-20.5)", () => {
  it("inbox_disabled rejects with the code and is asked once", async () => {
    api.disabled = "inbox_disabled";
    const client = await signedIn();
    const error = await failure(client.inbox.refresh());
    expect(error.code).toBe("inbox_disabled");
    expect(error.status).toBe(403);
    expect(inboxCalls().filter((c) => c.path === "/v1/inbox/messages")).toHaveLength(1);
  });

  it("origin_not_allowed keeps the code and tells the integrator to add the origin to the project", async () => {
    api.disabled = "origin_not_allowed";
    const client = await signedIn();
    const error = await failure(client.inbox.refresh());
    expect(error.code).toBe("origin_not_allowed");
    expect(error.message).toMatch(/add the origin of this page to the allowed web origins of the project/);
    expect(inboxCalls().filter((c) => c.path === "/v1/inbox/messages")).toHaveLength(1);
  });
});

describe("the hints (INB-20.2)", () => {
  it("a push that reaches the page refreshes the inbox", async () => {
    const client = await signedIn();
    await client.inbox.refresh();
    await until(() => inboxCalls().some((c) => c.path === "/v1/inbox/summary"));
    const before = inboxCalls().length;
    api.rows.push({ ...api.rows[0], id: "m9", title: "Fresh" });
    worker.dispatchEvent(Object.assign(new Event("message"), { data: { type: "espresso:push", data: {} } }));
    await until(() => inboxCalls().length > before);
    await until(() => client.inbox.getSnapshot().feeds[FEED].items.some((m) => m.id === "m9"));
  });

  it("a message of the worker that is not a push does nothing", async () => {
    const client = await signedIn();
    await client.inbox.refresh();
    const before = inboxCalls().length;
    worker.dispatchEvent(Object.assign(new Event("message"), { data: { type: "other" } }));
    await sleep(40);
    expect(inboxCalls().length).toBe(before);
  });

  it("the page becoming visible again refreshes it, and a hidden page asks for nothing", async () => {
    const client = await signedIn();
    await client.inbox.refresh();
    const state = (value: string) => Object.defineProperty(document, "visibilityState", { value, configurable: true });
    state("hidden");
    document.dispatchEvent(new Event("visibilitychange"));
    await client.inbox.hint("manual");
    const before = inboxCalls().length;
    api.rows.push({ ...api.rows[0], id: "m8" });
    await client.inbox.hint("push_received");
    expect(inboxCalls().length).toBe(before);
    state("visible");
    document.dispatchEvent(new Event("visibilitychange"));
    await until(() => client.inbox.getSnapshot().feeds[FEED].items.some((m) => m.id === "m8"));
    delete (document as any).visibilityState;
  });
});

describe("what never leaves the page (INB-20.6, INB-20.7)", () => {
  it("keeps the token in memory only and logs neither a token, a title nor a body", async () => {
    const client = await signedIn("user-a", async () => "tok-1");
    await client.inbox.refresh();
    await client.inbox.markRead("m1");
    await sleep(30);
    const stored = [...local.data.values()].join("\n") + local.written.join("\n") + JSON.stringify([...(globalThis as any).indexedDB.data.values()]);
    expect(stored).not.toContain("tok-1");
    for (const needle of ["tok-1", "Title 1", "Body 1"]) expect(logs.join("\n")).not.toContain(needle);
    expect([...local.data.keys()].filter((k) => k.includes("tok-1"))).toEqual([]);
  });

  it("sends the project key and the SDK version, and the token only in the identity header", async () => {
    const client = await signedIn();
    await client.inbox.refresh();
    const call = inboxCalls()[0];
    expect(call.headers.Authorization).toBe(`Bearer ${PROJECT}`);
    expect(call.headers["X-Espresso-SDK"]).toMatch(/^web\//);
    expect(call.url).not.toContain("tok-1");
  });
});
