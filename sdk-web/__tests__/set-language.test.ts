/**
 * @jest-environment node
 *
 * feature: metadata.override-locale
 *
 * i18n-11-languages T45 (I18N-50, C-27): `setLanguage` of the Web SDK follows the React Native and iOS one. It keeps the choice of the page and,
 * for a browser this client already subscribed, sends it at once as `language` of a new call to the subscription route, keeping the identity:
 * the call carries no user, name or token, so the user `identify` linked stays and a user the client no longer holds is never named again.
 * Before the subscription the choice goes with it; `null` forgets it (the next call carries none); after `unsubscribe` and `forgetDevice` no
 * call is made until the page subscribes again.
 */
import { WebPushClient } from "../src/index";
import { FakeBrowser, fakeFetch, installFakeBrowser } from "../test-support/fakeBrowser";
import { fakeIndexedDB } from "../test-support/fakeIndexedDB";
import { fakeStorage, installStorage } from "../test-support/fakeStorage";

const SUBSCRIBE = "POST /v1/web-push/subscribe";
const PROJECT = "pk_live_test";
let browser: FakeBrowser;
let restores: Array<() => void>;
let fetchMock: jest.Mock;
let languageBefore: PropertyDescriptor | undefined;

beforeEach(() => {
  languageBefore = Object.getOwnPropertyDescriptor(global.navigator, "language");
  Object.defineProperty(global.navigator, "language", { value: "en-US", configurable: true, writable: true });
  browser = installFakeBrowser();
  (globalThis as any).indexedDB = fakeIndexedDB();
  restores = [installStorage("localStorage", fakeStorage()), installStorage("sessionStorage", fakeStorage())];
  fetchMock = fakeFetch({ [SUBSCRIBE]: { status: 200 }, "DELETE /v1/web-push/subscribe": { status: 200 }, "DELETE /v1/web-push/device": { status: 204 } });
  global.fetch = fetchMock as unknown as typeof fetch;
});

afterEach(() => {
  restores.forEach((undo) => undo());
  browser.uninstall();
  delete (globalThis as any).indexedDB;
  if (languageBefore) Object.defineProperty(global.navigator, "language", languageBefore);
  else delete (global.navigator as unknown as Record<string, unknown>).language;
});

const posts = () => fetchMock.mock.calls.filter(([url, init]) => `${init?.method ?? "GET"} ${String(url).replace(/^.*?(?=\/v1\/)/, "")}` === SUBSCRIBE).map(([, init]) => JSON.parse(init.body));
const client = () => new WebPushClient({ projectId: PROJECT });

describe("setLanguage", () => {
  it("a browser already subscribed sends the choice at once, as language, next to the language of the browser", async () => {
    const push = client();
    await push.subscribe();
    const before = posts().length;

    await push.setLanguage("pt-BR");

    const sent = posts().slice(before);
    expect(sent).toHaveLength(1);
    expect(sent[0].language).toBe("pt-BR");
    expect(sent[0].locale).toBe("en-US");
    expect(sent[0]).toHaveProperty("endpoint");
  });

  it("before the subscription it only keeps the choice, and the subscription carries it", async () => {
    const push = client();
    await push.setLanguage("es");
    expect(posts()).toHaveLength(0);

    await push.subscribe();

    expect(posts()).toHaveLength(1);
    expect(posts()[0].language).toBe("es");
  });

  it("the choice never fills from the language of the browser: without setLanguage no call carries language", async () => {
    const push = client();
    await push.subscribe();
    await push.identify("user-1");
    await push.updateMetadata({ plan: "pro" });
    for (const body of posts()) expect(body).not.toHaveProperty("language");
  });

  it("the same choice twice sends one call, and a new choice sends another", async () => {
    const push = client();
    await push.subscribe();
    const before = posts().length;
    await push.setLanguage("pt-BR");
    await push.setLanguage("pt-BR");
    await push.setLanguage("es");
    expect(posts().slice(before).map((body) => body.language)).toEqual(["pt-BR", "es"]);
  });

  it("every call after the choice carries it: identify and updateMetadata too", async () => {
    const push = client();
    await push.subscribe();
    await push.setLanguage("fr");
    const before = posts().length;

    await push.identify("user-1", { name: "Ana" });
    await push.updateMetadata({ plan: "pro" });

    for (const body of posts().slice(before)) expect(body.language).toBe("fr");
  });

  it("null forgets the choice: no call is made at once and the next calls carry no language", async () => {
    const push = client();
    await push.subscribe();
    await push.setLanguage("pt-BR");
    const before = posts().length;

    await push.setLanguage(null);
    expect(posts()).toHaveLength(before);
    await push.updateMetadata({ plan: "pro" });

    expect(posts().slice(before)).toHaveLength(1);
    expect(posts()[before]).not.toHaveProperty("language");
    expect(posts()[before].locale).toBe("en-US");
  });

  it("an empty text forgets the choice like null, and a tag with an underscore is read with a hyphen", async () => {
    const push = client();
    await push.subscribe();
    await push.setLanguage(" pt_BR ");
    expect(posts().at(-1).language).toBe("pt-BR");
    await push.setLanguage("");
    await push.updateMetadata({});
    expect(posts().at(-1)).not.toHaveProperty("language");
  });

  it("a value that is not a language tag is a mistake of the page: it throws and changes nothing", async () => {
    const push = client();
    await push.subscribe();
    const before = posts().length;
    for (const bad of ["not a tag", "x".repeat(20), "1", 7 as any, {} as any]) await expect(push.setLanguage(bad)).rejects.toThrow(/language/i);
    expect(posts()).toHaveLength(before);
  });
});

describe("setLanguage and the identity of the browser", () => {
  it("after identify it sends no user, name or token: the user the browser was linked to stays", async () => {
    const push = client();
    await push.subscribe();
    await push.identify("user-a", { name: "Alice", identityToken: "jwt-of-a" });
    const before = posts().length;

    await push.setLanguage("pt-BR");

    const sent = posts().slice(before);
    expect(sent).toHaveLength(1);
    for (const field of ["external_id", "name", "identity_token", "user_id"]) expect(sent[0]).not.toHaveProperty(field);
    expect(JSON.stringify(sent[0])).not.toMatch(/user-a|Alice|jwt-of-a/);
  });

  it("after identify as another user it never names the previous one", async () => {
    const push = client();
    await push.subscribe();
    await push.identify("user-a", { name: "Alice", identityToken: "jwt-of-a" });
    await push.identify("user-b", { name: "Bruno", identityToken: "jwt-of-b" });
    const before = posts().length;

    await push.setLanguage("es");

    const sent = posts().slice(before);
    expect(sent).toHaveLength(1);
    expect(JSON.stringify(sent[0])).not.toMatch(/user-a|Alice|jwt-of-a|user-b|Bruno|jwt-of-b/);
  });

  it("after identify without a name it does not call the user anything", async () => {
    const push = client();
    await push.subscribe();
    await push.identify("user-a", { name: "Alice" });
    await push.identify("user-a");
    const before = posts().length;

    await push.setLanguage("es");

    expect(JSON.stringify(posts().slice(before))).not.toContain("Alice");
  });

  it("after unsubscribe it keeps the choice and sends nothing", async () => {
    const push = client();
    await push.subscribe();
    await push.identify("user-a", { name: "Alice" });
    await push.unsubscribe();
    fetchMock.mockClear();

    await push.setLanguage("pt-BR");

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("after forgetDevice it sends nothing that carries the previous user", async () => {
    const push = client();
    await push.subscribe();
    await push.identify("user-a", { name: "Alice", identityToken: "jwt-of-a" });
    await push.forgetDevice();
    fetchMock.mockClear();

    await push.setLanguage("es");

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("a page that sets the language before it subscribes again sends it with the new subscription", async () => {
    const push = client();
    await push.subscribe();
    await push.forgetDevice();
    await push.setLanguage("ja");
    const before = posts().length;

    await push.subscribe();

    expect(posts().slice(before).at(-1)?.language).toBe("ja");
  });
});
