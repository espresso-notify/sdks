/**
 * @jest-environment jsdom
 */
// feature: identity.identify
// feature: identity.logout
//
// A switch of user fails closed on the web (native-parity NPA-59, AD-300): when `identify` of another user fails on a browser whose
// subscription is linked, the page forgets the previous user and the subscription is deleted at the API, while the browser keeps its
// subscription and its permission. A delete the API did not confirm stays as a mark in the state record and is tried again.
import { WebPushClient } from "../src/index";
import { sha256Hex } from "../src/core/sha256";
import { ENDPOINT, FakeBrowser, installFakeBrowser, makeSubscription } from "../test-support/fakeBrowser";
import { FakeIndexedDB, fakeIndexedDB } from "../test-support/fakeIndexedDB";
import { FakeStorage, fakeStorage, installStorage } from "../test-support/fakeStorage";

const PROJECT = "pk_live_test";
const SUBSCRIBE = "/v1/web-push/subscribe";
const EVENT = "/v1/web-push/event";
const SECRET = "issued-secret-0123456789abcdefghijklmnopqrstuvwxyz";
const fingerprint = (id: string) => "s" + sha256Hex(JSON.stringify(["linked-user", PROJECT, id])).slice(0, 32);

interface Call {
  method: string;
  path: string;
  body: any;
}
type Answer = { status?: number; body?: unknown; headers?: Record<string, string> } | "offline";

let browser: FakeBrowser;
let idb: FakeIndexedDB;
let local: FakeStorage;
let restore: Array<() => void>;
let calls: Call[];
let logs: string[];
let requestPermission: jest.Mock;
let onIdentify: (body: any) => Answer | Promise<Answer>;
let onDelete: () => Answer;
let onEvent: () => Answer | Promise<Answer>;

function reply(answer: Answer) {
  if (answer === "offline") throw new TypeError("Failed to fetch");
  const status = answer.status ?? 200;
  const text = JSON.stringify(answer.body ?? {});
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => JSON.parse(text),
    text: async () => text,
    headers: { get: (name: string) => answer.headers?.[name] ?? (name.toLowerCase() === "content-type" ? "application/json" : null) },
  };
}

/** Makes every write of the database fail from now on (a full disk): the reads keep answering. */
function refuseWrites(database: FakeIndexedDB): void {
  const open = database.open;
  database.open = (name: string, version: number) => {
    const request = open(name, version);
    let succeed: () => void = () => undefined;
    Object.defineProperty(request, "onsuccess", {
      set: (handler: () => void) => (succeed = handler),
      get: () => () => {
        const transaction = request.result.transaction;
        request.result.transaction = (_store: string, mode: string) => {
          if (mode !== "readwrite") return transaction();
          const tx: any = { objectStore: () => ({ get: () => ({}), put: () => ({}), delete: () => ({}) }) };
          setTimeout(() => tx.onerror?.(), 0);
          return tx;
        };
        succeed();
      },
    });
    return request;
  };
}

beforeEach(() => {
  if (typeof (globalThis as any).structuredClone !== "function") (globalThis as any).structuredClone = (value: unknown) => JSON.parse(JSON.stringify(value));
  browser = installFakeBrowser({ subscribed: true });
  requestPermission = jest.fn(async () => "granted");
  (globalThis as any).Notification = { permission: "granted", requestPermission };
  idb = fakeIndexedDB();
  (globalThis as any).indexedDB = idb;
  local = fakeStorage();
  restore = [installStorage("localStorage", local), installStorage("sessionStorage", fakeStorage())];
  calls = [];
  logs = [];
  for (const level of ["log", "warn", "error", "debug", "info"] as const) jest.spyOn(console, level).mockImplementation((...args: unknown[]) => void logs.push(args.map(String).join(" ")));
  jest.spyOn(Math, "random").mockReturnValue(0);
  onIdentify = () => ({});
  onDelete = () => ({ body: { ok: true } });
  onEvent = () => ({});
  global.fetch = jest.fn(async (url: string, init: { method?: string; body?: string } = {}) => {
    const path = String(url).replace(/^.*?(?=\/v1\/)/, "").split("?")[0];
    const call: Call = { method: init.method ?? "GET", path, body: init.body ? JSON.parse(init.body) : undefined };
    calls.push(call);
    if (path === "/v1/web-push/vapid-key") return reply({ body: { vapid_public_key: "BNabc123" } });
    if (path === SUBSCRIBE && call.method === "DELETE") return reply(onDelete());
    // A plain registration is answered with the in-app secret, so the next page load has nothing new to ask.
    if (path === SUBSCRIBE) return reply(call.body.external_id !== undefined ? await onIdentify(call.body) : call.body.device_id ? { body: { in_app_device_id: call.body.device_id, in_app_device_secret: SECRET } } : {});
    if (path === EVENT) return reply(await onEvent());
    if (path === "/v1/in-app/bundle") return reply({ headers: { ETag: 'W/"b1"' }, body: { version: "v1", server_time: new Date().toISOString(), settings: { paused: false, min_interval_seconds: 30, daily_cap: null }, campaigns: [], grants: [] } });
    return reply({ status: 404, body: { code: "not_found" } });
  }) as unknown as typeof fetch;
});

afterEach(async () => {
  await settle(20);
  restore.forEach((undo) => undo());
  browser.uninstall();
  delete (globalThis as any).indexedDB;
  jest.restoreAllMocks();
});

const settle = (ms = 30) => new Promise((resolve) => setTimeout(resolve, ms));
const makeClient = (options: Partial<ConstructorParameters<typeof WebPushClient>[0]> = {}) => new WebPushClient({ projectId: PROJECT, inApp: { autoStart: false }, ...options });
const posts = () => calls.filter((c) => c.path === SUBSCRIBE && c.method === "POST");
const identifyPosts = () => posts().filter((c) => c.body.external_id !== undefined);
const deletes = () => calls.filter((c) => c.path === SUBSCRIBE && c.method === "DELETE");
const record = () => (idb.data.get("web-push") ?? {}) as Record<string, unknown>;
const userOf = (client: WebPushClient) => (client as any).identifiedExternalId as string | undefined;
const tokenOf = (client: WebPushClient, id: string) => (client as any).identityTokens.tokenOf(id) as string | undefined;

async function failure(call: Promise<unknown>): Promise<any> {
  try {
    await call;
  } catch (error) {
    return error;
  }
  throw new Error("the call did not reject");
}

/** A page whose browser is subscribed and linked to user A. */
async function signedInAsA(): Promise<WebPushClient> {
  const client = makeClient();
  await client.subscribe();
  await client.identify("user-a", { identityToken: "tok-a" });
  calls.length = 0;
  return client;
}

/** The state record and the browser of a page loaded again while linked to A. */
const linkedToA = () => idb.data.set("web-push", { projectKey: PROJECT, endpoint: ENDPOINT, linkedUser: fingerprint("user-a") });

const browserUntouched = () => {
  expect(browser.current).not.toBeNull();
  expect(browser.current!.unsubscribe).not.toHaveBeenCalled();
  expect(browser.registration.pushManager.subscribe).not.toHaveBeenCalled();
  expect(requestPermission).not.toHaveBeenCalled();
};

describe("a switch of user that works", () => {
  it("is one identify call with no delete, and stores the hash of the new user, never the id", async () => {
    const client = await signedInAsA();
    await client.identify("user-b");

    expect(identifyPosts().map((c) => c.body.external_id)).toEqual(["user-b"]);
    expect(deletes()).toEqual([]);
    expect(record().linkedUser).toBe(fingerprint("user-b"));
    expect(userOf(client)).toBe("user-b");
    expect(JSON.stringify(record())).not.toContain("user-b");
    browserUntouched();
  });

  it("is sent even when the registration record says this user was identified in this session", async () => {
    const client = await signedInAsA();
    // Another page of the site linked the browser to someone else without touching the record of this one.
    idb.data.set("web-push", { ...record(), linkedUser: fingerprint("user-z") });
    await client.identify("user-a", { identityToken: "tok-a" });

    expect(identifyPosts()).toHaveLength(1);
    expect(record().linkedUser).toBe(fingerprint("user-a"));
  });
});

describe("a switch of user that fails", () => {
  it.each([
    ["500 on every try", { status: 500, body: { error: "internal" } }, 6, "internal"],
    ["403 identity_verification_failed", { status: 403, body: { error: "identity_verification_failed" } }, 1, "identity_verification_failed"],
  ] as const)("(%s) deletes the subscription after the last try and throws the identify error unchanged", async (_name, answer, tries, message) => {
    const client = await signedInAsA();
    onIdentify = () => answer;

    const error = await failure(client.identify("user-b", { identityToken: "tok-b" }));

    expect(error.message).toBe(message);
    expect(identifyPosts()).toHaveLength(tries);
    expect(deletes().map((c) => c.body)).toEqual([{ endpoint: ENDPOINT }]);
    expect(calls[calls.length - 1].method).toBe("DELETE");
    expect(userOf(client)).toBeUndefined();
    expect(tokenOf(client, "user-a")).toBeUndefined();
    expect(tokenOf(client, "user-b")).toBeUndefined();
    expect((client as any).heldIdentity).toBeUndefined();
    expect(record()).toEqual({ projectKey: PROJECT, endpoint: ENDPOINT });
    browserUntouched();
  });

  it("keeps the mark when the delete gets no answer, tries it once at the next page load and before the next identify, whose success clears it", async () => {
    const client = await signedInAsA();
    onIdentify = () => ({ status: 403, body: { error: "identity_verification_failed" } });
    onDelete = () => "offline";
    const error = await failure(client.identify("user-b"));
    expect(error.message).toBe("identity_verification_failed");
    expect(deletes()).toHaveLength(1);
    expect(record().unlinkPending).toBe(ENDPOINT);
    expect(record().linkedUser).toBeUndefined();

    calls.length = 0;
    const next = makeClient();
    await settle();
    expect(deletes().map((c) => c.body)).toEqual([{ endpoint: ENDPOINT }]);
    expect(record().unlinkPending).toBe(ENDPOINT);

    calls.length = 0;
    onIdentify = () => ({});
    await next.subscribe();
    calls.length = 0;
    await next.identify("user-b");
    expect(calls.map((c) => c.method)).toEqual(["DELETE", "POST"]);
    expect(record().unlinkPending).toBeUndefined();
    expect(record().linkedUser).toBe(fingerprint("user-b"));
  });

  it("clears the mark on a 404 subscription_not_found and not on another 404", async () => {
    const client = await signedInAsA();
    onIdentify = () => ({ status: 403, body: { error: "identity_verification_failed" } });
    onDelete = () => ({ status: 404, body: { error: "not_found" } });
    await failure(client.identify("user-b"));
    expect(record().unlinkPending).toBe(ENDPOINT);

    onDelete = () => ({ status: 404, body: { error: "Subscription not found", code: "subscription_not_found" } });
    makeClient();
    await settle();
    expect(record().unlinkPending).toBeUndefined();
  });

  it.each(["identify", "subscribe"] as const)("is followed by a %s that posts the same endpoint and keys again, with no prompt", async (next) => {
    const client = await signedInAsA();
    onIdentify = () => ({ status: 403, body: { error: "identity_verification_failed" } });
    await failure(client.identify("user-b"));

    calls.length = 0;
    onIdentify = () => ({});
    if (next === "identify") await client.identify("user-b");
    else await client.subscribe();

    expect(posts()).toHaveLength(1);
    expect(posts()[0].body).toMatchObject({ endpoint: ENDPOINT, p256dh: "key123", auth: "auth456" });
    browserUntouched();
  });

  it("posts the subscription again after a later attempt deleted it, also when a subscribe registered it meanwhile", async () => {
    const client = await signedInAsA();
    onIdentify = () => ({ status: 403, body: { error: "identity_verification_failed" } });
    onDelete = () => "offline";
    await failure(client.identify("user-b"));
    await client.subscribe();

    calls.length = 0;
    onDelete = () => ({ body: { ok: true } });
    await client.subscribe();
    expect(calls.filter((c) => c.path === SUBSCRIBE).map((c) => c.method)).toEqual(["DELETE", "POST"]);
  });

  it("posts the subscription again at the next subscribe even while the delete gets no answer", async () => {
    const client = await signedInAsA();
    onIdentify = () => ({ status: 403, body: { error: "identity_verification_failed" } });
    onDelete = () => "offline";
    await failure(client.identify("user-b"));

    calls.length = 0;
    await client.subscribe();
    expect(posts()).toHaveLength(1);
    expect(record().unlinkPending).toBe(ENDPOINT);
  });

  it("trusts what the page knows over the stored record when a write of the record failed", async () => {
    const client = await signedInAsA();
    refuseWrites(idb);
    await client.identify("user-b");
    expect(record().linkedUser).toBe(fingerprint("user-a"));

    onIdentify = () => ({ status: 403, body: { error: "identity_verification_failed" } });
    await failure(client.identify("user-a"));
    expect(deletes()).toHaveLength(1);
  });

  it("is still found where the state database cannot be opened, by the copy in memory", async () => {
    (globalThis as any).indexedDB = fakeIndexedDB({}, { failOpen: true });
    const client = await signedInAsA();
    onIdentify = () => ({ status: 403, body: { error: "identity_verification_failed" } });
    await failure(client.identify("user-b"));
    expect(deletes()).toHaveLength(1);
  });

  it("tells the inbox of the page that nobody is signed in", async () => {
    const client = await signedInAsA();
    const inbox = await import("../src/inbox-impl");
    const seen: Array<string | undefined> = [];
    const create = jest.spyOn(inbox, "createInboxImpl").mockImplementation((options) => ({ api: { subscribe: () => () => undefined, getSnapshot: () => ({}) } as any, userChanged: () => void seen.push(options.client.identifiedExternalId) }));
    client.inbox.subscribe(() => undefined);
    await settle();
    expect(create).toHaveBeenCalledTimes(1);
    onIdentify = () => ({ status: 403, body: { error: "identity_verification_failed" } });
    await failure(client.identify("user-b"));
    expect(seen).toEqual([undefined]);
  });
});

describe("what is not a switch", () => {
  const refuse = () => ({ status: 403, body: { error: "identity_verification_failed" } });

  it("an identify of the linked user that fails deletes nothing, on a new page load too", async () => {
    linkedToA();
    onIdentify = refuse;
    const client = makeClient();
    await client.identify("user-a"); // held: the page has not subscribed yet
    expect(calls).toEqual([]);
    await expect(client.subscribe()).resolves.toBe(true);

    expect(identifyPosts()).toHaveLength(1);
    expect(deletes()).toEqual([]);
    expect(record().linkedUser).toBe(fingerprint("user-a"));
  });

  it("an identify on a browser with no subscription at all is held and deletes nothing", async () => {
    linkedToA();
    browser.current = null;
    const client = makeClient();
    await client.identify("user-b");

    expect(calls).toEqual([]);
    expect(userOf(client)).toBe("user-b");
  });

  it("an identify on an anonymous subscription that fails deletes nothing", async () => {
    onIdentify = refuse;
    const client = makeClient();
    await client.subscribe();
    await failure(client.identify("user-b"));

    expect(deletes()).toEqual([]);
    expect(record().unlinkPending).toBeUndefined();
  });
});

describe("a switch on a new page load", () => {
  it("posts the new user on the subscription of the browser, with no prompt, and deletes it when that fails", async () => {
    linkedToA();
    onIdentify = () => ({ status: 403, body: { error: "identity_verification_failed" } });
    const client = makeClient();
    await failure(client.identify("user-b"));

    expect(identifyPosts().map((c) => [c.body.endpoint, c.body.external_id])).toEqual([[ENDPOINT, "user-b"]]);
    expect(deletes().map((c) => c.body)).toEqual([{ endpoint: ENDPOINT }]);
    browserUntouched();
  });

  it.each([
    ["answers", () => ({ body: { ok: true } }), undefined],
    ["gets no answer", () => "offline" as const, ENDPOINT],
  ])("runs for a held user once subscribe works, and when the delete %s subscribe still resolves true", async (_name, answer, mark) => {
    linkedToA();
    browser.current = null;
    onIdentify = () => ({ status: 403, body: { error: "identity_verification_failed" } });
    onDelete = answer;
    const client = makeClient();
    await client.identify("user-b");
    browser.registration.pushManager.subscribe.mockImplementation(async () => (browser.current = makeSubscription(browser)));

    await expect(client.subscribe()).resolves.toBe(true);

    expect(identifyPosts()).toHaveLength(1);
    expect(deletes()).toHaveLength(1);
    expect(record().unlinkPending).toBe(mark);
    expect(userOf(client)).toBeUndefined();
    expect(browser.current!.unsubscribe).not.toHaveBeenCalled();
  });
});

describe("the state record", () => {
  it.each([
    ["the early return of a registered browser", undefined],
    ["a full registration", { consent: { version: "1" } }],
  ])("keeps the linked user through %s", async (_name, options) => {
    const client = await signedInAsA();
    await client.subscribe(options);
    expect(posts()).toHaveLength(options ? 1 : 0);
    expect(record().linkedUser).toBe(fingerprint("user-a"));

    calls.length = 0;
    onIdentify = () => ({ status: 403, body: { error: "identity_verification_failed" } });
    await failure(makeClient().identify("user-b"));
    expect(deletes()).toHaveLength(1);
  });

  it.each([
    ["the early return of a registered browser", undefined],
    ["a full registration", { consent: { version: "1" } }],
  ])("keeps the mark of a failed switch through %s", async (_name, options) => {
    const client = await signedInAsA();
    onIdentify = () => ({ status: 403, body: { error: "identity_verification_failed" } });
    onDelete = () => "offline";
    await failure(client.identify("user-b"));
    await client.subscribe(); // posts the subscription again, so the next one can return early
    await client.subscribe(options);
    expect(record().unlinkPending).toBe(ENDPOINT);

    calls.length = 0;
    makeClient();
    await settle();
    expect(deletes()).toHaveLength(1);
  });

  it("never sends the marked endpoint as the one to replace", async () => {
    idb.data.set("web-push", { projectKey: PROJECT, endpoint: ENDPOINT, pendingReplace: "https://push.example/marked", unlinkPending: "https://push.example/marked" });
    onDelete = () => "offline";
    await makeClient().subscribe();

    expect(posts()).toHaveLength(1);
    expect(posts()[0].body.replaces_endpoint).toBeUndefined();
    expect(record().unlinkPending).toBe("https://push.example/marked");
    expect(record().pendingReplace).toBeUndefined();
  });

  it("loses the hash and the mark at unsubscribe", async () => {
    const client = await signedInAsA();
    await client.unsubscribe();
    expect(idb.data.has("web-push")).toBe(false);
  });

  it("loses the hash and the mark at a confirmed forgetDevice", async () => {
    const client = await signedInAsA();
    idb.data.set("web-push", { ...record(), unlinkPending: ENDPOINT });
    global.fetch = jest.fn(async () => reply({})) as unknown as typeof fetch;
    await client.forgetDevice();
    expect(idb.data.has("web-push")).toBe(false);
  });
});

describe("what the previous user had in the page", () => {
  const events = () => calls.filter((c) => c.path === EVENT);

  it("an event waiting for its retry is not sent after the switch", async () => {
    const client = await signedInAsA();
    onEvent = () => ({ status: 503, headers: { "Retry-After": "1" } });
    const sending = client.trackEvent("signed_up");
    await settle();
    expect(events()).toHaveLength(1);

    await client.identify("user-b");
    await sending;
    expect(events()).toHaveLength(1);
  });

  it("a request already on the wire is waited for before the new user is sent", async () => {
    const client = await signedInAsA();
    let answer: (a: Answer) => void = () => undefined;
    onEvent = () => new Promise<Answer>((resolve) => (answer = resolve));
    const sending = client.trackEvent("signed_up");
    await settle();

    const switching = client.identify("user-b");
    await settle();
    expect(identifyPosts()).toHaveLength(0);
    answer({});
    await Promise.all([sending, switching]);
    expect(identifyPosts()).toHaveLength(1);
  });

  it("the in-app store of the previous user is erased before the new user is sent, also when the switch fails", async () => {
    const client = await signedInAsA();
    await client.inApp.start();
    await client.trackEvent("cart_viewed");
    await settle();
    const partition = "u" + sha256Hex("user-a").slice(0, 16);
    const keysOfA = () => [...idb.data.keys()].filter((key) => key.includes(partition));
    expect(keysOfA().length).toBeGreaterThan(0);
    let atRequest: string[] | undefined;
    onIdentify = () => {
      atRequest = keysOfA();
      return { status: 403, body: { error: "identity_verification_failed" } };
    };

    await failure(client.identify("user-b"));

    expect(atRequest).toEqual([]);
    expect(keysOfA()).toEqual([]);
    await client.inApp.clear();
  });

  // The page that switches may be a new one: its in-app engine is anonymous (or not started) and the previous user's cache is only on disk.
  it.each([
    ["never started", false, { status: 200 }],
    ["anonymous", true, { status: 200 }],
    ["anonymous, and the switch fails", true, { status: 403, body: { error: "identity_verification_failed" } }],
  ] as const)("is erased by a switch after a reload (in-app engine %s), keeping the new user's and the anonymous cache", async (_name, autoStart, answer) => {
    const first = await signedInAsA();
    await first.inApp.start();
    first.inApp.track("cart_viewed");
    await settle();
    (first.inApp as any).control.destroy();
    const ns = "esp.inapp." + sha256Hex(PROJECT).slice(0, 12);
    const partitionOf = (id: string) => "u" + sha256Hex(id).slice(0, 16);
    const keysOf = (partition: string) => [...idb.data.keys()].filter((key) => key.startsWith(`${ns}.p.${partition}.`));
    const seed = (partition: string) => {
      const index = JSON.parse(idb.data.get(`${ns}.index`) as string);
      index.partitions[partition] = [`${ns}.p.${partition}.events`];
      idb.data.set(`${ns}.index`, JSON.stringify(index));
      idb.data.set(`${ns}.p.${partition}.events`, "[]");
    };
    for (const partition of [partitionOf("user-b"), partitionOf("user-c"), "anon"]) seed(partition);
    expect(keysOf(partitionOf("user-a")).length).toBeGreaterThan(0);

    const next = makeClient({ inApp: { autoStart } });
    await settle();
    let atRequest: string[] | undefined;
    onIdentify = () => {
      atRequest = [...keysOf(partitionOf("user-a")), ...keysOf(partitionOf("user-c"))];
      expect(keysOf(partitionOf("user-b")).length).toBeGreaterThan(0);
      return answer;
    };
    await next.identify("user-b").catch(() => undefined);
    await settle();

    expect(identifyPosts().length).toBeGreaterThan(0);
    expect(atRequest).toEqual([]);
    expect(keysOf(partitionOf("user-a"))).toEqual([]);
    expect(keysOf(partitionOf("user-b")).length).toBeGreaterThan(0);
    expect(keysOf("anon").length).toBeGreaterThan(0);
    (next.inApp as any).control.destroy();
  });
});
