// What the service worker does with each field of a push: the ones a browser can show go to
// showNotification as options, and the ones it cannot show (sound, channel, thread, subtitle)
// are ignored without an error and without a missing notification.
//
// feature: delivery.payload-rendering

import * as fs from "fs";
import * as path from "path";
import * as ts from "typescript";

type Listener = (event: any) => void;

const ORIGIN = "https://shop.example";
const API_URL = "https://api.espressonotify.com";

function loadWorker(extra: Record<string, unknown> = {}) {
  const listeners: Record<string, Listener> = {};
  const fakeSelf: Record<string, any> = {
    ...extra,
    location: { origin: ORIGIN, hostname: "shop.example" },
    addEventListener: (type: string, listener: Listener) => {
      listeners[type] = listener;
    },
    registration: {
      showNotification: jest.fn().mockResolvedValue(undefined),
      pushManager: { getSubscription: jest.fn().mockResolvedValue(null) },
    },
    clients: { matchAll: jest.fn().mockResolvedValue([]), openWindow: jest.fn().mockResolvedValue(null) },
  };
  const raw = fs.readFileSync(path.join(__dirname, "..", "src", "sw.ts"), "utf8").replace("__ESPRESSO_API_URL__", API_URL);
  const code = ts.transpileModule(raw, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2017 } }).outputText;
  new Function("self", code)(fakeSelf);
  return { self: fakeSelf, listeners };
}

/** Pushes `data` and returns [title, options] of the one notification the worker showed. */
async function show(data: unknown, extra: Record<string, unknown> = {}): Promise<[string, Record<string, any>]> {
  const { self, listeners } = loadWorker(extra);
  const event = { data: { json: () => data }, waitUntil: jest.fn() };
  listeners.push(event);
  await event.waitUntil.mock.calls[0][0];
  expect(self.registration.showNotification).toHaveBeenCalledTimes(1);
  return self.registration.showNotification.mock.calls[0];
}

afterEach(() => {
  delete (globalThis as any).self;
});

describe("fields the browser can show", () => {
  it("title and body become the title and the body option", async () => {
    const [title, options] = await show({ title: "Order shipped", body: "Arrives Friday" });

    expect(title).toBe("Order shipped");
    expect(options.body).toBe("Arrives Friday");
  });

  it("image becomes the image option, and no image leaves the option out", async () => {
    const [, withImage] = await show({ title: "t", image: "https://cdn.example/a.png" });
    const [, without] = await show({ title: "t" });

    expect(withImage.image).toBe("https://cdn.example/a.png");
    expect("image" in without).toBe(false);
  });

  it("icon becomes the icon option, with the site icon when the push has none", async () => {
    const [, withIcon] = await show({ title: "t", icon: "https://cdn.example/i.png" });
    const [, without] = await show({ title: "t" });

    expect(withIcon.icon).toBe("https://cdn.example/i.png");
    expect(without.icon).toBe("/favicon.ico");
  });

  it("badge becomes the badge option when it is a link the worker accepts", async () => {
    const [, ok] = await show({ title: "t", badge: "https://cdn.example/b.png" });
    const [, sameOrigin] = await show({ title: "t", badge: "/b.png" });
    const [, refused] = await show({ title: "t", badge: "javascript:alert(1)" });

    expect(ok.badge).toBe("https://cdn.example/b.png");
    expect(sameOrigin.badge).toBe(`${ORIGIN}/b.png`);
    expect("badge" in refused).toBe(false);
  });

  it("tag is the collapse key: it becomes the tag option and the notification alerts again", async () => {
    const [, options] = await show({ title: "t", tag: "order-42" });

    expect(options.tag).toBe("order-42");
    expect(options.renotify).toBe(true);
  });

  it("a tag the worker does not accept is left out, and so is renotify", async () => {
    const [, options] = await show({ title: "t", tag: "has space" });

    expect("tag" in options).toBe(false);
    expect("renotify" in options).toBe(false);
  });

  it("actions become buttons, at most 3 and at most what the browser allows", async () => {
    const actions = ["a", "b", "c", "d"].map((id) => ({ action: id, title: `Button ${id}` }));

    const [, many] = await show({ title: "t", actions });
    const [, limited] = await show({ title: "t", actions }, { Notification: { maxActions: 2 } });

    expect(many.actions).toEqual(actions.slice(0, 3));
    expect(limited.actions).toEqual(actions.slice(0, 2));
  });

  it("the url of the push and the url of each button are kept for the click", async () => {
    const [, options] = await show({
      title: "t",
      url: "https://shop.example/order",
      notificationId: 9,
      actions: [{ action: "track", title: "Track", url: "https://shop.example/track" }],
    });

    expect(options.data).toEqual({
      url: "https://shop.example/order",
      notificationId: 9,
      category: undefined,
      actions: { track: "https://shop.example/track" },
    });
  });
});

describe("fields the browser cannot show", () => {
  const unsupported = {
    sound: "chime.wav",
    channel_id: "orders",
    channelId: "orders",
    thread_id: "thread-1",
    threadId: "thread-1",
    subtitle: "Order 42",
    priority: "high",
    ttl: 60,
    collapse_key: "k",
  };

  it("ignores them without an error: the notification shows and none of them reaches the options", async () => {
    const [title, options] = await show({ title: "Order shipped", body: "Arrives Friday", ...unsupported });

    expect(title).toBe("Order shipped");
    expect(options.body).toBe("Arrives Friday");
    for (const key of ["sound", "silent", "channel_id", "channelId", "thread_id", "threadId", "subtitle", "priority", "ttl", "collapse_key"]) {
      expect(options).not.toHaveProperty(key);
    }
    expect(JSON.stringify(options)).not.toContain("chime.wav");
  });

  it("a push made only of them still shows the generic notification", async () => {
    const [title, options] = await show({ ...unsupported });

    expect(typeof title).toBe("string");
    expect(options.body).toBe("");
  });
});
