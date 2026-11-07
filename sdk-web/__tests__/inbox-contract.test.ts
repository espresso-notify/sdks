/**
 * @jest-environment jsdom
 */
// feature: inbox.api
//
// The shared inbox scenario (sdk-core/__tests__/contract-fixture.ts) on the web client: a fake server written from the contract, which also records what a
// request does that the contract does not allow. The same cases run on the React Native client.
import { WebPushClient } from "../src/index";
import { defineInboxScenario } from "../../sdk-core/__tests__/contract-fixture";
import { installFakeBrowser } from "../test-support/fakeBrowser";
import { fakeIndexedDB } from "../test-support/fakeIndexedDB";
import { fakeStorage, installStorage } from "../test-support/fakeStorage";

defineInboxScenario("the web SDK", {
  async start(server, provider) {
    if (typeof (globalThis as any).structuredClone !== "function") (globalThis as any).structuredClone = (value: unknown) => JSON.parse(JSON.stringify(value));
    const browser = installFakeBrowser({ subscribed: true });
    (globalThis as any).indexedDB = fakeIndexedDB();
    const restore = [installStorage("localStorage", fakeStorage()), installStorage("sessionStorage", fakeStorage())];
    jest.spyOn(Math, "random").mockReturnValue(0);
    for (const level of ["log", "warn", "error", "debug", "info"] as const) jest.spyOn(console, level).mockImplementation(() => undefined);
    global.fetch = (async (url: string, init: { method?: string; headers?: Record<string, string>; body?: string } = {}) => {
      const [path, query = ""] = String(url).replace(/^.*?(?=\/v1\/)/, "").split("?");
      const params: Record<string, string> = {};
      for (const pair of query.split("&").filter(Boolean)) {
        const [k, v = ""] = pair.split("=");
        params[decodeURIComponent(k)] = decodeURIComponent(v);
      }
      const call = { method: init.method ?? "GET", url: String(url), path, query: params, headers: { ...(init.headers ?? {}) }, body: init.body ? JSON.parse(init.body) : undefined };
      const reply = path.startsWith("/v1/inbox/") ? server.handler(call) : (path === "/v1/web-push/vapid-key" ? { status: 200, body: { vapid_public_key: "BNabc123" } } : { status: 200, body: {} });
      const headers = (reply.headers || {}) as Record<string, string>;
      const text = reply.body === undefined ? "" : JSON.stringify(reply.body);
      return { ok: reply.status >= 200 && reply.status < 300, status: reply.status, headers: { get: (name: string) => headers[name] ?? null }, text: async () => text, json: async () => (text ? JSON.parse(text) : {}) };
    }) as unknown as typeof fetch;

    const client = new WebPushClient({ projectId: "pk_live_contract", inApp: { autoStart: false }, identityTokenProvider: provider });
    await client.subscribe();
    return {
      inbox: client.inbox as any,
      signIn: (user) => client.identify(user),
      signOut: () => client.forgetDevice(),
      stop() {
        restore.forEach((undo) => undo());
        browser.uninstall();
        delete (globalThis as any).indexedDB;
        jest.restoreAllMocks();
      },
    };
  },
});
