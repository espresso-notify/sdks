/**
 * @jest-environment jsdom
 */
// feature: identity.identify
// feature: identity.logout
//
// `unsubscribe()` after a reload: the page that did not identify anyone still erases the in-app messages and queued in-app events of the person an
// earlier load identified, deletes the subscription at the API, cancels it in the browser and forgets the linked user.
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

const ns = "esp.inapp." + sha256Hex(PROJECT).slice(0, 12);
const partitionOf = (id: string) => "u" + sha256Hex(id).slice(0, 16);
const keysOf = (partition: string) => [...idb.data.keys()].filter((key) => String(key).startsWith(`${ns}.p.${partition}.`));

async function firstPageAsA() {
  const first = await signedInAsA();
  await first.inApp.start();
  first.inApp.track("cart_viewed");
  await settle(60);
  (first.inApp as any).control.destroy();
  expect(keysOf(partitionOf("user-a")).length).toBeGreaterThan(0);
  calls.length = 0;
}
describe("web unsubscribe() after a reload", () => {
  it("control: unsubscribe() in the same page erases A", async () => {
    const client = await signedInAsA();
    await client.inApp.start();
    client.inApp.track("cart_viewed");
    await settle(60);
    await client.unsubscribe();
    await settle(60);
    expect(keysOf(partitionOf("user-a"))).toEqual([]);
    (client.inApp as any).control.destroy();
  });

  it.each([
    ["autoStart (default)", true, false],
    ["in-app never started", false, false],
    ["autoStart, page calls subscribe() first", true, true],
    ["never started, page calls subscribe() first", false, true],
  ])("after a reload (%s) nothing of A stays", async (_name, autoStart, subscribeFirst) => {
    await firstPageAsA();
    const next = makeClient({ inApp: { autoStart } });
    await settle(60);
    if (subscribeFirst) await next.subscribe();
    await next.unsubscribe();
    await settle(80);
    expect(keysOf(partitionOf("user-a"))).toEqual([]);
    (next.inApp as any).control.destroy();
  });

  it("after reload + unsubscribe() (with subscribe) a later identify(B) still leaves A", async () => {
    await firstPageAsA();
    const next = makeClient();
    await settle(60);
    await next.subscribe();
    await next.unsubscribe();
    browser.uninstall();
    browser = installFakeBrowser({ subscribed: true });
    await next.subscribe();
    await next.identify("user-b", { identityToken: "tok-b" });
    await settle(80);
    expect(keysOf(partitionOf("user-a"))).toEqual([]);
    (next.inApp as any).control.destroy();
  });

  it("after a reload, unsubscribe() alone deletes the subscription, cancels it in the browser and forgets the linked user", async () => {
    await firstPageAsA();
    const held = browser.current!;
    const next = makeClient();
    await settle(60);
    await next.unsubscribe();
    await settle(60);
    expect(deletes().map((c) => c.body)).toEqual([{ endpoint: ENDPOINT }]);
    expect(held.unsubscribe).toHaveBeenCalled();
    expect(record().linkedUser).toBeUndefined();
    (next.inApp as any).control.destroy();
  });

  it("with no subscription left in the browser, unsubscribe() sends nothing and still forgets the linked user", async () => {
    await firstPageAsA();
    browser.uninstall();
    browser = installFakeBrowser({ subscribed: false });
    const next = makeClient();
    await settle(60);
    await next.unsubscribe();
    await settle(60);
    expect(deletes()).toEqual([]);
    expect(record().linkedUser).toBeUndefined();
    (next.inApp as any).control.destroy();
  });

  it("control: forgetDevice() after a reload erases A", async () => {
    await firstPageAsA();
    const base = global.fetch;
    global.fetch = (async (url: string, init?: any) => (String(url).includes("/v1/web-push/device") ? reply({ body: { ok: true } }) : (base as any)(url, init))) as unknown as typeof fetch;
    const next = makeClient();
    await settle(60);
    await next.forgetDevice();
    await settle(60);
    expect(keysOf(partitionOf("user-a"))).toEqual([]);
    (next.inApp as any).control.destroy();
  });
});

describe("web forgetDevice() in a browser with no subscription", () => {
  const forget = async (client: WebPushClient) => expect((await failure(client.forgetDevice())).code).toBe("no_subscription");
  const unsubscribeTheBrowser = () => {
    browser.uninstall();
    browser = installFakeBrowser({ subscribed: false });
  };

  it.each([
    ["autoStart (default)", true],
    ["in-app never started", false],
  ])("after a reload (%s) erases the in-app messages and queued events of A", async (_name, autoStart) => {
    await firstPageAsA();
    unsubscribeTheBrowser();
    const next = makeClient({ inApp: { autoStart } });
    await settle(60);
    await forget(next);
    expect(keysOf(partitionOf("user-a"))).toEqual([]);
    expect(userOf(next)).toBeUndefined();
    expect(calls.filter((c) => c.path === "/v1/web-push/device")).toEqual([]);
    (next.inApp as any).control.destroy();
  });

  it("in the same page erases the in-app messages of the visitor it had identified", async () => {
    unsubscribeTheBrowser();
    const client = makeClient();
    await client.identify("user-a", { identityToken: "tok-a" });
    await client.inApp.start();
    client.inApp.track("cart_viewed");
    await settle(60);
    expect(keysOf(partitionOf("user-a")).length).toBeGreaterThan(0);
    await forget(client);
    await settle(60);
    expect(keysOf(partitionOf("user-a"))).toEqual([]);
    (client.inApp as any).control.destroy();
  });
});
