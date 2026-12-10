import { createStorageAdapter } from '@espresso-notify/core'
import type { StorageLike } from '@espresso-notify/core'
import type { LifecycleHooks, StorageAdapter } from '@espresso-notify/core/inbox'
import { AppState } from 'react-native'

/** What the app gives the inbox core: where the cache lives and when the app comes back to the foreground. */
export interface NativeDefaults {
  storage?: StorageAdapter
  lifecycle?: LifecycleHooks
}

/**
 * The adapter over `AsyncStorage` for the cache and the offline queue. Pass the module (or any object with `getItem`, `setItem` and
 * `removeItem`); a storage that throws never reaches the app, the cache falls back to memory (INB-19.5).
 */
export function asyncStorageAdapter(storage: StorageLike): StorageAdapter {
  return createStorageAdapter(storage)
}

/** The `AsyncStorage` of the app when it is installed, or null: the package does not require it. */
export function findAsyncStorage(): StorageLike | null {
  try {
    // An optional peer: Metro leaves a `require` inside `try` alone when the package is not installed.
    const mod = require('@react-native-async-storage/async-storage')
    const storage = (mod && (mod.default || mod)) as StorageLike | undefined
    return storage && typeof storage.getItem === 'function' ? storage : null
  } catch {
    return null
  }
}

/**
 * The pieces the app gives the inbox: `AsyncStorage` when it is installed (memory otherwise) and `AppState` for the foreground and background
 * hints. Nothing runs when the module is imported; call it from the provider, after mount.
 */
export function nativeDefaults(): NativeDefaults {
  const out: NativeDefaults = {}
  const found = findAsyncStorage()
  if (found) out.storage = asyncStorageAdapter(found)
  out.lifecycle = (handlers) => {
    const subscription = AppState.addEventListener('change', (state) => (state === 'active' ? handlers.foreground() : handlers.background()))
    return () => subscription.remove()
  }
  return out
}
