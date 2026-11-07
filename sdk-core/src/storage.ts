/**
 * Storage by injection: the host gives the core an adapter over `localStorage`, IndexedDB, `AsyncStorage` or memory. Values are strings
 * (JSON the core encodes). A storage that throws (quota, private window, blocked) never reaches the app: the core falls back to memory.
 */
export interface StorageAdapter {
  get(key: string): Promise<string | null>
  set(key: string, value: string): Promise<void>
  remove(key: string): Promise<void>
}

export function createMemoryStorage(): StorageAdapter {
  const map = new Map<string, string>()
  return {
    async get(key) {
      return map.has(key) ? (map.get(key) as string) : null
    },
    async set(key, value) {
      map.set(key, value)
    },
    async remove(key) {
      map.delete(key)
    },
  }
}

/** Wraps an adapter so that a failure of the underlying storage keeps working in memory and never throws (INB-19.5). */
export function resilientStorage(inner: StorageAdapter): StorageAdapter {
  const memory = createMemoryStorage()
  let broken = false
  return {
    async get(key) {
      if (!broken) {
        try {
          return await inner.get(key)
        } catch {
          broken = true
        }
      }
      return memory.get(key)
    },
    async set(key, value) {
      if (!broken) {
        try {
          await inner.set(key, value)
          return
        } catch {
          broken = true
        }
      }
      await memory.set(key, value)
    },
    async remove(key) {
      if (!broken) {
        try {
          await inner.remove(key)
        } catch {
          broken = true
        }
      }
      await memory.remove(key)
    },
  }
}

/** A storage object shaped like `Storage` (sync) or `AsyncStorage` (async). */
export interface StorageLike {
  getItem(key: string): string | null | Promise<string | null>
  setItem(key: string, value: string): void | Promise<void>
  removeItem(key: string): void | Promise<void>
}

export function createStorageAdapter(like: StorageLike): StorageAdapter {
  return resilientStorage({
    async get(key) {
      return (await like.getItem(key)) ?? null
    },
    async set(key, value) {
      await like.setItem(key, value)
    },
    async remove(key) {
      await like.removeItem(key)
    },
  })
}
