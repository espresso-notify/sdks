import { createHttp } from '../core/http'
import type { TokenSource } from '../core/identity'
import { InAppController, InAppEnv, createInAppController } from '../core/inapp/controller'
import { createResourceLoader } from '../core/inapp/loader'
import type { PermissionState } from '../core/inapp/types'
import type { InAppControl } from '../core/inapp/controller'
import { Ports, defaultPorts } from '../core/ports'
import { sha256Hex } from '../core/sha256'
import { StorageAdapter, createMemoryStorage, resilientStorage } from '../core/storage'
import type { ShowRequest } from '../core/inapp-render'
import { ApiTransport, apiFetch, resourceFetch } from './network'
import { HostStore, createHostStore } from './hostStore'
import { IN_APP_KEY_PREFIX } from './keys'
import { setActiveRuntime } from './registry'

export type { BeforeDisplayHook, BeforeDisplayDecision, ExplainReason, InAppEventMap, MessageRef } from '../core/inapp/types'
export type { InAppApi } from '../core/inapp/controller'
export type { CustomRenderer, CustomRenderControls, CustomRenderPayload } from '../core/inapp-render'

/** The part of a `KeyStore` of the SDK this module reads and writes. */
export interface StoreLike {
  getItem(key: string): Promise<string | null>
  setItem(key: string, value: string): Promise<void>
  removeItem?(key: string): Promise<void>
}

/** Seconds a message may wait for the host component before the development warning (IAM-18.3). */
export const INAPP_HOST_WAIT_SECONDS = 5

export interface NativeInAppOptions {
  projectKey: string
  baseUrl: string
  /** The transport of the SDK, with the consent gate and request signing on it. */
  transport: ApiTransport
  /** Secure storage (Keychain, Keystore) when the app has it: where the secret of the device lives. */
  secretStore: StoreLike
  /** Where the cache lives; memory when the app has no persistent storage. */
  cacheStore: StoreLike | null
  /** The install id (`espresso.deviceId`) the device registers with. */
  deviceId(): Promise<string | undefined>
  externalId(): string | undefined
  tokenSource: TokenSource
  platform(): 'ios' | 'android'
  appVersion(): string | undefined
  locale(): string | undefined
  /** The notification permission of the system: read at start and at each foreground, asked for when a message button says so. */
  permission?: {
    get(): Promise<string | null | undefined>
    request(): Promise<string | null | undefined>
  }
  /** Called once when the messages first start; connects the push and tap listeners of the client and returns how to disconnect them. */
  attach?(control: InAppControl): () => void
  appState?: { currentState?: string; addEventListener(name: string, listener: (state: string) => void): { remove?: () => void } | undefined } | null
  linking?: { openURL(url: string): Promise<unknown>; openSettings?(): Promise<unknown> } | null
  setAttribute(key: string, value: string | number | boolean): Promise<void>
  /**
   * `true` starts the messages as soon as the client is made; `false` never starts them by itself; left out, the host component starts them when it
   * mounts (an app that draws the messages itself calls `start()`).
   */
  autoStart?: boolean
  ports?: Ports
}

/** What the SDK and the host component use besides the public API. @internal */
export interface NativeInAppRuntime {
  api: InAppController
  hostStore: HostStore
  credential: NativeCredential
  ports: Ports
  /** True when no `autoStart` was given: the host component starts the messages when it mounts. */
  hostStartsIt: boolean
}

export interface NativeCredential {
  load(): Promise<void>
  id(): string
  secret(): string | undefined
  /** Reads what a registration answered: the secret, once. */
  adopt(answer: unknown): Promise<void>
  /** `wipeLocalData`: the secret goes. */
  forget(): Promise<void>
  key(): string
}

function adapterOf(store: StoreLike | null): StorageAdapter {
  if (!store) return createMemoryStorage()
  return resilientStorage({
    get: (key) => store.getItem(key),
    set: (key, value) => store.setItem(key, value),
    remove: async (key) => {
      if (typeof store.removeItem === 'function') await store.removeItem(key)
      else await store.setItem(key, '')
    },
  })
}

export function createNativeCredential(options: { projectKey: string; secretStore: StoreLike; deviceId(): Promise<string | undefined>; uuid(): string }): NativeCredential {
  const key = IN_APP_KEY_PREFIX + 'secret.' + sha256Hex(options.projectKey).slice(0, 12)
  let id = ''
  let secret: string | undefined
  let loaded: Promise<void> | null = null
  return {
    key: () => key,
    load() {
      if (!loaded) {
        loaded = (async () => {
          let installed: string | undefined
          try {
            installed = await options.deviceId()
          } catch {
            installed = undefined
          }
          id = installed || options.uuid()
          try {
            const raw = await options.secretStore.getItem(key)
            secret = raw ? raw : undefined
          } catch {
            secret = undefined
          }
        })()
      }
      return loaded
    },
    id: () => id,
    secret: () => secret,
    async adopt(answer) {
      if (!answer || typeof answer !== 'object') return
      const issued = (answer as { in_app_device_secret?: unknown }).in_app_device_secret
      if (typeof issued !== 'string' || !issued) return
      secret = issued
      try {
        await options.secretStore.setItem(key, issued)
      } catch {
        /* kept for this run only */
      }
    },
    async forget() {
      secret = undefined
      loaded = null
      id = ''
      try {
        if (typeof options.secretStore.removeItem === 'function') await options.secretStore.removeItem(key)
        else await options.secretStore.setItem(key, '')
      } catch {
        /* nothing left to remove */
      }
    },
  }
}

export function createNativeInApp(options: NativeInAppOptions): NativeInAppRuntime {
  const ports = options.ports || defaultPorts()
  const hostStore = createHostStore(() => ports.now())
  const credential = createNativeCredential({ projectKey: options.projectKey, secretStore: options.secretStore, deviceId: options.deviceId, uuid: () => ports.uuid() })
  // The calls go through the transport of the SDK: the core's request layer sees it as `fetch`.
  const apiPorts: Ports = { ...ports, fetch: apiFetch(options.transport, options.baseUrl) }
  // A message with no host mounted waits for one. In development the first such wait is logged once after 5 seconds, so the missing
  // `InAppHost` is found; a production build says nothing.
  let hostTimer: unknown = null
  let hostWarned = false
  const watchForHost = (): void => {
    if (hostStore.isMounted() || hostWarned || hostTimer !== null) return
    hostTimer = ports.setTimer(() => {
      hostTimer = null
      if (hostStore.isMounted() || hostWarned || hostStore.get() === null) return
      hostWarned = true
      if ((globalThis as { __DEV__?: unknown }).__DEV__ === true) {
        console.warn('[espresso-notify] host_not_mounted: an in-app message is waiting and no InAppHost is mounted. Mount <InAppHost /> once at the root of the app.')
      }
    }, INAPP_HOST_WAIT_SECONDS * 1000)
  }
  // The system permission as the engine sees it: read before the messages start and when the app returns to the foreground.
  let permissionState: PermissionState = 'unknown'
  const readPermission = (status: string | null | undefined): PermissionState => (status === 'granted' ? 'granted' : status === 'denied' ? 'denied' : status === 'undetermined' ? 'default' : 'unknown')
  const refreshPermission = async (): Promise<void> => {
    if (!options.permission) return
    try {
      permissionState = readPermission(await options.permission.get())
    } catch {
      /* the last known state stays */
    }
  }
  const env: InAppEnv = {
    ports: apiPorts,
    http: createHttp({ baseUrl: options.baseUrl, ports: apiPorts, headers: () => ({}), tokenSource: options.tokenSource }),
    projectKey: options.projectKey,
    storage: adapterOf(options.cacheStore),
    loader: createResourceLoader(resourceFetch()),
    sessionRule: { kind: 'app', outOfFocusMs: 30_000 },
    lifecycle: (handlers) => {
      const state = options.appState
      if (!state || typeof state.addEventListener !== 'function') return () => undefined
      let previous = state.currentState || 'active'
      const subscription = state.addEventListener('change', (next: string) => {
        if (next === 'active' && previous !== 'active') {
          void refreshPermission() // the person may have changed it in the settings
          handlers.foreground()
        }
        else if (next !== 'active' && previous === 'active') handlers.background()
        previous = next
      })
      return () => {
        if (subscription && typeof subscription.remove === 'function') subscription.remove()
      }
    },
    facts: () => ({ platform: options.platform(), appVersion: options.appVersion(), locale: options.locale(), permission: permissionState }),
    device: { id: () => credential.id(), secret: () => credential.secret() },
    externalId: () => options.externalId() || null,
    show: (request: ShowRequest) => {
      hostStore.set(request)
      watchForHost()
    },
    hide: () => hostStore.set(null),
    actions: {
      openUrl: async (url) => {
        if (!options.linking) throw new Error('no_linking')
        await options.linking.openURL(url)
      },
      setAttribute: (key, value) => options.setAttribute(key, value),
      requestPushPermission: options.permission
        ? async () => {
            // Never asked before: the system prompt. The answer is read again, so the button of the next message follows it.
            try {
              permissionState = readPermission(await options.permission!.request())
            } catch {
              await refreshPermission()
            }
          }
        : undefined,
      openAppSettings: options.linking && typeof options.linking.openSettings === 'function' ? async () => void (await options.linking!.openSettings!()) : undefined,
      openStore: options.linking ? async (url) => void (await options.linking!.openURL(url)) : undefined,
    },
    autoStart: options.autoStart,
    attach: options.attach,
  }
  const api = createInAppController(env)
  // The install id is read from the storage before anything is asked of the API.
  const start = api.start
  const setEnabled = api.setEnabled
  api.start = async () => {
    await Promise.all([credential.load(), refreshPermission()])
    await start()
  }
  api.setEnabled = async (enabled: boolean) => {
    if (enabled) await Promise.all([credential.load(), refreshPermission()])
    await setEnabled(enabled)
  }
  if (options.autoStart === true) void Promise.resolve().then(() => api.start()).catch(() => undefined)
  const runtime: NativeInAppRuntime = { api, hostStore, credential, ports, hostStartsIt: options.autoStart === undefined }
  setActiveRuntime(runtime)
  return runtime
}
