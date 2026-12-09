// `push.inbox`. A page carries only this file until the inbox is used; src/inbox-impl.ts and the core load at the first call.
import type { InboxClient, InboxSnapshot } from "./core/inbox";

/** What you read and call on `push.inbox`: the inbox client of the core, without the two calls the SDK makes for you (`setUser`, `destroy`). */
export type InboxApi = Omit<InboxClient, "setUser" | "destroy">;

export type {
  InboxBulkFilter,
  InboxConfig,
  InboxCount,
  InboxCounts,
  InboxFeedState,
  InboxFeedStatus,
  InboxFilter,
  InboxMessage,
  InboxNamedFilter,
  InboxSeverity,
  InboxSnapshot,
  InboxState,
  InboxSummary,
} from "./core/inbox";

export interface ClientView {
  projectId: string;
  identifiedExternalId: string | undefined;
  identityTokens: { tokenOf(id: string | undefined): string | undefined; renewFor(id: string): Promise<string | null>; provider: unknown };
}

export interface WebInboxOptions {
  client: ClientView;
  apiUrl: string;
  version: string;
  win?: Window;
}

export interface WebInbox {
  api: InboxApi;
  userChanged(): void;
}

const EMPTY: InboxSnapshot = { feeds: {}, unseen: 0, unread: 0, badge: 0, capped: false, counts: {}, status: "idle", error: null };
const CALLS = "refresh loadMore summary counts markSeen markRead markUnread archive unarchive remove click markAllSeen markAllRead archiveRead archiveAll removeAll getConfig hint".split(" ");
type Patched = { prototype: { identify(...a: unknown[]): Promise<void>; forgetDevice(...a: unknown[]): Promise<void>; unsubscribe(...a: unknown[]): Promise<void> } };

/** Adds `inbox` to the page client, and tells it when `identify`, `forgetDevice` and `unsubscribe` (every call that changes the identified user) change the user. */
export function attachInbox(client: Patched, env: { apiUrl: string; version: string }): void {
  const made = new WeakMap<object, WebInbox>();
  Object.defineProperty(client.prototype, "inbox", {
    configurable: true,
    get(this: object): InboxApi {
      return (made.get(this) || (made.set(this, facade({ client: this as ClientView, ...env })), made.get(this)!)).api;
    },
  });
  for (const name of ["identify", "forgetDevice", "unsubscribe"] as const) {
    const original = client.prototype[name];
    client.prototype[name] = async function (this: object, ...args: unknown[]): Promise<void> {
      let failure: unknown;
      try {
        return await original.apply(this, args);
      } catch (error) {
        throw (failure = error);
      } finally {
        const inbox = made.get(this);
        if (inbox) inbox.userChanged();
        // Then what the inbox stored for anyone else goes: `unsubscribe` and `forgetDevice` leave nobody's copy, `identify` the one of the user it
        // was asked for and of the user the page is left with. A `forgetDevice` the API refused erases nothing, so it can be repeated; a browser
        // with no subscription has only this to erase. Code that does not load changes none of it, and the call keeps its own result.
        if (name !== "forgetDevice" || !failure || (failure as { code?: unknown }).code === "no_subscription") {
          const { projectId, identifiedExternalId } = this as ClientView;
          const keep = name === "identify" ? [args[0] as string, identifiedExternalId] : [];
          await import("./inbox-erase").then((m) => m.eraseKept(projectId, keep), () => eraseHere(projectId, keep)).catch(() => undefined);
        }
      }
    };
  }
}

// The erase of src/core/inbox/erase.ts when the code that carries it did not load, straight on `localStorage`: the list of the people of the project
// with a copy, and the two entries of each.
function eraseHere(projectId: string, keep: unknown[]): void {
  const prefix = "espresso:inbox:v1:" + encodeURIComponent(projectId) + ":";
  const local = window.localStorage;
  const users: string[] = JSON.parse(local.getItem(prefix + "users") || "[]");
  const stay = users.filter((user) => keep.indexOf(user) >= 0);
  for (const user of users) if (stay.indexOf(user) < 0) for (const name of ["cache", "queue"]) local.removeItem(prefix + encodeURIComponent(user) + ":" + name);
  if (stay.length) local.setItem(prefix + "users", JSON.stringify(stay));
  else local.removeItem(prefix + "users");
}

function facade(options: WebInboxOptions): WebInbox {
  let impl: WebInbox | null = null;
  let loading: Promise<WebInbox> | null = null;
  const load = (): Promise<WebInbox> =>
    loading ||
    (loading = import("./inbox-impl").then(
      (m) => (impl = m.createInboxImpl(options)),
      (error) => {
        loading = null;
        throw error;
      },
    ));
  const api: Record<string, unknown> = {
    subscribe(listener: () => void) {
      let off: (() => void) | null | undefined;
      load().then((i) => {
        if (off === undefined) {
          off = i.api.subscribe(listener);
          listener();
        }
      }, () => undefined);
      return () => {
        if (off) off();
        off = null;
      };
    },
    getSnapshot: () => (impl ? impl.api.getSnapshot() : EMPTY),
  };
  for (const name of CALLS) api[name] = (...args: unknown[]) => load().then((i) => (i.api as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>)[name](...args));
  return { api: api as unknown as InboxApi, userChanged: () => impl && impl.userChanged() };
}
