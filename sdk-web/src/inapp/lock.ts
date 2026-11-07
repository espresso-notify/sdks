import type { Ports } from "../core/ports";
import type { StorageLike } from "./device";

/**
 * One message at a time across the tabs of a browser (IAM-13, 10 seconds). The scheduler asks for the lock when it is about to show a message and
 * releases it when the message ends; the lock itself expires after `ttlMs`, so a tab that was closed or crashed frees it, and this adapter renews it while
 * the message is on the screen. The record lives in `localStorage`, shared by the tabs of the origin; a browser without it gives every tab its own lock.
 */
export interface TabLock {
  acquire(ttlMs: number): boolean;
  release(): void;
}

interface Record_ {
  owner: string;
  until: number;
}

export function createTabLock(options: { key: string; storage: StorageLike | null; ports: Ports }): TabLock {
  const { ports, storage } = options;
  const owner = ports.uuid();
  let renewal: unknown = null;
  let held = false;

  function read(): Record_ | null {
    try {
      const raw = storage?.getItem(options.key);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Record_;
      return parsed && typeof parsed.owner === "string" && typeof parsed.until === "number" ? parsed : null;
    } catch {
      return null;
    }
  }

  function write(ttlMs: number): boolean {
    if (!storage) return true;
    try {
      storage.setItem(options.key, JSON.stringify({ owner, until: ports.now() + ttlMs }));
      // Two tabs may write at the same moment: the one whose record is still there after the write holds the lock.
      return read()?.owner === owner;
    } catch {
      return true;
    }
  }

  function stopRenewal(): void {
    if (renewal !== null) ports.clearTimer(renewal);
    renewal = null;
  }

  return {
    acquire(ttlMs) {
      const current = read();
      if (current && current.owner !== owner && current.until > ports.now()) return false;
      if (!write(ttlMs)) return false;
      held = true;
      stopRenewal();
      const again = (): void => {
        if (!held) return;
        write(ttlMs);
        renewal = ports.setTimer(again, Math.max(1000, Math.floor(ttlMs / 2)));
      };
      renewal = ports.setTimer(again, Math.max(1000, Math.floor(ttlMs / 2)));
      return true;
    },
    release() {
      held = false;
      stopRenewal();
      try {
        if (read()?.owner === owner) storage?.removeItem(options.key);
      } catch {
        /* the record expires by itself */
      }
    },
  };
}
