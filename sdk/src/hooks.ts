import { useEffect, useRef, useState } from 'react'
import { PushClient, resolvePushProvider, describeMissingPushProvider } from './index'
import type { PushProvider, PermissionStatus, NotificationOpenedHandler, OfflineQueueConfig, PrivateTransportMode, IdentityTokenProvider } from './index'
import { EspressoNotifyError } from './errors'
import { withRetry } from './retry'
import type { RegistrationKind, RegistrationParts } from './registration'

// Lazy-load react-native — used for platform auto-detection.
// expo-notifications is now accessed exclusively via PushProvider (index.ts).
let RNPlatform: { OS?: string } | null = null
try { RNPlatform = require('react-native').Platform } catch { /* web/test env */ }

/**
 * Runs `call` (a register or an identify) unless the client's tracker knows the server already has this state in this
 * session, and remembers it once it worked; a call that fails is not remembered. A client without a tracker always runs
 * it. Returns whether the call ran. See registration.ts (SCALE-39, D-159).
 */
async function runOnce(client: PushClient, kind: RegistrationKind, parts: RegistrationParts, call: () => Promise<unknown>): Promise<boolean> {
  const tracker = client.registration
  const ticket = tracker ? await tracker.plan(kind, parts) : undefined
  if (ticket === null) return false
  await call()
  if (tracker && ticket) await tracker.commit(ticket)
  return true
}

/**
 * A logout the server has not confirmed (NV-37). The unregister that unlinks the device from the previous user can fail
 * (no network, a refusal, a server error); then the device is still linked to that user on the server and the client
 * still holds that identity, so the logout stays pending: it is tried again on the next identity change, on the next
 * foreground and when the hook starts, and the identify of the next user waits until it has worked.
 */
interface LogoutState {
  /** True from the logout on until the server confirmed the unregister. */
  pending: boolean
  /** The unregister under way, shared by whoever asks while it runs. */
  run: Promise<boolean> | null
}

/**
 * Makes the logout that is pending reach the server: resolves true when nothing is pending or the unregister worked,
 * false when it failed (the logout stays pending). `after` is the token rotation under way: the unregister waits for the
 * new token to be registered.
 */
function settleLogout(
  client: PushClient,
  state: LogoutState,
  token: string | undefined,
  after: Promise<unknown> | null,
  isCancelled: () => boolean,
): Promise<boolean> {
  if (!state.pending) return Promise.resolve(true)
  if (state.run) return state.run
  const call = (): Promise<boolean> =>
    withRetry(() => client.devices.unregister(token), { isCancelled }).then(
      async () => {
        // The device is anonymous again: the next login must identify, even as the same user in this session.
        try { await client.registration?.forget('identify') } catch { /* the record is best effort */ }
        return true
      },
      () => false,
    )
  const run = (after ? after.then(call, call) : call()).then((ok) => {
    if (ok) state.pending = false
    state.run = null
    return ok
  })
  state.run = run
  return run
}

// Re-export so callers can import PermissionStatus from either file.
export type { PermissionStatus } from './index'

export interface UsePushNotificationsConfig {
  /** Your project public key (pk_live_...) */
  projectId: string
  /**
   * Reactive auth state. Pass the current user's external ID or null.
   * null  → device is anonymous (receives broadcasts, not personalized sends)
   * value → device is identified (receives all sends for this user)
   *
   * The hook calls identify() on null→value and unregister() on value→null.
   * You never need to call these manually.
   */
  externalId?: string | null
  /**
   * Optional display name for the user. Passed to identify() automatically
   * alongside externalId. No need to call identify() manually just to set the name.
   */
  userName?: string | null
  /**
   * The proof of identity of `externalId`: a JWT (ES256) signed by YOUR backend for this user and handed to the
   * app after the user logs in (the private key never goes into the app). Sent with identify() as `identity_token`
   * and again with the identify that follows a push token rotation. Needed when the project asks for the proof.
   * When it arrives after `externalId` or changes, the hook identifies again with it; when it goes away while the
   * user stays, nothing is sent. Logging out (`externalId` becoming null) makes the client forget it.
   */
  identityToken?: string | null
  /**
   * Asks your app for a new identity token when the server answers 401 `identity_token_expired`: the client calls
   * it with the `externalId`, once, and repeats the call once with what it returns (see
   * `ClientConfig.identityTokenProvider`). The hook calls the latest function you passed, so it can be an inline
   * function. Without it, an expired token ends the call with that error.
   */
  identityTokenProvider?: IdentityTokenProvider
  /** Device-level metadata sent on register() (locale, plan, etc.) */
  metadata?: Record<string, unknown>
  /**
   * Push token. If omitted, the hook acquires it via the resolved PushProvider
   * (ExpoPushProvider by default). Useful for apps that already manage token
   * acquisition themselves.
   */
  pushToken?: string
  /**
   * Push provider discriminator when supplying an explicit pushToken.
   * Optional — defaults to 'expo' to preserve backward-compatible behavior.
   */
  pushTokenProvider?: 'expo' | 'fcm' | 'apns'
  /** Device platform. If omitted, auto-detected from react-native Platform. */
  platform?: 'ios' | 'android'
  /**
   * Whether to call requestPermissionsAsync() automatically before acquiring
   * the push token. Default: true.
   * Set to false if your app controls the permission prompt timing.
   */
  autoRequestPermission?: boolean
  /**
   * Token acquisition strategy for ExpoPushProvider.
   * 'expo'   → getExpoPushTokenAsync (default, backward-compatible)
   * 'device' → getDevicePushTokenAsync → raw APNs/FCM token
   * Has no effect when an explicit pushToken or provider is supplied.
   */
  tokenStrategy?: 'expo' | 'device'
  /**
   * EAS project id for the Expo push token (`getExpoPushTokenAsync({ projectId })`).
   * Default: `Constants.expoConfig.extra.eas.projectId`, then
   * `Constants.easConfig.projectId` (expo-constants). Without any of them the
   * hook does not register and `error.code` is 'EXPO_PROJECT_ID_MISSING'.
   */
  expoProjectId?: string
  /**
   * Optional custom PushProvider (for testing or non-Expo environments).
   * When not provided, auto-selected based on expo-notifications availability.
   * Seam for #803 (bare-RN / Firebase provider).
   */
  provider?: PushProvider
  /**
   * Hardware-bound request signing (#813). Same option, same default and same
   * behavior as `ClientConfig.enableSigning`: the client signs every request
   * (register carries the public key) with X-KM-* headers. Default: false.
   * Needs `react-native-secure-sign` and `expo-secure-store` (or async-storage);
   * without either the client logs one message and sends unsigned. Read once.
   * The server only enforces it for projects with `require_signing`; a project
   * that does not require it accepts signed requests as well.
   */
  enableSigning?: boolean
  /**
   * Device attestation (#814). Same option and default as
   * `ClientConfig.enableAttestation`. When true the hook calls
   * `client.devices.attest()` after register() and before `isReady` turns true,
   * so identity writes wait for it. A failed attestation never sets `error`.
   * Requires `enableSigning: true` (the hook warns once if it is missing).
   * Default: false.
   */
  enableAttestation?: boolean
  /**
   * Called once for every tap on a notification, with `{ notificationId, data, url, actionId }`, while the app
   * runs and for the tap that launched it. Same as `client.onNotificationOpened`. The hook calls the latest
   * function you passed, so it can be an inline function. Pass it from the first render: the client registers it
   * when it is created. Errors it throws are swallowed and never stop the tracking of `opened`.
   */
  onNotificationOpened?: NotificationOpenedHandler
  /**
   * Let the SDK open the link (`url` key of the push data) of a tap on a notification, with `Linking.openURL`, after
   * `onNotificationOpened` ran. Same option and default as `ClientConfig.handleDeepLinks`: off. Read once, when the
   * hook starts.
   */
  handleDeepLinks?: boolean
  /**
   * The schemes (`'myapp://'`) and HTTPS origins (`'https://shop.example.com'`) `handleDeepLinks` may open. Same as
   * `ClientConfig.deepLinkAllowList`: with none, nothing opens. Read once, when the hook starts.
   */
  deepLinkAllowList?: string[]
  /**
   * The offline queue of the client: an event that fails (open, click, conversion, custom event, lifecycle event) is
   * kept and sent again. Same option and default as `ClientConfig.offlineQueue`: `{ enabled: true, maxItems: 200 }`.
   * Read once, when the hook starts.
   */
  offlineQueue?: OfflineQueueConfig
  /**
   * Set the badge of the app icon to 0 when the app comes to the foreground and when a notification of Espresso Notify
   * is tapped. Same option and default as `ClientConfig.clearBadgeOnOpen`: on. Read once, when the hook starts.
   */
  clearBadgeOnOpen?: boolean
  /**
   * Also remove, at the same moments, the delivered notifications the SDK created. Same option and default as
   * `ClientConfig.clearNotificationsOnOpen`: off. Read once, when the hook starts.
   */
  clearNotificationsOnOpen?: boolean
  /**
   * Which stack sends the requests of the client: the native module of the SDK, `fetch`, or the native module with a
   * `fetch` fallback. Same option and default as `ClientConfig.privateTransport`: `'auto'`. Read once, when the hook
   * starts. A value other than `'auto'`, `'native'` and `'js'` is the `error` of the hook.
   */
  privateTransport?: PrivateTransportMode
}

export interface UsePushNotificationsResult {
  /** true after register() succeeds (after its retries, if it needed them) — safe to use client */
  isReady: boolean
  /** The Expo push token in use (null while initializing or on error) */
  pushToken: string | null
  /** PushClient instance for advanced use (updateMetadata, registerCategories, etc.) */
  client: PushClient | null
  /** Current push notification permission status */
  permissionStatus: PermissionStatus
  /**
   * Non-null if initialization failed (permission denied, expo-notifications
   * missing, no push token, etc.). Token failures are `EspressoNotifyError` with
   * `code` 'EXPO_PROJECT_ID_MISSING' or 'PUSH_TOKEN_UNAVAILABLE'; the device is
   * not registered in that case.
   */
  error: Error | null
}

/**
 * React hook that manages the full push notification device lifecycle.
 *
 * Place this once in your root layout (App.tsx or app/_layout.tsx with Expo Router),
 * inside your auth provider so it has access to the current userId.
 *
 * @example
 * // app/_layout.tsx
 * function RootLayout() {
 *   const { userId } = useAuth()
 *
 *   usePushNotifications({
 *     projectId: 'pk_live_...',
 *     externalId: userId ?? null,
 *   })
 *
 *   return <Stack />
 * }
 *
 * What happens automatically:
 *   mount                   → requestPermission + getToken + register (anonymous) [+ attest()]
 *                             register and identify are tried again when the failure can pass (no answer, 408, 429,
 *                             5xx): up to 6 tries in all, a random wait from 0 up to 1 s doubling to 5 min, or the
 *                             Retry-After of the server plus a random 0 to 25%. Any other 4xx is final.
 *   foreground               → register and identify again only when the token, the app version or the user changed, or
 *                             the app was out of the foreground for 30 s or more (a new session); a call that failed
 *                             is tried again here
 *   userId: null → "u1"     → identify("u1")
 *   userId: "u1" → null     → unregister() (token stays, anonymous state)
 *   userId: "u1" → "u2"     → identify("u2") — account switch, no unregister
 *   the provider rotates the token → register(new token, your metadata) → identify(current user) →
 *                             recordLifecycle('subscription'), one rotation after the other
 *   unmount                 → destroy() — cleanup listeners
 */
export function usePushNotifications({
  projectId,
  externalId = null,
  userName = null,
  identityToken = null,
  identityTokenProvider,
  metadata,
  pushToken: externalToken,
  pushTokenProvider: externalTokenProvider,
  platform: externalPlatform,
  autoRequestPermission = true,
  tokenStrategy = 'expo',
  expoProjectId,
  provider: injectedProvider,
  enableSigning = false,
  enableAttestation = false,
  onNotificationOpened,
  handleDeepLinks,
  deepLinkAllowList,
  offlineQueue,
  clearBadgeOnOpen,
  clearNotificationsOnOpen,
  privateTransport = 'auto',
}: UsePushNotificationsConfig): UsePushNotificationsResult {
  const [pushToken, setPushToken]           = useState<string | null>(externalToken ?? null)
  const [isReady, setIsReady]               = useState(false)
  const [error, setError]                   = useState<Error | null>(null)
  const [permissionStatus, setPermStatus]   = useState<PermissionStatus>(null)
  const clientRef          = useRef<PushClient | null>(null)
  // The latest onNotificationOpened of the component: the client calls it through this ref.
  const onOpenedRef        = useRef<NotificationOpenedHandler | undefined>(onNotificationOpened)
  onOpenedRef.current = onNotificationOpened
  const prevUserRef        = useRef<string | null>(null)
  const prevUserNameRef    = useRef<string | null>(null)
  const prevTokenRef       = useRef<string | null>(null)
  const providerRef        = useRef<PushProvider | null>(null)
  const permStatusRef      = useRef<PermissionStatus>(null)
  // The latest identity and metadata of the component: a token rotation registers the new token with these, not with
  // the ones the hook started with.
  const latestRef          = useRef({ externalId, userName, identityToken, metadata })
  latestRef.current = { externalId, userName, identityToken, metadata }
  // The latest identityTokenProvider of the component: the client asks for a new token through this ref.
  const tokenProviderRef   = useRef<IdentityTokenProvider | undefined>(identityTokenProvider)
  tokenProviderRef.current = identityTokenProvider
  // The token the provider last returned, with the token of the props it replaced: a later identify (a rotation, a
  // return to the foreground) sends it instead of the expired one, while the app still passes that same prop.
  const renewedRef         = useRef<{ externalId: string; replaced: string | null; token: string } | null>(null)
  const tokenOf = (id: string, passed: string | null): string | null => {
    const renewed = renewedRef.current
    return renewed && renewed.externalId === id && renewed.replaced === passed ? renewed.token : passed
  }
  // The end of the token rotations under way: each one registers and identifies the new token before the next starts,
  // and an identity change waits for it (the server refuses to identify a token it has not registered yet).
  const rotationRef        = useRef<Promise<void> | null>(null)
  // Lifecycle subscription cleanup functions (#807)
  const unsubTokenRef      = useRef<(() => void) | null>(null)
  const unsubAppStateRef   = useRef<(() => void) | null>(null)
  // Set while the first permission answer was not 'granted': the AppState
  // re-check calls it once the provider reports 'granted' (SDKFIX-04).
  const resumeRef          = useRef<(() => void) | null>(null)
  // True from the unmount on: the retries of an identify stop with the component.
  const unmountedRef       = useRef(false)
  // What the app returning to the foreground runs: the register that failed for good, or the check of whether this
  // new session has to register and identify again (SCALE-39).
  const foregroundRef      = useRef<(() => void) | null>(null)
  // The logout that the server has not confirmed yet (NV-37): see settleLogout.
  const logoutRef          = useRef<LogoutState>({ pending: false, run: null })
  // True once the identity effect has run with the hook ready: the start-up check of a logout left pending runs once.
  const startedRef         = useRef(false)

  // Phase 1 — Init: request permission → get token → create client → register()
  // Re-runs only if projectId changes (one-time setup per project).
  useEffect(() => {
    let cancelled = false

    // afterGrant: resumed by the AppState re-check after the user granted
    // permission outside the first request; the prompt is not shown again.
    const init = async (afterGrant = false) => {
      try {
        // A browser has its own SDK (@espresso-notify/web); never save it as an Android device.
        if (!externalPlatform && RNPlatform?.OS === 'web') {
          throw new EspressoNotifyError(
            'UNSUPPORTED_PLATFORM',
            '[espresso-notify] Platform.OS is "web", which this SDK does not register. ' +
            'For browsers use @espresso-notify/web, or pass `platform` explicitly.',
          )
        }
        let token    = externalToken
        let platform = externalPlatform
        // resolvedProvider tracks the discriminator ('expo'|'fcm'|'apns') for the token
        let resolvedProvider: 'expo' | 'fcm' | 'apns' | undefined =
          externalToken ? (externalTokenProvider ?? 'expo') : undefined

        let activeProvider: PushProvider | null = null

        if (!token) {
          const provider = injectedProvider ?? resolvePushProvider({ tokenStrategy, expoProjectId })

          if (!provider) {
            throw new Error(describeMissingPushProvider())
          }

          activeProvider = provider

          // Request system permission (iOS requires explicit prompt; Android auto-grants).
          if (autoRequestPermission && !afterGrant) {
            const status = await provider.requestPermissions()
            if (cancelled) return
            setPermStatus(status)
            permStatusRef.current = status
            if (status !== 'granted') {
              setError(new Error(`Push notification permission ${status}. Cannot register device.`))
              // Not final: the answer can arrive after this request resolved,
              // or the user can grant it in Settings. Keep the provider so the
              // foreground re-check below can resume the registration.
              providerRef.current = provider
              resumeRef.current = () => { init(true) }
              return
            }
          }

          const providerToken = await provider.getToken()
          token = providerToken?.token
          if (!token) {
            // Never register without a token: the register call would only fail
            // validation and hide the real cause.
            throw provider.lastError ?? new EspressoNotifyError(
              'PUSH_TOKEN_UNAVAILABLE',
              '[espresso-notify] The push provider returned no token, so the device was not registered.',
            )
          }
          // Capture the provider discriminator returned by getToken()
          if (providerToken?.provider) {
            resolvedProvider = providerToken.provider
          }
        }

        if (!platform) {
          platform = RNPlatform?.OS === 'ios' ? 'ios' : 'android'
        }

        if (cancelled) return

        if (enableAttestation && !enableSigning) {
          // Attestation is bound to the signing device_id; devices.attest() would
          // answer 'attestation_disabled'. Say so instead of doing nothing silently.
          console.warn(
            '[espresso-notify] enableAttestation has no effect without enableSigning: ' +
            'attestation is bound to the signing key. Set enableSigning: true.',
          )
        }

        const client = new PushClient({
          projectId,
          pushToken: token,
          platform,
          provider: resolvedProvider,
          enableSigning,
          enableAttestation,
          ...(handleDeepLinks !== undefined ? { handleDeepLinks } : {}),
          ...(deepLinkAllowList !== undefined ? { deepLinkAllowList } : {}),
          ...(offlineQueue !== undefined ? { offlineQueue } : {}),
          ...(clearBadgeOnOpen !== undefined ? { clearBadgeOnOpen } : {}),
          ...(clearNotificationsOnOpen !== undefined ? { clearNotificationsOnOpen } : {}),
          privateTransport,
          // After a register refused with 403 `signature_device_mismatch` the client asks the provider for another token.
          ...(activeProvider?.renewToken ? { renewPushToken: (refused: string) => activeProvider!.renewToken!(refused) } : {}),
          // Asks the latest provider of the component and remembers what it returned (see renewedRef).
          identityTokenProvider: async (id: string) => {
            const provide = tokenProviderRef.current
            if (!provide) throw new Error('no identityTokenProvider')
            const token = await provide(id)
            if (typeof token === 'string' && token) {
              renewedRef.current = { externalId: id, replaced: latestRef.current.identityToken || null, token }
            }
            return token
          },
          // Registered when the client is created, so the tap that launched the app reaches it.
          ...(onOpenedRef.current ? { onNotificationOpened: (event) => onOpenedRef.current?.(event) } : {}),
        })
        clientRef.current = client
        providerRef.current = activeProvider

        const stopped = { isCancelled: () => cancelled }
        let ready = false
        let busy = false

        // ── Token refresh listener (#807) ──────────────────────────────────
        const subscribeTokenRefresh = () => {
          if (!activeProvider?.onTokenRefresh) return
          // Mutable so the lifecycle `from` field + dedup stay accurate across
          // multiple consecutive token rotations within one session.
          let lastToken = token ?? ''
          unsubTokenRef.current = activeProvider.onTokenRefresh((newTok) => {
            if (!newTok?.token || newTok.token === lastToken) return
            const oldToken = lastToken
            const newToken = newTok.token
            const newProvider = newTok.provider
            lastToken = newToken
            // Update hook state
            setPushToken(newToken)
            // One rotation after the other, each in order: register the new token (with the metadata of the hook),
            // identify the current user on it, and only then record the `subscription` event. The server answers 404
            // token_not_found to an event or an identify of a token it has not stored yet, and a token registered
            // alone is anonymous, so a personalized send by externalId would not reach it.
            const step = async () => {
              if (cancelled) return
              const { externalId: id, userName: name, identityToken: passed, metadata: meta } = latestRef.current
              const proof = id ? tokenOf(id, passed || null) : null
              let registered = true
              try {
                await runOnce(client, 'register', { token: newToken, userId: id }, () => withRetry(
                  () => client.devices.register({ metadata: meta, pushToken: newToken, provider: newProvider }),
                  stopped,
                ))
              } catch { registered = false }
              if (cancelled) return
              // From here the client sends with the new token (its events, the queue, the calls without a token).
              // Until the server has it, they keep going to the old one, which the server still knows.
              client.pushToken = newToken
              client.provider = newProvider
              if (registered && id) {
                try {
                  await runOnce(client, 'identify', { token: newToken, userId: id, userName: name, identityToken: proof }, () => withRetry(() => client.devices.identify({
                    externalId: id,
                    ...(name ? { name } : {}),
                    ...(proof ? { identityToken: proof } : {}),
                  }, newToken), stopped))
                } catch { /* the next identity change or rotation tries again */ }
                if (cancelled) return
              }
              try { await client.devices.recordLifecycle('subscription', oldToken, newToken) } catch { /* best-effort */ }
            }
            const tail: Promise<void> = (rotationRef.current ?? Promise.resolve()).then(step).then(
              () => { if (rotationRef.current === tail) rotationRef.current = null },
              () => { if (rotationRef.current === tail) rotationRef.current = null },
            )
            rotationRef.current = tail
          })
        }

        // Registers (when the tracker says the server may not have this state), attests, turns ready and starts the token
        // listener. A failure that can pass (no network, 408, 429, 5xx) is tried again inside withRetry, up to 6 times.
        const complete = async () => {
          await runOnce(client, 'register', { token: client.pushToken ?? token ?? '', userId: latestRef.current.externalId },
            () => withRetry(() => client.devices.register({ metadata }), stopped))

          // Attest before isReady: the identity writes that follow (identify, unregister,
          // metadata) are gated by the attestation of the key that register just provisioned.
          // attest() never throws; a failure is not an init error.
          if (enableAttestation) {
            await client.devices.attest()
            if (cancelled) return
          }

          // A register refused by another device id may have moved the client to a new token (checked renewal).
          token = client.pushToken ?? token
          setPushToken(token ?? null)
          setPermStatus('granted')
          permStatusRef.current = 'granted'
          setIsReady(true)
          ready = true
          subscribeTokenRefresh()
        }

        // The app comes back to the foreground. A register that failed for good is tried again; once ready, a new
        // session (a return after 30 s or more) registers and identifies again, and a state that changed is sent.
        const onForeground = async () => {
          if (cancelled || busy) return
          busy = true
          try {
            if (!ready) {
              setError(null)
              try { await complete() } catch (err) { if (!cancelled) setError(err as Error) }
              return
            }
            // A logout the server did not confirm is tried again before anything is sent for the user of now (NV-37).
            if (!(await settleLogout(client, logoutRef.current, client.pushToken ?? token ?? undefined, rotationRef.current, () => cancelled || unmountedRef.current))) return
            if (!client.registration) return // nothing says what the server already has: do not repeat the calls on every foreground
            const pending = rotationRef.current
            if (pending) await pending
            if (cancelled) return
            const { externalId: id, userName: name, identityToken: passed, metadata: meta } = latestRef.current
            const proof = id ? tokenOf(id, passed || null) : null
            const current = client.pushToken ?? token ?? ''
            try {
              await runOnce(client, 'register', { token: current, userId: id }, () => withRetry(() => client.devices.register({ metadata: meta }), stopped))
            } catch { return } // the next foreground tries again
            if (!id || cancelled) return
            try {
              await runOnce(client, 'identify', { token: current, userId: id, userName: name, identityToken: proof }, () => withRetry(() => client.devices.identify({
                externalId: id,
                ...(name ? { name } : {}),
                ...(proof ? { identityToken: proof } : {}),
              }, current), stopped))
            } catch { /* the next foreground tries again */ }
          } finally {
            busy = false
          }
        }
        foregroundRef.current = () => { void onForeground() }

        busy = true
        try { await complete() } finally { busy = false }
      } catch (err) {
        if (!cancelled) setError(err as Error)
      }
    }

    init()
    return () => { cancelled = true }
  }, [projectId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Phase 2 — Identity: react to externalId / userName changes.
  //
  // prevUserRef starts as null, so:
  //   anonymous mount (externalId=null): !externalId && prevId !== null → false → no-op ✅
  //   first identify (null→"u1"):        externalId && externalId !== prevId → identify() ✅
  //   logout ("u1"→null):                !externalId && prevId !== null → unregister() ✅
  //   account switch ("u1"→"u2"):        externalId && externalId !== prevId → identify("u2") ✅
  //   name change (same externalId):     userName !== prevUserName → identify() with new name ✅
  useEffect(() => {
    if (!isReady || !clientRef.current) return

    const client   = clientRef.current
    const token    = pushToken ?? undefined
    const prevId   = prevUserRef.current
    const prevName = prevUserNameRef.current
    const passed   = identityToken || null
    // A new token for the same user (it arrived late, or the app renewed it) is sent; a token that goes away is not.
    const tokenChanged = passed !== null && passed !== prevTokenRef.current
    const proof    = externalId ? tokenOf(externalId, passed) : null

    // A token rotation under way registers the new token first; what the identity asks for waits for it.
    const send = (call: () => Promise<unknown>) => {
      const pending = rotationRef.current
      ;(pending ? pending.then(call) : call()).catch(() => {})
    }

    // The logout: the device must become anonymous on the server, and it stays pending until the server confirmed it
    // (NV-37). Every run of this effect (an identity change, or the hook becoming ready) tries it again.
    const logout = logoutRef.current
    if (!externalId && prevId !== null) logout.pending = true
    const logoutWorked = () => settleLogout(client, logout, token, rotationRef.current, () => unmountedRef.current)

    // The hook starts anonymous but the tracker still remembers an identify that worked: the app stopped before the
    // server confirmed the logout, so the device may still be linked to that user. The logout is tried now.
    if (!startedRef.current) {
      startedRef.current = true
      if (!externalId && !logout.pending) {
        send(async () => {
          if (!(await client.registration?.remembers('identify'))) return
          logout.pending = true
          await logoutWorked()
        })
      }
    }

    if (externalId && (externalId !== prevId || userName !== prevName || tokenChanged)) {
      // Only when the server may not have this user in this session (registration.ts); a failed call is not remembered.
      // The previous user's logout goes first: while the device is still linked to that user, nobody else is identified.
      send(async () => {
        if (logout.pending && !(await logoutWorked())) return
        await runOnce(client, 'identify', { token: client.pushToken ?? token ?? '', userId: externalId, userName, identityToken: proof },
          () => withRetry(() => client.devices.identify({
            externalId,
            ...(userName ? { name: userName } : {}),
            ...(proof ? { identityToken: proof } : {}),
          }, token), { isCancelled: () => unmountedRef.current }))
      })
    } else if (logout.pending) {
      send(logoutWorked)
    }

    // The user logged out: the token the provider returned for him is not kept.
    if (!externalId) renewedRef.current = null

    prevUserRef.current     = externalId
    prevUserNameRef.current = userName ?? null
    prevTokenRef.current    = passed
  }, [externalId, userName, identityToken, isReady]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── AppState permission re-check (#807) ──────────────────────────────────────
  // Only fires on foreground transitions; never duplicates the app_opened logic
  // in PushClient._setupAutoTracking().
  useEffect(() => {
    try {
      const AppState = require('react-native').AppState
      if (!AppState?.addEventListener) return

      let prevAppState: string = AppState.currentState ?? 'unknown'
      const subscription = AppState.addEventListener('change', (nextState: string) => {
        // The tracker decides what a new session is (30 s or more out of the foreground) before anything runs.
        clientRef.current?.registration?.noteAppState(nextState)
        if (nextState !== 'active' || prevAppState === 'active') {
          prevAppState = nextState
          return
        }
        prevAppState = nextState
        foregroundRef.current?.()

        const provider = providerRef.current
        if (!provider?.getPermissionStatus) return

        provider.getPermissionStatus().then((newStatus) => {
          const oldStatus = permStatusRef.current
          const resume = resumeRef.current
          if (newStatus === 'granted' && resume) {
            resumeRef.current = null
            setPermStatus('granted')
            permStatusRef.current = 'granted'
            setError(null)
            resume()
            return
          }
          if (newStatus !== oldStatus) {
            setPermStatus(newStatus)
            permStatusRef.current = newStatus
            const client = clientRef.current
            if (client) {
              client.devices.recordLifecycle(
                'permission',
                oldStatus ?? '',
                newStatus ?? '',
              ).catch(() => {})
            }
          }
        }).catch(() => { /* best-effort */ })
      })

      unsubAppStateRef.current = () => subscription?.remove?.()
    } catch { /* AppState unavailable — web/test env; best-effort */ }
  }, [])

  // Cleanup auto-tracking listener on unmount.
  useEffect(() => {
    unmountedRef.current = false
    return () => {
      unmountedRef.current = true
      clientRef.current?.destroy()
      unsubTokenRef.current?.()
      unsubAppStateRef.current?.()
    }
  }, [])

  return {
    isReady,
    pushToken,
    client: clientRef.current,
    permissionStatus,
    error,
  }
}

/**
 * Lightweight hook for apps that manage PushClient manually and only want
 * reactive identity management (identify on login, unregister on logout).
 *
 * Pass `identityToken` (signed by your backend) when the project asks for the
 * proof of identity; see `UsePushNotificationsConfig.identityToken`. The client
 * you pass renews an expired token with its own `identityTokenProvider`.
 *
 * @example
 * const client = useMemo(() => new PushClient({ projectId: 'pk_...' }), [])
 * usePushIdentity(client, userId ?? null)
 */
export function usePushIdentity(
  client: PushClient | null,
  userId: string | null,
  identityToken?: string | null,
): void {
  const prevUserRef = useRef<string | null>(null)
  const prevTokenRef = useRef<string | null>(null)
  // The logout that the server has not confirmed yet (NV-37): see settleLogout.
  const logoutRef = useRef<LogoutState>({ pending: false, run: null })
  // The user of now, for the foreground that finds a logout still pending.
  const latestRef = useRef<{ userId: string | null; proof: string | null }>({ userId, proof: identityToken || null })
  latestRef.current = { userId, proof: identityToken || null }
  const unmountedRef = useRef(false)

  useEffect(() => {
    unmountedRef.current = false
    return () => { unmountedRef.current = true }
  }, [])

  useEffect(() => {
    if (!client) return

    const prevId = prevUserRef.current
    const proof  = identityToken || null
    const tokenChanged = proof !== null && proof !== prevTokenRef.current

    const logout = logoutRef.current
    if (!userId && prevId !== null) logout.pending = true
    const logoutWorked = () => settleLogout(client, logout, undefined, null, () => unmountedRef.current)

    if (userId && (userId !== prevId || tokenChanged)) {
      // The previous user's logout goes first: while the device is still linked to that user, nobody else is identified.
      const identify = () => withRetry(() => client.devices.identify({ externalId: userId, ...(proof ? { identityToken: proof } : {}) }), { isCancelled: () => unmountedRef.current })
      if (!logout.pending) identify().catch(() => {})
      else logoutWorked().then((worked) => (worked ? identify() : undefined)).catch(() => {})
    } else if (logout.pending) {
      void logoutWorked()
    }

    prevUserRef.current = userId
    prevTokenRef.current = proof
  }, [userId, identityToken, client])

  // The app comes back to the foreground with a logout still pending: it is tried again, and the user of now is
  // identified once it worked.
  useEffect(() => {
    if (!client) return
    try {
      const AppState = require('react-native').AppState
      if (!AppState?.addEventListener) return
      let prev: string = AppState.currentState ?? 'unknown'
      const subscription = AppState.addEventListener('change', (next: string) => {
        const wasActive = prev === 'active'
        prev = next
        const logout = logoutRef.current
        if (next !== 'active' || wasActive || !logout.pending) return
        void settleLogout(client, logout, undefined, null, () => unmountedRef.current).then((worked) => {
          const { userId: now, proof } = latestRef.current
          if (!worked || !now) return undefined
          return withRetry(() => client.devices.identify({ externalId: now, ...(proof ? { identityToken: proof } : {}) }), { isCancelled: () => unmountedRef.current })
        }).catch(() => {})
      })
      return () => subscription?.remove?.()
    } catch { return undefined /* AppState unavailable — web/test env; best-effort */ }
  }, [client])
}

// The in-app messages: the component that draws them and the hook that reads them.
export { InAppHost, useInApp } from './inapp/hooks'
export type { InAppHostProps, UseInApp } from './inapp/hooks'

// The inbox of the signed-in person, for a screen (src/inbox-hook.ts).
export { useInbox } from './inbox-hook'
export type { UseInbox, UseInboxOptions } from './inbox-hook'
