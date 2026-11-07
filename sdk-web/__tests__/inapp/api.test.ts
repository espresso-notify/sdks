/**
 * @jest-environment jsdom
 */
// feature: inapp.api
// feature: inapp.bundle-sync
// feature: inapp.events
// feature: inapp.device-secret
//
// The public API of the web SDK (IAM-18.1, IAM-18.2, IAM-18.5) and the secret of the device (IAM-19.9). The tests read what the client sends to a fake API
// and what it keeps in the storage of the page; they never read the code that builds either.
import { WebPushClient } from "../../src/index";
import { INAPP_API_METHODS } from "../../src/core/inapp/controller";
import { sha256Hex } from "../../src/core/sha256";
import { ENDPOINT, FakeBrowser, installFakeBrowser } from "../../test-support/fakeBrowser";
import { fakeIndexedDB } from "../../test-support/fakeIndexedDB";
import { FakeStorage, fakeStorage, installStorage } from "../../test-support/fakeStorage";

const PROJECT = "pk_live_test";
const SECRET = "issued-secret-0123456789abcdefghijklmnopqrstuvwxyz";
const DEVICE_KEY = `espresso-notify:inapp-device:${sha256Hex(PROJECT).slice(0, 12)}`;

interface Call {
  method: string;
  path: string;
  url: string;
  headers: Record<string, string>;
  body: any;
}

let browser: FakeBrowser;
let local: FakeStorage;
let restore: Array<() => void>;
let calls: Call[];
let registrations: Array<(body: any) => { status?: number; body?: unknown }>;
let logs: string[];

const DOC = { schema: 1, format: "modal", dismiss: { mode: "dismissible", backdrop: true }, blocks: [{ id: "b1", type: "title", text: "Hello" }, { id: "b2", type: "button", label: "Ok", action: { type: "dismiss" } }], data: {} };
const DOC_TEXT = JSON.stringify(DOC);
const DOC_HASH = sha256Hex(DOC_TEXT);
const ITEM = {
  id: "11111111-2222-4333-8444-555555555555",
  version: 1,
  content_hash: DOC_HASH,
  content_url: `https://cdn.example.test/${DOC_HASH}.json`,
  asset_urls: [],
  assets: {},
  kit: {},
  triggers: [{ type: "custom_event", name: "cart_viewed" }],
  targeting: {},
  controls: {},
  priority: "normal",
  variant: "",
  control: false,
  state: null,
  conversion: null,
};

function reply(status: number, body: unknown, headers: Record<string, string> = {}) {
  const text = typeof body === "string" ? body : JSON.stringify(body ?? {});
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => (typeof body === "string" ? JSON.parse(body) : body ?? {}),
    text: async () => text,
    arrayBuffer: async () => new Uint8Array(Array.from(text).map((c) => c.charCodeAt(0))).buffer,
    headers: { get: (name: string) => headers[name] ?? (name.toLowerCase() === "content-type" ? "application/json" : null) },
  };
}

function installFetch(): void {
  global.fetch = jest.fn(async (url: string, init: { method?: string; headers?: Record<string, string>; body?: string } = {}) => {
    const path = String(url).replace(/^.*?(?=\/v1\/)/, "");
    const call: Call = { method: init.method ?? "GET", path: path.split("?")[0], url: String(url), headers: { ...(init.headers ?? {}) }, body: init.body ? JSON.parse(init.body) : undefined };
    calls.push(call);
    if (String(url).startsWith("https://cdn.example.test/")) return reply(200, DOC_TEXT);
    if (call.path === "/v1/web-push/vapid-key") return reply(200, { vapid_public_key: "BNabc123" });
    if (call.path === "/v1/web-push/subscribe") {
      const handler = registrations.shift();
      const answer = handler ? handler(call.body) : { status: 200, body: {} };
      return reply(answer.status ?? 200, answer.body ?? {});
    }
    if (call.path === "/v1/in-app/bundle") return reply(200, { version: "v1", server_time: new Date().toISOString(), settings: { paused: false, min_interval_seconds: 30, daily_cap: null }, campaigns: [ITEM], grants: [] }, { ETag: 'W/"b1"' });
    if (call.path === "/v1/in-app/events") return reply(202, { accepted: (call.body.events as Array<{ id: string }>).map((e) => ({ id: e.id, reason: "accepted" })), duplicates: [], rejected: [] });
    return reply(404, { error: "not_found", code: "not_found" });
  }) as unknown as typeof fetch;
}

const callsTo = (path: string) => calls.filter((c) => c.path === path);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(cond: () => boolean, ms = 3000): Promise<void> {
  const end = Date.now() + ms;
  while (!cond() && Date.now() < end) await sleep(5);
  if (!cond()) throw new Error("condition not reached");
}
const modal = () => document.querySelector("[data-espresso-inapp]");
const newClient = (autoStart = false) => new WebPushClient({ projectId: PROJECT, inApp: { autoStart } });

beforeEach(() => {
  if (typeof (globalThis as any).structuredClone !== "function") (globalThis as any).structuredClone = (value: unknown) => JSON.parse(JSON.stringify(value));
  browser = installFakeBrowser();
  (globalThis as any).indexedDB = fakeIndexedDB();
  local = fakeStorage();
  restore = [installStorage("localStorage", local), installStorage("sessionStorage", fakeStorage())];
  calls = [];
  registrations = [];
  logs = [];
  for (const level of ["log", "warn", "error", "debug", "info"] as const) jest.spyOn(console, level).mockImplementation((...args: unknown[]) => void logs.push(args.map(String).join(" ")));
  installFetch();
  document.body.innerHTML = "";
});

afterEach(() => {
  restore.forEach((undo) => undo());
  browser.uninstall();
  delete (globalThis as any).indexedDB;
  jest.restoreAllMocks();
});

describe("push.inApp (IAM-18.1)", () => {
  it("has the sixteen methods of the spec", () => {
    const client = newClient();
    expect(INAPP_API_METHODS).toHaveLength(16);
    for (const name of INAPP_API_METHODS) expect(typeof (client.inApp as unknown as Record<string, unknown>)[name]).toBe("function");
    expect(Object.keys(client.inApp).sort()).toEqual([...INAPP_API_METHODS].sort());
  });

  it("starts with the page and asks for the bundle, and autoStart:false asks for nothing until start()", async () => {
    newClient(true);
    await until(() => callsTo("/v1/in-app/bundle").length === 1);
    calls.length = 0;
    const idle = newClient(false);
    idle.inApp.screen("Cart");
    await sleep(30);
    expect(callsTo("/v1/in-app/bundle")).toHaveLength(0);
    await idle.inApp.start();
    expect(callsTo("/v1/in-app/bundle")).toHaveLength(1);
  });
});

describe("trackEvent feeds the engine with no second call (IAM-18.2)", () => {
  it("the custom_event trigger of a campaign fires from the existing track method and shows the message in a sandboxed frame", async () => {
    const client = newClient(false);
    await client.inApp.start();
    await until(() => callsTo("/v1/in-app/bundle").length === 1);
    expect(modal()).toBeNull();
    await client.trackEvent("cart_viewed");
    await until(() => modal() !== null);
    const frame = document.querySelector("[data-espresso-inapp] iframe") as HTMLIFrameElement;
    expect(frame.getAttribute("sandbox")).toBe("allow-scripts");
  });
});

describe("the secret of the device (IAM-19.9)", () => {
  async function registered(answer: { status?: number; body?: unknown } = { body: { in_app_device_id: "srv-1", in_app_device_secret: SECRET } }): Promise<WebPushClient> {
    registrations.push(() => answer);
    const client = newClient(false);
    await client.subscribe();
    return client;
  }

  it("sends a uuid device_id with the first registration and keeps the secret the answer carries, once", async () => {
    await registered();
    const [first] = callsTo("/v1/web-push/subscribe");
    expect(first.body.device_id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(JSON.parse(local.data.get(DEVICE_KEY) as string)).toEqual({ id: first.body.device_id, secret: SECRET });
  });

  it("sends the id and the secret in the headers of the bundle (the events use the same function, tested in the core), never in a URL or a body", async () => {
    const client = await registered();
    const id = callsTo("/v1/web-push/subscribe")[0].body.device_id;
    await client.inApp.start();
    await until(() => callsTo("/v1/in-app/bundle").length === 1);
    const bundle = callsTo("/v1/in-app/bundle")[0];
    expect(bundle.headers["X-Device-Id"]).toBe(id);
    expect(bundle.headers["X-In-App-Device-Secret"]).toBe(SECRET);
    await client.trackEvent("cart_viewed");
    await until(() => modal() !== null);
    expect(calls.some((c) => c.url.includes(SECRET) || c.url.includes(id))).toBe(false);
    expect(calls.filter((c) => c.body !== undefined && JSON.stringify(c.body).includes(SECRET))).toEqual([]);
  });

  it("never lets the secret reach a log, the registration record or any storage but its own", async () => {
    const client = await registered();
    await client.inApp.start();
    await until(() => callsTo("/v1/in-app/bundle").length === 1);
    expect(logs.join("\n")).not.toContain(SECRET);
    const keys = [...local.data.keys()].filter((key) => (local.data.get(key) as string).includes(SECRET));
    expect(keys).toEqual([DEVICE_KEY]);
    expect(local.written.filter((text) => text.includes(SECRET))).toHaveLength(1);
    expect(JSON.stringify([...(globalThis as any).indexedDB.data.values()])).not.toContain(SECRET);
  });

  it("does not ask again for a secret it holds, and a second registration answer without one changes nothing", async () => {
    await registered();
    registrations.push(() => ({ status: 200, body: { in_app_device_id: "srv-1" } }));
    const again = newClient(false);
    await again.subscribe();
    expect(JSON.parse(local.data.get(DEVICE_KEY) as string).secret).toBe(SECRET);
    expect(callsTo("/v1/web-push/subscribe").length).toBeLessThanOrEqual(2);
  });

  it("loss: an id the API knows but whose secret this browser lost gets a new id and a new binding, registered once", async () => {
    local.data.set(DEVICE_KEY, JSON.stringify({ id: "99999999-9999-4999-8999-999999999999" }));
    registrations.push(() => ({ body: { in_app_device_id: "srv-old" } }));
    registrations.push(() => ({ status: 201, body: { in_app_device_id: "srv-new", in_app_device_secret: SECRET } }));
    const client = newClient(false);
    await client.subscribe();
    const sent = callsTo("/v1/web-push/subscribe").map((c) => c.body.device_id);
    expect(sent).toHaveLength(2);
    expect(sent[0]).toBe("99999999-9999-4999-8999-999999999999");
    expect(sent[1]).not.toBe(sent[0]);
    expect(JSON.parse(local.data.get(DEVICE_KEY) as string)).toEqual({ id: sent[1], secret: SECRET });
  });

  it("a browser registered before the secret existed registers again to get one, and not a third time", async () => {
    registrations.push(() => ({ body: {} }));
    const legacy = newClient(false);
    await legacy.subscribe();
    local.data.delete(DEVICE_KEY);
    calls.length = 0;
    registrations.push(() => ({ body: { in_app_device_id: "srv-2", in_app_device_secret: SECRET } }));
    const next = newClient(false);
    await next.subscribe();
    expect(callsTo("/v1/web-push/subscribe")).toHaveLength(1);
    calls.length = 0;
    const third = newClient(false);
    await third.subscribe();
    expect(callsTo("/v1/web-push/subscribe")).toHaveLength(0);
  });

  it("forgetDevice drops the identity: the next registration is a new device with a new id", async () => {
    const client = await registered();
    const before = callsTo("/v1/web-push/subscribe")[0].body.device_id;
    global.fetch = jest.fn(async (url: string, init: { method?: string; body?: string } = {}) => {
      calls.push({ method: init.method ?? "GET", path: String(url).replace(/^.*?(?=\/v1\/)/, ""), url: String(url), headers: {}, body: undefined });
      return reply(init.method === "DELETE" ? 204 : 200, {});
    }) as unknown as typeof fetch;
    await client.forgetDevice();
    expect(local.data.has(DEVICE_KEY)).toBe(false);
    installFetch();
    registrations.push(() => ({ status: 201, body: { in_app_device_id: "srv-3", in_app_device_secret: SECRET + "2" } }));
    await newClient(false).subscribe();
    const after = callsTo("/v1/web-push/subscribe").pop()!.body.device_id;
    expect(after).not.toBe(before);
    expect(ENDPOINT).toBeTruthy();
  });
});

describe("identity (IAM-18.5, IAM-12.10)", () => {
  it("identify() sends the bundle call of that user with the user's token and the same device id; unsubscribe() goes back to the anonymous cache", async () => {
    registrations.push(() => ({ body: { in_app_device_id: "srv-1", in_app_device_secret: SECRET } }));
    const client = newClient(false);
    await client.subscribe();
    await client.inApp.start();
    await until(() => callsTo("/v1/in-app/bundle").length === 1);
    const id = callsTo("/v1/in-app/bundle")[0].headers["X-Device-Id"];
    await client.identify("user-1", { identityToken: "eyJ.token.sig" });
    await until(() => callsTo("/v1/in-app/bundle").length === 2);
    const second = callsTo("/v1/in-app/bundle")[1];
    expect(second.headers["X-Identity-Token"]).toBe("eyJ.token.sig");
    expect(second.headers["X-Device-Id"]).toBe(id);
    expect(Object.keys(callsTo("/v1/in-app/bundle")[0].headers)).not.toContain("X-Identity-Token");
    await client.unsubscribe();
    await until(() => callsTo("/v1/in-app/bundle").length === 3);
    expect(Object.keys(callsTo("/v1/in-app/bundle")[2].headers)).not.toContain("X-Identity-Token");
  });
});
