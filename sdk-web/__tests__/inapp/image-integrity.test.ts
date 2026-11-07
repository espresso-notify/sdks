/**
 * @jest-environment jsdom
 */
// feature: inapp.bundle-sync
//
// Image integrity on the web (security review 2026-11-04): the real engine, the real host and a fake CDN. An image is shown only when the sha256 of the
// bytes the page downloaded is the one in the name of its address. The hash is computed in the page by the core; a wrong, unnamed or tampered image
// leaves the message unshown.
import { createDeviceCredential } from "../../src/inapp/device";
import { createWebInApp } from "../../src/inapp";
import { sha256Hex, sha256HexOfBytes } from "../../src/core/sha256";
import { fakeIndexedDB } from "../../test-support/fakeIndexedDB";
import { fakeStorage } from "../../test-support/fakeStorage";
import { fromFrame } from "../helpers/inapp";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(cond: () => boolean, ms = 3000): Promise<void> {
  const end = Date.now() + ms;
  while (!cond() && Date.now() < end) await sleep(5);
  if (!cond()) throw new Error("condition not reached");
}

const GOOD = new Uint8Array([137, 80, 78, 71, 1, 2, 3, 4]);
const TAMPERED = new Uint8Array([137, 80, 78, 71, 9, 9, 9, 9]);
const NAMED = `https://cdn.example.test/${sha256HexOfBytes(GOOD)}.png`;
const UNNAMED = "https://cdn.example.test/logo.png";

const DOC = { schema: 1, format: "modal", dismiss: { mode: "dismissible", backdrop: true }, blocks: [{ id: "t1", type: "title", text: "Welcome" }, { id: "i1", type: "image", asset_id: "7", alt: "Logo" }], data: {} };
const TEXT = JSON.stringify(DOC);
const HASH = sha256Hex(TEXT);
const item = (image: string) => ({ id: "22222222-2222-4222-8222-222222222222", version: 1, content_hash: HASH, content_url: `https://cdn.example.test/${HASH}.json`, asset_urls: [image], assets: { "7": image }, kit: {}, triggers: [{ type: "session_start" }], targeting: {}, controls: { frequency: { mode: "every_trigger" } }, priority: "normal", variant: "", control: false, state: null, conversion: null });

function reply(status: number, body: unknown, headers: Record<string, string> = {}, bytes?: Uint8Array) {
  const text = typeof body === "string" ? body : JSON.stringify(body ?? {});
  return { ok: status >= 200 && status < 300, status, json: async () => body, text: async () => text, arrayBuffer: async () => (bytes ? bytes.slice().buffer : new Uint8Array(Array.from(text).map((c) => c.charCodeAt(0))).buffer), headers: { get: (name: string) => headers[name] ?? (name.toLowerCase() === "content-type" ? "application/json" : null) } };
}

function boot(image: string, served: Uint8Array) {
  (globalThis as any).indexedDB = fakeIndexedDB();
  document.body.innerHTML = "";
  global.fetch = jest.fn(async (url: string) => {
    if (String(url).endsWith(".json")) return reply(200, TEXT);
    if (String(url).startsWith("https://cdn.example.test/")) return reply(200, "", { "Content-Type": "image/png" }, served);
    const path = String(url).replace(/^.*?(?=\/v1\/)/, "").split("?")[0];
    if (path === "/v1/in-app/bundle") return reply(200, { version: "v1", server_time: new Date().toISOString(), settings: { paused: false, min_interval_seconds: 0, daily_cap: null }, campaigns: [item(image)], grants: [] }, { ETag: 'W/"v1"' });
    return reply(202, { accepted: [], duplicates: [], rejected: [] });
  }) as unknown as typeof fetch;
  const credential = createDeviceCredential({ projectKey: "pk_live_img", storage: fakeStorage() });
  const controller = createWebInApp({ projectKey: "pk_live_img", apiUrl: "https://api.example.test", headers: () => ({ Authorization: "Bearer pk_live_img" }), credential, tokenSource: { get: async () => null }, externalId: () => undefined, permission: () => "default", requestPermission: async () => "granted", setAttribute: async () => undefined, win: window, local: fakeStorage() });
  const errors: string[] = [];
  controller.on("error", (e: { code: string }) => errors.push(e.code));
  return { controller, errors };
}

const frame = () => document.querySelector("[data-espresso-inapp] iframe") as HTMLIFrameElement | null;

beforeEach(() => {
  if (typeof (globalThis as any).structuredClone !== "function") (globalThis as any).structuredClone = (value: unknown) => JSON.parse(JSON.stringify(value));
});
afterEach(() => {
  delete (globalThis as any).indexedDB;
  jest.restoreAllMocks();
});

describe("the web SDK checks the bytes of an image against its name", () => {
  it("shows the message with the image when the downloaded bytes hash to the name", async () => {
    const { controller, errors } = boot(NAMED, GOOD);
    await controller.start();
    await until(() => frame() !== null);
    const f = frame() as HTMLIFrameElement;
    window.dispatchEvent(fromFrame(f, { t: "ready" }));
    expect(f.srcdoc).toContain("data:image/png;base64,");
    expect(errors).toEqual([]);
    controller.control.destroy();
  });

  it("does not show the message when the bytes are not the ones the name promises", async () => {
    const { controller, errors } = boot(NAMED, TAMPERED);
    await controller.start();
    await until(() => errors.length > 0);
    await sleep(40);
    expect(errors[0]).toBe("hash_mismatch");
    expect(frame()).toBeNull();
    controller.control.destroy();
  });

  it("does not show the message when the address carries no sha256, even if the bytes are fine", async () => {
    const { controller, errors } = boot(UNNAMED, GOOD);
    await controller.start();
    await until(() => errors.length > 0);
    await sleep(40);
    expect(errors[0]).toBe("hash_missing");
    expect(frame()).toBeNull();
    controller.control.destroy();
  });
});
