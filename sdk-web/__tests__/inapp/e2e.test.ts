/**
 * @jest-environment jsdom
 */
// feature: inapp.api
// feature: inapp.events
// feature: inapp.bundle-sync
//
// The web SDK end to end: the real engine, the real host (a sandboxed iframe, driven the way the frame drives it) and a fake API. Fetch, preload, show, click on
// b1, dismiss by the action, one batch of three events, a lost answer sent again, and the second open with the network down (IAM-12, IAM-13, IAM-18).
import { createDeviceCredential } from "../../src/inapp/device";
import { createWebInApp } from "../../src/inapp";
import { sha256Hex } from "../../src/core/sha256";
import { fakeIndexedDB } from "../../test-support/fakeIndexedDB";
import { fakeStorage } from "../../test-support/fakeStorage";
import { fromFrame } from "../helpers/inapp";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(cond: () => boolean, ms = 3000): Promise<void> {
  const end = Date.now() + ms;
  while (!cond() && Date.now() < end) await sleep(5);
  if (!cond()) throw new Error("condition not reached");
}

const DOC = {
  schema: 1,
  format: "modal",
  dismiss: { mode: "dismissible", backdrop: true },
  blocks: [
    { id: "t1", type: "title", text: "Welcome" },
    { id: "b1", type: "button", label: "Go", action: { type: "custom", name: "go" } },
    { id: "b2", type: "button", label: "More", action: { type: "open_url", url: "https://example.com/more" } },
  ],
  data: {},
};
const TEXT = JSON.stringify(DOC);
const HASH = sha256Hex(TEXT);
const ITEM = { id: "11111111-1111-4111-8111-111111111111", version: 1, content_hash: HASH, content_url: `https://cdn.example.test/${HASH}.json`, asset_urls: [], assets: {}, kit: {}, triggers: [{ type: "session_start" }], targeting: {}, controls: { frequency: { mode: "every_trigger" } }, priority: "normal", variant: "", control: false, state: null, conversion: null };

function reply(status: number, body: unknown, headers: Record<string, string> = {}) {
  const text = typeof body === "string" ? body : JSON.stringify(body ?? {});
  return { ok: status >= 200 && status < 300, status, json: async () => body, text: async () => text, arrayBuffer: async () => new Uint8Array(Array.from(text).map((c) => c.charCodeAt(0))).buffer, headers: { get: (name: string) => headers[name] ?? (name.toLowerCase() === "content-type" ? "application/json" : null) } };
}

interface Server {
  posts: Array<{ ids: string[]; types: string[]; headers: Record<string, string> }>;
  recorded: Set<string>;
  down: boolean;
  lose: number;
  bundles: number;
}

function installFetch(server: Server): void {
  global.fetch = jest.fn(async (url: string, init: { method?: string; headers?: Record<string, string>; body?: string } = {}) => {
    if (server.down) throw new TypeError("network down");
    if (String(url).startsWith("https://cdn.example.test/")) return reply(200, TEXT);
    const path = String(url).replace(/^.*?(?=\/v1\/)/, "").split("?")[0];
    if (path === "/v1/in-app/bundle") {
      server.bundles += 1;
      return reply(200, { version: "v1", server_time: new Date().toISOString(), settings: { paused: false, min_interval_seconds: 0, daily_cap: null }, campaigns: [ITEM], grants: [] }, { ETag: 'W/"v1"' });
    }
    if (path === "/v1/in-app/events") {
      const events = JSON.parse(init.body as string).events as Array<{ id: string; type: string }>;
      server.posts.push({ ids: events.map((e) => e.id), types: events.map((e) => e.type), headers: { ...(init.headers ?? {}) } });
      const accepted = events.filter((e) => !server.recorded.has(e.id));
      const duplicates = events.filter((e) => server.recorded.has(e.id));
      for (const e of accepted) server.recorded.add(e.id);
      if (server.lose > 0) {
        server.lose -= 1;
        throw new TypeError("the answer was lost");
      }
      return reply(202, { accepted: accepted.map((e) => ({ id: e.id, reason: "accepted" })), duplicates: duplicates.map((e) => ({ id: e.id, reason: "duplicate" })), rejected: [] });
    }
    return reply(404, { code: "not_found" });
  }) as unknown as typeof fetch;
}

function boot(server: Server, idb = fakeIndexedDB()) {
  (globalThis as any).indexedDB = idb;
  document.body.innerHTML = "";
  installFetch(server);
  const credential = createDeviceCredential({ projectKey: "pk_live_e2e", storage: fakeStorage() });
  const controller = createWebInApp({ projectKey: "pk_live_e2e", apiUrl: "https://api.example.test", headers: () => ({ Authorization: "Bearer pk_live_e2e" }), credential, tokenSource: { get: async () => null }, externalId: () => undefined, permission: () => "default", requestPermission: async () => "granted", setAttribute: async () => undefined, win: window, local: fakeStorage() });
  return { controller, idb };
}

const frame = () => document.querySelector("[data-espresso-inapp] iframe") as HTMLIFrameElement | null;

/** The frame says it is ready, as the page inside it does, so the host shows the message and the impression is recorded. */
async function ready(): Promise<HTMLIFrameElement> {
  await until(() => frame() !== null);
  const f = frame() as HTMLIFrameElement;
  window.dispatchEvent(fromFrame(f, { t: "size", height: 300 }));
  window.dispatchEvent(fromFrame(f, { t: "ready" }));
  return f;
}

let server: Server;
beforeEach(() => {
  if (typeof (globalThis as any).structuredClone !== "function") (globalThis as any).structuredClone = (value: unknown) => JSON.parse(JSON.stringify(value));
  server = { posts: [], recorded: new Set(), down: false, lose: 0, bundles: 0 };
});
afterEach(() => {
  delete (globalThis as any).indexedDB;
  jest.restoreAllMocks();
});

describe("the web SDK against a fake server", () => {
  it("shows the message, takes the click on b1 and the dismissal by action, and sends one batch of three events with unique ids", async () => {
    const { controller } = boot(server);
    const clicks: string[] = [];
    controller.on("click", (e) => clicks.push(e.button_id));
    await controller.start();
    const f = await ready();
    expect(f.srcdoc).toContain("Welcome");
    window.dispatchEvent(fromFrame(f, { t: "action", button_id: "b1" }));
    await until(() => document.querySelector("[data-espresso-inapp]") === null);
    expect(clicks).toEqual(["b1"]);
    window.dispatchEvent(new Event("online")); // the network is (still) there: the queue goes now
    await until(() => server.posts.length === 1);
    expect(server.posts[0].types).toEqual(["impression", "click", "dismiss"]);
    expect(new Set(server.posts[0].ids).size).toBe(3);
    expect(server.posts[0].headers["X-Device-Id"]).toMatch(/^[0-9a-f-]{36}$/);
    window.dispatchEvent(new Event("online"));
    await sleep(60);
    expect(server.posts).toHaveLength(1); // nothing left to send
    controller.control.destroy();
  });

  it("sends the same three ids again after a lost answer and the server records each once", async () => {
    server.lose = 1;
    const { controller } = boot(server);
    await controller.start();
    const f = await ready();
    window.dispatchEvent(fromFrame(f, { t: "action", button_id: "b1" }));
    await until(() => document.querySelector("[data-espresso-inapp]") === null);
    window.dispatchEvent(new Event("online"));
    await until(() => server.posts.length === 1);
    await sleep(30);
    window.dispatchEvent(new Event("online")); // the network is back: the queue sends again
    await until(() => server.posts.length >= 2);
    expect(server.posts[1].ids).toEqual(server.posts[0].ids);
    expect(server.recorded.size).toBe(3);
    controller.control.destroy();
  });

  it("opens again with the network down: the cached message is shown and the events are sent when the network is back", async () => {
    const first = boot(server);
    await first.controller.start();
    await ready();
    first.controller.dismissCurrent();
    await until(() => document.querySelector("[data-espresso-inapp]") === null);
    first.controller.control.destroy();
    server.posts.length = 0;
    server.recorded.clear();

    server.down = true;
    const second = boot(server, first.idb);
    await second.controller.start();
    const f = await ready();
    expect(f.srcdoc).toContain("Welcome");
    second.controller.dismissCurrent();
    await until(() => document.querySelector("[data-espresso-inapp]") === null);
    expect(server.posts).toHaveLength(0);
    server.down = false;
    window.dispatchEvent(new Event("online"));
    await until(() => server.posts.length >= 1);
    expect(server.posts[0].types).toContain("impression");
    second.controller.control.destroy();
  });
});
