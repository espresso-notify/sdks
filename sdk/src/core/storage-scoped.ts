import type { StorageAdapter } from './storage'

/** The storage of one person of one project: fixed names under a prefix, wiped together on a change of user or on logout (INB-19.4). */
export interface ScopedStorage extends StorageAdapter {
  clear(): Promise<void>
}

/** The prefix of the keys of one person: derived from the project and the user, never from a token (INB-19.3). */
export function storageScope(namespace: string, projectKey: string, userId: string): string {
  return namespace + ':' + encodeURIComponent(projectKey) + ':' + encodeURIComponent(userId) + ':'
}

export function scopeStorage(inner: StorageAdapter, prefix: string, names: readonly string[]): ScopedStorage {
  // After a clear the scope is closed for good: a write still in flight from the person who left must not bring a key back.
  let closed = false
  const allowed = (key: string): boolean => !closed && names.indexOf(key) >= 0
  return {
    get: async (key) => (allowed(key) ? inner.get(prefix + key) : null),
    set: async (key, value) => {
      if (allowed(key)) await inner.set(prefix + key, value)
    },
    remove: async (key) => {
      if (allowed(key)) await inner.remove(prefix + key)
    },
    clear: async () => {
      closed = true
      for (const name of names) await inner.remove(prefix + name)
    },
  }
}

/** Hooks that run when the person goes away (logout, another user). One that throws never stops the others. */
export interface Cleanup {
  add(hook: () => void | Promise<void>): void
  run(): Promise<void>
}

export function createCleanup(): Cleanup {
  let hooks: Array<() => void | Promise<void>> = []
  return {
    add: (hook) => void hooks.push(hook),
    async run() {
      const now = hooks
      hooks = []
      for (const hook of now) {
        try {
          await hook()
        } catch {
          /* the others still run */
        }
      }
    },
  }
}
