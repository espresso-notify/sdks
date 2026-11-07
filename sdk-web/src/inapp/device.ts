import { sha256Hex } from "../core/sha256";

/**
 * The in-app identity of this browser (IAM-19.9): the id the SDK made for the install and the secret the API issued once, at the first
 * registration of that id. The id is public in the sense that it travels in `X-Device-Id`; the secret proves that the caller is the browser that
 * registered, so the messages sent to this device alone reach only it. The API keeps the hash of the secret, never the secret.
 *
 * Both live in the `localStorage` of the page, under a key named by the project: a script of the site can read it, as it can read every other
 * storage of the page, and for that reason the secret is sent only in a header to the API, never in a URL, a log, a body, an error or the
 * registration record. A storage that cannot be used (a private window, a full disk) only means the browser has a new identity at each page load.
 *
 * Loss: an id whose secret is gone cannot be recovered (the API issues a secret once). The browser then takes a new id, so it never claims the
 * messages the old id held, and registers again with it.
 */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface DeviceCredential {
  id(): string;
  secret(): string | undefined;
  /** True while this browser holds no secret: its next registration must be sent, whatever the ledger of the SDK remembers. */
  needsSecret(): boolean;
  /**
   * Reads what a registration answered. Returns `true` when the browser must register once more because the id it just sent is not usable (the API
   * knows it, but this browser has no secret for it): a new id was made.
   */
  adopt(answer: { in_app_device_id?: unknown; in_app_device_secret?: unknown } | null | undefined): boolean;
  /** The device was erased (`forgetDevice`, `unsubscribe`): the next registration is a new device. */
  reset(): void;
}

interface Stored {
  id: string;
  secret?: string;
}

function newId(random: () => number): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const r = Math.floor(random() * 16);
    return (ch === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export function createDeviceCredential(options: { projectKey: string; storage: StorageLike | null; random?: () => number }): DeviceCredential {
  const key = `espresso-notify:inapp-device:${sha256Hex(options.projectKey).slice(0, 12)}`;
  const random = options.random || Math.random;
  let state: Stored | null = null;
  let rebound = false;

  function save(next: Stored): void {
    state = next;
    try {
      options.storage?.setItem(key, JSON.stringify(next));
    } catch {
      /* kept in memory for this page */
    }
  }

  function load(): Stored {
    if (state) return state;
    try {
      const raw = options.storage?.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<Stored>;
        if (parsed && typeof parsed.id === "string" && parsed.id) {
          state = { id: parsed.id, secret: typeof parsed.secret === "string" && parsed.secret ? parsed.secret : undefined };
          return state;
        }
      }
    } catch {
      /* damaged or unreadable: a new identity */
    }
    save({ id: newId(random) });
    return state as unknown as Stored;
  }

  return {
    id: () => load().id,
    secret: () => load().secret,
    needsSecret: () => !load().secret,
    adopt(answer) {
      if (!answer || typeof answer !== "object") return false;
      const current = load();
      const secret = answer.in_app_device_secret;
      if (typeof secret === "string" && secret) {
        save({ id: current.id, secret });
        return false;
      }
      // The API knows this id and issued its secret before, but this browser has none: it can never prove it is that device.
      if (typeof answer.in_app_device_id === "string" && answer.in_app_device_id && !current.secret && !rebound) {
        rebound = true;
        save({ id: newId(random) });
        return true;
      }
      return false;
    },
    reset() {
      state = null;
      rebound = false;
      try {
        options.storage?.removeItem(key);
      } catch {
        /* nothing to remove */
      }
    },
  };
}
