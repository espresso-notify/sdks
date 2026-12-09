/**
 * @jest-environment jsdom
 */
// feature: inbox.api
//
// The code that erases the stored inbox loads with the call (src/inbox-erase.ts). When it does not load (offline, a new release took the file away)
// the erase still happens, by the same rule.
import { WebPushClient } from "../src/index";
import { FakeBrowser, installFakeBrowser } from "../test-support/fakeBrowser";
import { fakeIndexedDB } from "../test-support/fakeIndexedDB";
import { FakeStorage, fakeStorage, installStorage } from "../test-support/fakeStorage";
import { seed, stored } from "../test-support/storedInbox";

jest.mock("../src/inbox-erase", () => {
  throw new Error("ChunkLoadError: Loading chunk inbox-erase failed.");
});

let browser: FakeBrowser;
let local: FakeStorage;
let restore: Array<() => void>;
let deviceStatus: number;

beforeEach(() => {
  if (typeof (globalThis as any).structuredClone !== "function") (globalThis as any).structuredClone = (value: unknown) => JSON.parse(JSON.stringify(value));
  browser = installFakeBrowser({ subscribed: true });
  (globalThis as any).indexedDB = fakeIndexedDB();
  local = fakeStorage();
  restore = [installStorage("localStorage", local), installStorage("sessionStorage", fakeStorage())];
  for (const level of ["log", "warn", "error", "debug", "info"] as const) jest.spyOn(console, level).mockImplementation(() => undefined);
  deviceStatus = 200;
  global.fetch = (async (url: string) => {
    const status = String(url).includes("/v1/web-push/device") ? deviceStatus : 200;
    return { ok: status < 300, status, json: async () => ({}), text: async () => "{}", headers: { get: () => null } };
  }) as unknown as typeof fetch;
});

afterEach(() => {
  restore.forEach((undo) => undo());
  browser.uninstall();
  delete (globalThis as any).indexedDB;
  jest.restoreAllMocks();
});

const client = () => new WebPushClient({ projectId: "pk_live_test", inApp: { autoStart: false } });
const noSubscription = () => {
  browser.uninstall();
  browser = installFakeBrowser({ subscribed: false });
};

describe("the stored inbox when the code that erases it does not load", () => {
  it("unsubscribe() erases everyone's copy and leaves another project alone", async () => {
    seed(local, ["user-a", "user-b"]);
    seed(local, ["user-a"], "pk_live_other");
    await client().unsubscribe();
    expect(stored(local)).toEqual([]);
    expect(local.getItem("espresso:inbox:v1:pk_live_test:users")).toBeNull();
    expect(stored(local, "pk_live_other")).toEqual(["user-a"]);
  });

  it("identify() of another user leaves only the copy of that user", async () => {
    seed(local, ["user-a", "user-b"]);
    await client().identify("user-b");
    expect(stored(local)).toEqual(["user-b"]);
  });

  it("forgetDevice() erases the copy, also in a browser with no subscription", async () => {
    seed(local, ["user-a"]);
    await client().forgetDevice();
    expect(stored(local)).toEqual([]);
    seed(local, ["user-a"]);
    noSubscription();
    await expect(client().forgetDevice()).rejects.toMatchObject({ code: "no_subscription" });
    expect(stored(local)).toEqual([]);
  });

  it("a forgetDevice() the API refused keeps the copy", async () => {
    seed(local, ["user-a"]);
    deviceStatus = 500;
    await expect(client().forgetDevice()).rejects.toMatchObject({ status: 500 });
    expect(stored(local)).toEqual(["user-a"]);
  });

  it("a storage that cannot be erased keeps the result of the call", async () => {
    local.setItem("espresso:inbox:v1:pk_live_test:users", "not json");
    await expect(client().unsubscribe()).resolves.toBeUndefined();
  });
});
