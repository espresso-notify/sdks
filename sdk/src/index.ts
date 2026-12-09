import { EspressoNotifyError, EspressoNotifyHttpError, EspressoNotifySigningError, EspressoNotifySignatureDeviceMismatchError, EXPO_PROJECT_ID_MISSING_MESSAGE, httpErrorFor } from './errors'
import { NativeTransport, buildHttpError, inspectNativeModule, parseJsonBody, redactPath, SDK_HEADER, SDK_HEADER_VALUE, SDK_VERSION } from './transport'
import type { NativePinEntry, NativeTransportModule, NativeUnusable } from './transport'

export { EspressoNotifyError, EspressoNotifyHttpError, EspressoNotifySigningError, EspressoNotifySignatureDeviceMismatchError, EspressoNotifyUnknownSigningKeyError } from './errors'
export type { EspressoNotifyErrorCode } from './errors'

// ─── Permission status ─────────────────────────────────────────────────────────

/**
 * Push notification permission status.
 * Shared between PushProvider and usePushNotifications.
 */
export type PermissionStatus = 'granted' | 'denied' | 'undetermined' | null

// ─── PushProvider interface ────────────────────────────────────────────────────

/**
 * A token returned by a PushProvider — includes the raw token string and a
 * discriminator for the provider type so the backend can route it correctly.
 */
export interface PushProviderToken {
  token: string
  provider: 'expo' | 'fcm' | 'apns'
}

/**
 * PushProvider — seam for #803 (bare-RN / Firebase push token acquisition).
 * Default implementation: ExpoPushProvider (expo-notifications).
 */
export interface PushProvider {
  /** Request push notification permissions. Returns the resulting status. */
  requestPermissions(): Promise<PermissionStatus>
  /** Acquire the device push token. Returns null when unavailable. */
  getToken(): Promise<PushProviderToken | null>
  /**
   * Subscribe to native token rotation events. (#807)
   * Returns an unsubscribe function. Optional — not all providers support it.
   */
  onTokenRefresh?(cb: (token: PushProviderToken) => void): () => void
  /**
   * Read the CURRENT permission status WITHOUT prompting the user. (#807)
   * Optional — not all providers support it.
   */
  getPermissionStatus?(): Promise<PermissionStatus>
  /**
   * Why the last `getToken()` returned null, when the provider knows. Optional.
   * The hook surfaces it as its `error` instead of registering without a token.
   */
  readonly lastError?: EspressoNotifyError | null
  /**
   * A push token the provider can hand out instead of `refused`, after the server refused a registration of `refused`
   * with 403 `signature_device_mismatch` (a row of another device id holds it). The provider drops what it can (the
   * token of the installation) and reads the token again; it returns `null` when it cannot drop it, when the token it
   * reads is the same one or when it cannot read one. The client registers again once, and only with a different
   * token. Optional: without it the client stops with the typed error.
   */
  renewToken?(refused: string): Promise<PushProviderToken | null>
}

// ─── Concrete PushProvider ────────────────────────────────────────────────────

/**
 * ExpoPushProvider — PushProvider backed by expo-notifications.
 * Mirrors the permission + token acquisition logic from the usePushNotifications
 * hook exactly (same API calls, same mapping).
 *
 * tokenStrategy (default 'expo'):
 *   'expo'   → getExpoPushTokenAsync({ projectId }) → provider 'expo'
 *   'device' → getDevicePushTokenAsync() → provider 'apns' (iOS) or 'fcm' (Android)
 *
 * The EAS project id for the 'expo' strategy comes from `expoProjectId`, else
 * from expo-constants (`expoConfig.extra.eas.projectId`, then
 * `easConfig.projectId`). When expo-constants is present and has neither, the
 * token request is skipped and `lastError.code` is 'EXPO_PROJECT_ID_MISSING'.
 */
export class ExpoPushProvider implements PushProvider {
  private readonly _tokenStrategy: 'expo' | 'device'
  private readonly _expoProjectId?: string
  lastError: EspressoNotifyError | null = null
  /** The last Expo push token this provider handed out; a rotation event delivers only a different one. */
  private _lastExpoToken: string | null = null
  /** The last device token this provider handed out in the 'device' strategy; an event with the same one is an echo. */
  private _lastDeviceToken: string | null = null

  constructor(options?: { tokenStrategy?: 'expo' | 'device'; expoProjectId?: string }) {
    this._tokenStrategy = options?.tokenStrategy ?? 'expo'
    this._expoProjectId = options?.expoProjectId || undefined
  }

  /**
   * string → use it; undefined → expo-constants is absent, let
   * getExpoPushTokenAsync() infer it; null → known to be missing.
   */
  private _resolveExpoProjectId(): string | undefined | null {
    if (this._expoProjectId) return this._expoProjectId
    if (!ExpoConstants) return undefined
    const id = ExpoConstants.expoConfig?.extra?.eas?.projectId ?? ExpoConstants.easConfig?.projectId
    return typeof id === 'string' && id ? id : null
  }

  async requestPermissions(): Promise<PermissionStatus> {
    if (!Notifications) return null
    try {
      const status = mapExpoPermission(await Notifications.requestPermissionsAsync())
      if (status !== 'undetermined' || typeof Notifications.getPermissionsAsync !== 'function') {
        return status
      }
      // The request can resolve before the answer is reflected (e.g. the JS
      // reloaded while the system prompt was open); read the settings again.
      return mapExpoPermission(await Notifications.getPermissionsAsync())
    } catch {
      return null
    }
  }

  async getToken(): Promise<PushProviderToken | null> {
    this.lastError = null
    if (!Notifications) return null
    try {
      if (this._tokenStrategy === 'device') {
        const data = await Notifications.getDevicePushTokenAsync()
        // data.type: 'ios' | 'android' | string; data.data: raw token string
        const provider: 'apns' | 'fcm' = data.type === 'ios' ? 'apns' : 'fcm'
        this._lastDeviceToken = data.data as string
        return { token: data.data as string, provider }
      }
      const projectId = this._resolveExpoProjectId()
      if (projectId === null) {
        this.lastError = new EspressoNotifyError('EXPO_PROJECT_ID_MISSING', EXPO_PROJECT_ID_MISSING_MESSAGE)
        return null
      }
      const data = projectId
        ? await Notifications.getExpoPushTokenAsync({ projectId })
        : await Notifications.getExpoPushTokenAsync()
      this._lastExpoToken = data.data
      return { token: data.data, provider: 'expo' }
    } catch (err: any) {
      this.lastError = err?.code === 'ERR_NOTIFICATIONS_NO_EXPERIENCE_ID'
        ? new EspressoNotifyError('EXPO_PROJECT_ID_MISSING', EXPO_PROJECT_ID_MISSING_MESSAGE)
        : new EspressoNotifyError(
            'PUSH_TOKEN_UNAVAILABLE',
            `[espresso-notify] Could not get a push token: ${err?.message ?? String(err)}`,
          )
      return null
    }
  }

  /**
   * A token other than `refused`, or `null`. `getToken` alone gives the same token back for the same install, so
   * expo-notifications is first asked to drop it (`unregisterForNotificationsAsync`: on Android it deletes the FCM
   * token; on iOS it only unregisters for remote notifications, after which APNs usually gives the same token back and
   * the Expo token follows the installation). The token is then read again and counts only when it differs. `null` when
   * the module has no `unregisterForNotificationsAsync`, when it throws, or when the token did not change.
   */
  async renewToken(refused: string): Promise<PushProviderToken | null> {
    if (!Notifications || typeof Notifications.unregisterForNotificationsAsync !== 'function') return null
    try {
      await Notifications.unregisterForNotificationsAsync()
    } catch {
      return null
    }
    const fresh = await this.getToken()
    return fresh && fresh.token && fresh.token !== refused ? fresh : null
  }

  /**
   * The Expo push token of `device`, the device token that a rotation event delivered. `device` is handed to
   * expo-notifications, which then does not read the device token itself. That read is what must never happen here:
   * expo-notifications emits the token event again after every read, so a listener that reads (with
   * `getDevicePushTokenAsync`, or `getExpoPushTokenAsync` without `devicePushToken`) sets off its own event for ever.
   * `null` when the EAS project id is missing or when Expo does not answer.
   */
  private async _expoTokenFor(device: { type: string; data: string }): Promise<string | null> {
    try {
      const projectId = this._resolveExpoProjectId()
      if (projectId === null) return null
      const data = await Notifications.getExpoPushTokenAsync({ ...(projectId ? { projectId } : {}), devicePushToken: device })
      const token = data?.data
      return typeof token === 'string' && token ? token : null
    } catch {
      return null
    }
  }

  onTokenRefresh(cb: (token: PushProviderToken) => void): () => void {
    try {
      if (!Notifications?.addPushTokenListener) return () => { /* no-op */ }
      let active = true
      // The device token Expo already answered for, the one being asked now, and a count that tells an answer
      // that was overtaken by a newer event. All of it belongs to this subscription.
      let answered: string | null = null
      let asking: string | null = null
      let turn = 0
      const subscription = Notifications.addPushTokenListener((t: any) => {
        const raw = typeof t?.data === 'string' ? t.data : ''
        if (!raw) return
        if (this._tokenStrategy === 'device') {
          // The event that follows our own read of the token carries the token we already handed out.
          if (raw === this._lastDeviceToken) return
          this._lastDeviceToken = raw
          cb({ token: raw, provider: t.type === 'ios' ? 'apns' : 'fcm' })
          return
        }
        // The event carries the raw token of the device (FCM or APNs), which Expo does not accept as an Expo token.
        // Ask Expo for its own token of that device token and report it only when it changed. The same device token
        // is asked once: while the answer is on its way, and after it was given. A failed request is not remembered,
        // so the next event of that token asks again.
        if (raw === asking || (asking === null && raw === answered)) return
        asking = raw
        const mine = ++turn
        void this._expoTokenFor({ type: String(t.type), data: raw }).then((token) => {
          if (mine !== turn) return // a newer event came meanwhile; its answer counts
          asking = null
          if (!active || !token) return
          answered = raw
          if (token === this._lastExpoToken) return
          this._lastExpoToken = token
          cb({ token, provider: 'expo' })
        })
      })
      return () => {
        active = false
        subscription?.remove?.()
      }
    } catch {
      return () => { /* no-op */ }
    }
  }

  async getPermissionStatus(): Promise<PermissionStatus> {
    if (!Notifications) return null
    try {
      return mapExpoPermission(await Notifications.getPermissionsAsync())
    } catch {
      return null
    }
  }
}

// iOS UNAuthorizationStatus values reported by expo-notifications in `ios.status`.
const IOS_AUTHORIZED = 2
const IOS_PROVISIONAL = 3
const IOS_EPHEMERAL = 4

/**
 * Map an expo-notifications permission response. expo-notifications reports
 * `status: 'undetermined'` for iOS provisional and ephemeral authorization, which
 * do deliver notifications, so `ios.status` and `granted` are checked too.
 */
function mapExpoPermission(r: any): PermissionStatus {
  if (!r) return 'undetermined'
  const iosStatus = r.ios?.status
  if (
    r.granted === true ||
    r.status === 'granted' ||
    iosStatus === IOS_AUTHORIZED ||
    iosStatus === IOS_PROVISIONAL ||
    iosStatus === IOS_EPHEMERAL
  ) {
    return 'granted'
  }
  if (r.status === 'denied') return 'denied'
  return 'undetermined'
}

/**
 * BareProvider — PushProvider backed by @react-native-firebase/messaging.
 * Used in bare React Native projects that do NOT use expo-notifications.
 *
 * Token refresh listeners are not added here — that is task #807.
 * Direct APNs token retrieval (messaging().getAPNSToken()) is a future option
 * for pure-APNs use cases but is not implemented here (task #803 scope).
 */
export class BareProvider implements PushProvider {
  async requestPermissions(): Promise<PermissionStatus> {
    if (!FirebaseMessaging) return null

    const ios = RNPlatform?.OS === 'ios'

    if (ios) {
      try {
        // registerDeviceForRemoteMessages is iOS-only; guard in case it is absent
        if (typeof FirebaseMessaging().registerDeviceForRemoteMessages === 'function') {
          await FirebaseMessaging().registerDeviceForRemoteMessages()
        }
      } catch { /* best-effort */ }

      try {
        const status: number = await FirebaseMessaging().requestPermission()
        // Map AuthorizationStatus enum values.
        // Use the constants when available; fall back to numeric literals.
        const AS = FirebaseMessaging.AuthorizationStatus ?? {}
        const AUTHORIZED   = AS.AUTHORIZED   ?? 1
        const PROVISIONAL  = AS.PROVISIONAL  ?? 2
        const DENIED       = AS.DENIED       ?? 0
        // NOT_DETERMINED = AS.NOT_DETERMINED ?? -1 (fallthrough to 'undetermined')

        if (status === AUTHORIZED || status === PROVISIONAL) return 'granted'
        if (status === DENIED) return 'denied'
        return 'undetermined'
      } catch {
        return null
      }
    }

    // Android
    try {
      const version = typeof RNPlatform?.Version === 'number'
        ? RNPlatform.Version
        : parseInt(String(RNPlatform?.Version ?? '0'), 10)

      if (version >= 33 && PermissionsAndroid) {
        // Android 13+ requires explicit POST_NOTIFICATIONS permission
        const result = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
        )
        const GRANTED = PermissionsAndroid.RESULTS?.GRANTED ?? 'granted'
        return result === GRANTED ? 'granted' : 'denied'
      }

      // Android < 13: permission is auto-granted at install time
      return 'granted'
    } catch {
      return null
    }
  }

  async getToken(): Promise<PushProviderToken | null> {
    if (!FirebaseMessaging) return null
    try {
      const token: string = await FirebaseMessaging().getToken()
      if (!token) return null
      return { token, provider: 'fcm' }
    } catch {
      return null
    }
  }

  /**
   * Calls `cb` when Firebase issues a new FCM token. Nothing is registered by itself: with `usePushNotifications` the
   * hook does it, with a bare `PushClient` the app must, in this order: `await client.devices.register({ pushToken,
   * provider: 'fcm' })` with the new token, then set `client.pushToken` to it, then `await client.devices.identify({
   * externalId })` when a user is logged in (a token registered alone is anonymous and a send by `externalId` would not
   * reach it), and only then `client.devices.recordLifecycle('subscription', oldToken, newToken)`.
   */
  onTokenRefresh(cb: (token: PushProviderToken) => void): () => void {
    try {
      if (!FirebaseMessaging) return () => { /* no-op */ }
      const unsubscribe = FirebaseMessaging().onTokenRefresh((token: string) => {
        cb({ token, provider: 'fcm' })
      })
      return typeof unsubscribe === 'function' ? unsubscribe : () => { /* no-op */ }
    } catch {
      return () => { /* no-op */ }
    }
  }

  async getPermissionStatus(): Promise<PermissionStatus> {
    if (!FirebaseMessaging) return null

    const ios = RNPlatform?.OS === 'ios'

    if (ios) {
      try {
        const status: number = await FirebaseMessaging().hasPermission()
        const AS = FirebaseMessaging.AuthorizationStatus ?? {}
        const AUTHORIZED  = AS.AUTHORIZED  ?? 1
        const PROVISIONAL = AS.PROVISIONAL ?? 2
        const DENIED      = AS.DENIED      ?? 0

        if (status === AUTHORIZED || status === PROVISIONAL) return 'granted'
        if (status === DENIED) return 'denied'
        return 'undetermined'
      } catch {
        return null
      }
    }

    // Android — check runtime version
    try {
      const version = typeof RNPlatform?.Version === 'number'
        ? RNPlatform.Version
        : parseInt(String(RNPlatform?.Version ?? '0'), 10)

      if (version >= 33 && PermissionsAndroid) {
        const GRANTED = PermissionsAndroid.RESULTS?.GRANTED ?? 'granted'
        const result = await PermissionsAndroid.check(
          PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
        )
        // check() returns boolean on some RN versions, string on others
        return (result === true || result === GRANTED) ? 'granted' : 'denied'
      }

      // Android < 13: permission is auto-granted at install time
      return 'granted'
    } catch {
      return null
    }
  }
}

/**
 * Resolves the appropriate PushProvider:
 * 1. ExpoPushProvider when expo-notifications is present.
 * 2. BareProvider when expo absent but @react-native-firebase/messaging is present.
 * 3. null — no provider available.
 *
 * Explicit provider override + display auto-detection are task #805.
 */
export function resolvePushProvider(options?: { tokenStrategy?: 'expo' | 'device'; expoProjectId?: string }): PushProvider | null {
  if (Notifications) {
    return new ExpoPushProvider(options)
  }
  if (FirebaseMessaging) {
    return new BareProvider()
  }
  return null
}

/**
 * The opt-out of a user from one notification category: `optedOut: true` stops
 * the sends of that category to the user, `false` puts the user back in it.
 */
export interface NotificationPreference {
  categoryIdentifier: string;
  optedOut: boolean;
}

export interface PushUser {
  pushToken: string;
  platform: "ios" | "android";
  /** Push provider discriminator. Sent to the backend so it can route the token correctly. */
  provider?: 'expo' | 'fcm' | 'apns';
  deviceId?: string;
  appVersion?: string;
  osVersion?: string;
  /** The brand of the device (`Samsung`), auto-collected when the app has `expo-device`. */
  deviceBrand?: string;
  /** The model of the device (`Galaxy S23`), auto-collected when the app has `expo-device`. */
  deviceModel?: string;
  user?: {
    name: string;
    externalId: string;
    /**
     * The proof of identity: a JWT (ES256) signed by YOUR backend for this user, with the
     * `externalId` as `sub` and the public id of the project as `aud` (the private key never
     * goes into the app). Sent as `identity_token`. Needed when the project asks for the proof.
     * When the server answers that it expired and the client has an `identityTokenProvider`,
     * the client asks it for a new one and repeats the call once.
     */
    identityToken?: string;
  };
  metadata?: Record<string, unknown>;
}

/**
 * Gives the client a new identity token for a user: your app asks YOUR backend, which signs it. The client calls
 * it with the `externalId` when the server answers 401 `identity_token_expired`, once per expired call (calls of the
 * same user that expire together share one call), and repeats the call once with what it returns.
 */
export type IdentityTokenProvider = (externalId: string) => Promise<string>;

const API_URL = "__ESPRESSO_API_URL__";

// ─── Adapter interfaces ────────────────────────────────────────────────────────

/**
 * Transport abstraction — seam for #410 (custom fetch / mock in tests).
 * Default implementation: FetchTransport (fetch + Bearer auth + error wrapping).
 */
export interface Transport {
  request(path: string, options?: RequestInit): Promise<unknown>;
}

/**
 * Device info abstraction — seam for #803/#804 (bare-RN / Firebase adapters).
 * Default implementation: ExpoDeviceInfo (expo-localization/application/device).
 * ExpoDeviceInfo self-degrades to empty values when Expo device APIs are absent.
 */
export interface DeviceInfoAdapter {
  collect(): {
    meta: Record<string, string>;
    appVersion?: string;
    osVersion?: string;
    deviceBrand?: string;
    deviceModel?: string;
  };
}

/**
 * Category definition passed to DisplayAdapter.setCategories().
 */
export interface CategoryDef {
  identifier: string;
  actions: Array<{
    identifier: string;
    buttonTitle: string;
    opensAppToForeground?: boolean;
    isDestructive?: boolean; input?: boolean; inputButtonTitle?: string; inputPlaceholder?: string; // a reply action: the text field, the title of its send button (the buttonTitle when absent) and its placeholder
  }>;
}

/**
 * Display adapter abstraction — seam for #811 (onReceived/onDismissed).
 * Handles notification response listening and category registration.
 */
export interface DisplayAdapter {
  /** Subscribe to notification tap/action events. Returns an unsubscribe function. */
  onResponse(cb: (info: { notificationId?: string | number; actionId?: string }) => void): () => void;
  /**
   * Like `onResponse`, with the push data, the tap that launched the app, and the dismiss action. The client uses
   * it for the tracking of `opened` and for `onNotificationOpened` when the adapter has it, and `onResponse`
   * otherwise (an adapter written before it existed keeps working, with an empty `data`).
   */
  onOpened?(cb: (info: OpenedInfo) => void): () => void;
  /**
   * Subscribe to notification delivery/display events (foreground).
   * Returns an unsubscribe function. (#811)
   */
  onReceived(cb: (info: { notificationId?: string | number }) => void): () => void;
  /**
   * Subscribe to notification dismissed events.
   * Returns an unsubscribe function. (#811)
   */
  onDismissed(cb: (info: { notificationId?: string | number }) => void): () => void;
  /** Subscribe to silent pushes (data only, no title and no body). Optional: an adapter without it never reports one. */
  onSilent?(cb: (event: SilentPushEvent) => void): () => void;
  /**
   * Sets the number on the app icon (0 clears it). Optional: an adapter without it leaves `devices.setBadgeCount` and
   * `clearBadgeOnOpen` with nothing to do. Resolves to whether the platform took the number.
   */
  setBadgeCount?(count: number): Promise<boolean>;
  /**
   * Removes the delivered notifications that carry an Espresso Notify id, and only those (`clearNotificationsOnOpen`).
   * Optional, like `setBadgeCount`.
   */
  dismissDelivered?(): Promise<void>;
  /** Whether this adapter can register notification categories in the current env. */
  supportsCategories(): boolean;
  /** Register notification categories on the device. */
  setCategories(categories: CategoryDef[]): Promise<void>;
}

/**
 * What a DisplayAdapter reports for one tap (`DisplayAdapter.onOpened`).
 */
export interface OpenedInfo {
  notificationId?: string | number;
  /** The id of the action button, or the default action of the library for a tap on the notification itself. */
  actionId?: string;
  /** The push data. Empty when the library gave none. */
  data?: Record<string, unknown>;
  /** True for the tap that launched the app from the closed state. */
  coldStart?: boolean;
  /** True for the dismiss action: tracked as before, but not a tap for the app. */
  dismissed?: boolean; replyText?: string; /* the text typed into a reply action: it stays on the device, never sent, never logged */ category?: string; // the category of the notification (Expo: categoryIdentifier): the push_open trigger of the in-app messages reads it
}

/**
 * What the app receives for a tap on a notification (`onNotificationOpened`).
 */
export interface NotificationOpenedEvent {
  /** The Espresso Notify id of the notification, from `data.notificationId`. */
  notificationId?: string | number;
  /** The data of the push: the `payload` of the send plus `notificationId`. */
  data: Record<string, unknown>;
  /** The `url` key of the data, when it is a non-empty string. Opened only if `handleDeepLinks` allows it. */
  url?: string;
  /** The id of the action button that was tapped; `undefined` for a tap on the notification itself. */
  actionId?: string; replyText?: string; // the text the person typed into a reply action; `undefined` for every other tap. It never leaves the device.
}

export type NotificationOpenedHandler = (event: NotificationOpenedEvent) => void | Promise<void>;

// ─── SHA-256 (pure TypeScript, no native deps) ───────────────────────────────

/**
 * Pure-TypeScript SHA-256 over an array of bytes.
 * Returns a 32-byte Uint8Array.
 * @internal
 */
function _sha256Bytes(bytes: Uint8Array): Uint8Array {
  // SHA-256 constants: first 32 bits of fractional parts of cube roots of first 64 primes
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5,
    0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc,
    0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
    0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3,
    0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5,
    0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);

  // Initial hash values: first 32 bits of fractional parts of square roots of first 8 primes
  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  // Pre-processing: adding padding bits
  const msgLen = bytes.length;
  const bitLen = msgLen * 8;

  // Padded length: message + 0x80 + zeros + 8-byte big-endian length
  // Must be a multiple of 64 bytes
  const padded = new Uint8Array(((msgLen + 9 + 63) & ~63));
  padded.set(bytes);
  padded[msgLen] = 0x80;
  // Write 64-bit big-endian bit length at the end
  // JavaScript bitwise ops work on 32-bit; handle high/low 32-bit halves
  const bitLenHigh = Math.floor(bitLen / 0x100000000);
  const bitLenLow  = bitLen >>> 0;
  const dv = new DataView(padded.buffer);
  dv.setUint32(padded.length - 8, bitLenHigh, false);
  dv.setUint32(padded.length - 4, bitLenLow, false);

  // Process each 512-bit (64-byte) chunk
  const w = new Uint32Array(64);
  for (let offset = 0; offset < padded.length; offset += 64) {
    // Prepare message schedule
    for (let i = 0; i < 16; i++) {
      w[i] = dv.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      // Sigma-0 and sigma-1 for message schedule — >>> 0 to keep unsigned
      const s0 = (_rotr32(w[i - 15], 7) ^ _rotr32(w[i - 15], 18) ^ (w[i - 15] >>> 3)) >>> 0;
      const s1 = (_rotr32(w[i - 2], 17) ^ _rotr32(w[i - 2], 19) ^ (w[i - 2] >>> 10)) >>> 0;
      // Split the 4-operand sum to avoid intermediate overflow beyond 2^53
      w[i] = ((w[i - 16] + s0) >>> 0) + ((w[i - 7] + s1) >>> 0);
      w[i] = w[i] >>> 0;
    }

    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;

    for (let i = 0; i < 64; i++) {
      // Sigma-1(e) — >>> 0 to keep unsigned
      const S1  = (_rotr32(e, 6) ^ _rotr32(e, 11) ^ _rotr32(e, 25)) >>> 0;
      // Ch(e, f, g) — >>> 0 to keep unsigned
      const ch  = ((e & f) ^ (~e & g)) >>> 0;
      // tmp1 = h + S1 + ch + K[i] + w[i] — split to avoid overflow beyond 2^53
      const tmp1 = (((h + S1) >>> 0) + ((ch + K[i]) >>> 0) + w[i]) >>> 0;
      // Sigma-0(a) — >>> 0 to keep unsigned
      const S0  = (_rotr32(a, 2) ^ _rotr32(a, 13) ^ _rotr32(a, 22)) >>> 0;
      // Maj(a, b, c) — >>> 0 to keep unsigned
      const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
      const tmp2 = (S0 + maj) >>> 0;

      h = g; g = f; f = e;
      e = (d + tmp1) >>> 0;
      d = c; c = b; b = a;
      a = (tmp1 + tmp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  const digest = new Uint8Array(32);
  const out = new DataView(digest.buffer);
  out.setUint32(0,  h0, false);
  out.setUint32(4,  h1, false);
  out.setUint32(8,  h2, false);
  out.setUint32(12, h3, false);
  out.setUint32(16, h4, false);
  out.setUint32(20, h5, false);
  out.setUint32(24, h6, false);
  out.setUint32(28, h7, false);
  return digest;
}

/** Right-rotate a 32-bit integer. @internal */
function _rotr32(x: number, n: number): number {
  return ((x >>> n) | (x << (32 - n))) >>> 0;
}

/**
 * Encode a string as UTF-8 bytes (portable, no native dep).
 * @internal
 */
function _toUtf8Bytes(s: string): Uint8Array {
  // TextEncoder is available in Node ≥11 (ts-jest env) and modern RN (Hermes).
  // Fallback for environments where it's absent.
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(s);
  }
  // Manual UTF-8 encoding fallback
  const bytes: number[] = [];
  for (let i = 0; i < s.length; i++) {
    let c = s.charCodeAt(i);
    if (c < 0x80) {
      bytes.push(c);
    } else if (c < 0x800) {
      bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    } else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
      // Surrogate pair
      const next = s.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        c = 0x10000 + ((c - 0xd800) << 10) + (next - 0xdc00);
        bytes.push(
          0xf0 | (c >> 18),
          0x80 | ((c >> 12) & 0x3f),
          0x80 | ((c >> 6) & 0x3f),
          0x80 | (c & 0x3f),
        );
        i++;
      }
    } else {
      bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
  }
  return new Uint8Array(bytes);
}

/**
 * SHA-256 over the raw bytes of `input` (interpreted as a Latin-1 byte string
 * — each char code is one byte, 0-255). Used when the input is already binary
 * data encoded as a string. Returns lowercase hex digest.
 * @internal
 */
export function sha256Hex(input: string): string {
  const bytes = new Uint8Array(input.length);
  for (let i = 0; i < input.length; i++) {
    bytes[i] = input.charCodeAt(i) & 0xff;
  }
  return _bytesToHex(_sha256Bytes(bytes));
}

/**
 * SHA-256 over the UTF-8 encoding of `input`. Returns lowercase hex digest.
 * Use this for request body strings (which may contain non-ASCII).
 * @internal
 */
export function sha256HexUtf8(input: string): string {
  return _bytesToHex(_sha256Bytes(_toUtf8Bytes(input)));
}

/**
 * Base64 of the SHA-256 of the UTF-8 bytes of a server challenge: the `clientDataHash` that App Attest binds into
 * the attestation. The backend hashes the same bytes (`sha256(challenge)`) to check it.
 * @internal
 */
function _challengeHashBase64(challenge: string): string {
  const digest = _sha256Bytes(_toUtf8Bytes(challenge));
  let binary = '';
  for (let i = 0; i < digest.length; i++) binary += String.fromCharCode(digest[i]);
  return _toBase64(binary);
}

/**
 * Base64 (standard alphabet, padded) to bytes; null when the text is not base64. It is as strict as the backend's decoder,
 * so a key that one cannot read the other cannot read either (the kid is then empty on both sides). @internal
 */
function _fromBase64Bytes(input: string): Uint8Array | null {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  if (input.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(input)) return null;
  const text = input.replace(/=+$/, '');
  const out: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (let i = 0; i < text.length; i++) {
    const value = alphabet.indexOf(text[i]);
    if (value < 0) return null;
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((buffer >> bits) & 0xff);
      buffer &= (1 << bits) - 1;
    }
  }
  return new Uint8Array(out);
}

/**
 * The client data an App Attest proof is built over: the challenge, the device id and the kid of the signing key,
 * each on its own line. The kid is the lowercase hex SHA-256 of the SPKI DER bytes of the ecdsa_p256 public key
 * (base64 in `signingPublicKey`), and empty when the device has no such key. The backend rebuilds the same bytes
 * from the body of `/v1/attest/verify` and the key it holds for the device, so a proof made for one device and key
 * does not verify for another.
 * @internal
 */
function _attestClientData(challenge: string, deviceId: string, signingPublicKey: string | null): string {
  const der = signingPublicKey ? _fromBase64Bytes(signingPublicKey) : null;
  const kid = der && der.length > 0 ? _bytesToHex(_sha256Bytes(der)) : '';
  return challenge + '\n' + deviceId + '\n' + kid;
}

/** Convert a byte array to a lowercase hex string. @internal */
function _bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += (bytes[i] >> 4).toString(16) + (bytes[i] & 0xf).toString(16);
  }
  return hex;
}

// ─── Canonical request & query sorting (#813) ─────────────────────────────────

/**
 * URL-decode a single query component the way Go's `url.ParseQuery` does:
 * `+` is decoded to a space, and `%XX` sequences to their byte values.
 * Falls back to the raw input if the string contains an invalid `%`-escape
 * (matching Go's lenient behaviour of leaving such input untouched rather than
 * throwing). @internal
 */
function _queryDecode(s: string): string {
  try {
    return decodeURIComponent(s.replace(/\+/g, ' '));
  } catch {
    return s;
  }
}

/**
 * URL-encode a single query component to be byte-compatible with Go's
 * `url.QueryEscape` (used by `url.Values.Encode`). `encodeURIComponent` already
 * leaves exactly `A-Za-z0-9-_.!~*'()` unescaped; Go leaves only
 * `A-Za-z0-9-_.~` (plus `+` for space). So we additionally:
 *   (a) turn `%20` into `+`, and
 *   (b) percent-encode the five chars Go escapes but encodeURIComponent keeps:
 *       `!  *  '  (  )`.
 * @internal
 */
function _queryEncode(s: string): string {
  return encodeURIComponent(s)
    .replace(/%20/g, '+')
    .replace(/!/g, '%21')
    .replace(/\*/g, '%2A')
    .replace(/'/g, '%27')
    .replace(/\(/g, '%28')
    .replace(/\)/g, '%29');
}

/**
 * Sort a raw query string and re-encode it so the result is byte-for-byte
 * identical to the server's `reqsign.SortRawQuery` (which delegates to Go's
 * `url.Values.Encode`). Returns "" for an empty/missing query string.
 *
 * Algorithm (mirrors `reqsign.SortRawQuery` byte-for-byte):
 *   1. Strip a leading "?"; an empty remainder yields "".
 *   2. Split on "&", dropping empty segments. Each segment splits on the FIRST
 *      "=" into key/value (a segment with no "=" has an empty value).
 *   3. URL-decode key and value (so encoding differences normalise).
 *   4. Group values by key; sort each key's values ascending (codepoint), then
 *      sort the keys ascending (codepoint).
 *   5. Re-encode each key/value with a Go-`QueryEscape`-compatible encoder and
 *      emit "key=value" pairs joined by "&".
 *
 * Note: no current SDK endpoint sends a query string, so this is correctness
 * insurance for future signed GETs.
 * @internal
 */
export function sortQuery(rawQuery: string): string {
  const q = rawQuery.replace(/^\?/, '');
  if (!q) return '';

  // Group decoded values by decoded key.
  const groups = new Map<string, string[]>();
  for (const segment of q.split('&')) {
    if (segment.length === 0) continue;
    const eq = segment.indexOf('=');
    const rawKey = eq === -1 ? segment : segment.slice(0, eq);
    const rawVal = eq === -1 ? '' : segment.slice(eq + 1);
    const key = _queryDecode(rawKey);
    const val = _queryDecode(rawVal);
    const bucket = groups.get(key);
    if (bucket) bucket.push(val);
    else groups.set(key, [val]);
  }
  if (groups.size === 0) return '';

  // Sort keys ascending (codepoint), and each key's values ascending.
  const keys = Array.from(groups.keys()).sort();
  const out: string[] = [];
  for (const key of keys) {
    const encKey = _queryEncode(key);
    const values = groups.get(key)!.slice().sort();
    for (const val of values) {
      out.push(`${encKey}=${_queryEncode(val)}`);
    }
  }
  return out.join('&');
}

/**
 * Build the canonical string for request signing.
 *
 * Field order (MUST match server byte-for-byte):
 *   method\npath\nsortedQuery\nbodySHA256Hex\ntimestamp\nnonce\ndeviceId
 *
 * @param method        - HTTP method (e.g. "POST")
 * @param path          - URL path only (e.g. "/v1/devices/register")
 * @param sortedQuery   - Sorted+re-encoded query string ("" when none)
 * @param bodySHA256Hex - Lowercase hex SHA-256 of the raw request body
 * @param timestamp     - Unix seconds as string
 * @param nonce         - Random nonce string
 * @param deviceId      - Per-install device ID
 * @internal
 */
export function buildCanonical(
  method: string,
  path: string,
  sortedQuery: string,
  bodySHA256Hex: string,
  timestamp: string,
  nonce: string,
  deviceId: string,
): string {
  return [method, path, sortedQuery, bodySHA256Hex, timestamp, nonce, deviceId].join('\n');
}

// ─── KeyStore abstraction (#813) ──────────────────────────────────────────────

/**
 * KeyStore — persistent key-value storage for signing identity.
 * Implementations: ExpoSecureKeyStore (expo-secure-store), AsyncStorageKeyStore
 * (@react-native-async-storage/async-storage), MemoryKeyStore (last fallback).
 */
export interface KeyStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  /**
   * Deletes the value of `key`. Optional: a store without it is wiped by writing an empty text, which every reader of
   * these keys treats as no value. `wipeLocalData` uses it. @internal
   */
  removeItem?(key: string): Promise<void>;
  /**
   * The storage object this store reads and writes (for example the `expo-secure-store` module). Two `KeyStore` objects
   * over one storage name the same object here, so the SDK knows they hold one device id; without it a store stands for
   * itself. @internal
   */
  readonly backing?: object;
}

/** In-memory KeyStore — used in tests and as the last fallback, when no persistent store is installed. */
export class MemoryKeyStore implements KeyStore {
  private readonly _store: Map<string, string> = new Map();

  async getItem(key: string): Promise<string | null> {
    return this._store.get(key) ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    this._store.set(key, value);
  }

  /** @internal */
  async removeItem(key: string): Promise<void> {
    this._store.delete(key);
  }
}

/** ExpoSecureKeyStore — wraps expo-secure-store (optional peer dep). */
export class ExpoSecureKeyStore implements KeyStore {
  private readonly _secureStore: {
    getItemAsync(key: string): Promise<string | null>;
    setItemAsync(key: string, value: string): Promise<void>;
    deleteItemAsync?(key: string): Promise<void>;
  };

  constructor(secureStore: {
    getItemAsync(key: string): Promise<string | null>;
    setItemAsync(key: string, value: string): Promise<void>;
    deleteItemAsync?(key: string): Promise<void>;
  }) {
    this._secureStore = secureStore;
  }

  /** The `expo-secure-store` module itself: two wrappers of it are one storage. @internal */
  get backing(): object {
    return this._secureStore;
  }

  async getItem(key: string): Promise<string | null> {
    return this._secureStore.getItemAsync(key);
  }

  async setItem(key: string, value: string): Promise<void> {
    await this._secureStore.setItemAsync(key, value);
  }

  /** @internal */
  async removeItem(key: string): Promise<void> {
    if (typeof this._secureStore.deleteItemAsync === 'function') await this._secureStore.deleteItemAsync(key);
    else await this._secureStore.setItemAsync(key, '');
  }
}

// ─── Signer abstraction (#813) ────────────────────────────────────────────────

/**
 * Signer — wraps react-native-secure-sign for hardware-bound ECDSA-P256 key ops.
 * All methods are null/throw-safe; `isSupported()` lets callers gate on hardware support.
 */
export interface Signer {
  /** Generate a new ECDSA-P256 key pair identified by keyId. Returns base64 SPKI public key. */
  generate(keyId: string): Promise<string>;
  /** Sign dataBase64 (base64-encoded data) with the key identified by keyId. Returns base64 P1363 sig. */
  sign(keyId: string, dataBase64: string): Promise<string>;
  /** Retrieve the stored public key for keyId, or null if not found. */
  getPublicKey(keyId: string): Promise<string | null>;
  /** Returns true when the device/platform supports hardware key storage. */
  isSupported(): Promise<boolean>;
  /**
   * Deletes the key pair identified by keyId. Optional: a signer without it leaves the key in the hardware, and the next
   * `generate` for the same id replaces it. `wipeLocalData` uses it. @internal
   */
  deleteKey?(keyId: string): Promise<void>;
}

/**
 * AsyncStorageKeyStore — wraps @react-native-async-storage/async-storage (optional peer dep).
 * The KeyStore holds only the device id and the PUBLIC key of request signing (the private
 * key stays inside the native signer), so it does not need secure storage; it needs to
 * survive a cold start, so the device id does not change on every launch.
 */
export class AsyncStorageKeyStore implements KeyStore {
  constructor(
    private readonly _storage: {
      getItem(key: string): Promise<string | null>;
      setItem(key: string, value: string): Promise<unknown>;
      removeItem?(key: string): Promise<unknown>;
    },
  ) {}

  /** The async-storage module itself: two wrappers of it are one storage. @internal */
  get backing(): object {
    return this._storage;
  }

  async getItem(key: string): Promise<string | null> {
    return this._storage.getItem(key);
  }

  async setItem(key: string, value: string): Promise<void> {
    await this._storage.setItem(key, value);
  }

  /** @internal */
  async removeItem(key: string): Promise<void> {
    if (typeof this._storage.removeItem === 'function') await this._storage.removeItem(key);
    else await this._storage.setItem(key, '');
  }
}

// ─── Optional peers, required once when this module loads (BUG-4) ─────────────
//
// An optional peer is required HERE, at the top level of the module, inside a `try`, and never from a function that
// runs later. Metro gives the `require` of a package that is not installed a module id and defines nothing under it,
// so loading that id throws "Requiring unknown module". While a module factory runs, Metro's runtime lets the
// module's own `try/catch` see that error. A `require` made later, from a function the app calls after the bundle has
// loaded, runs outside that guard: the runtime passes the error to `ErrorUtils.reportFatalError` before any
// `try/catch` of ours sees it, and a Hermes release build aborts. The `try` also makes Metro treat the package as
// optional, so the bundle builds without it. `optional-peers-load.test.ts` holds both rules.
let OptSecureStore: any = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  OptSecureStore = require('expo-secure-store');
} catch { /* not installed */ }
let OptAsyncStorage: any = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  OptAsyncStorage = require('@react-native-async-storage/async-storage');
} catch { /* not installed */ }
let OptSecureSign: any = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  OptSecureSign = require('react-native-secure-sign');
} catch { /* not installed */ }
let OptIosAppAttest: any = null;
try {
  // Static specifier: Metro resolves only string-literal requires.
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  OptIosAppAttest = require('react-native-ios-appattest');
} catch { /* not installed */ }
let OptAppCheck: any = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  OptAppCheck = require('@react-native-firebase/app-check');
} catch { /* not installed */ }

/**
 * Resolve the KeyStore: expo-secure-store, else AsyncStorage (both persist across cold starts), else `null`.
 * The SDK never signs with a key store that lives in memory only: the device id and the public key it would hold
 * change on every cold start, so each start would be a new signing identity (AD-298, Q22). With `null` the caller
 * leaves request signing off and logs `_logSigningStorageMissing`.
 */
function resolveKeyStore(): KeyStore | null {
  const SecureStore = OptSecureStore;
  if (SecureStore?.getItemAsync && SecureStore?.setItemAsync) {
    return new ExpoSecureKeyStore(SecureStore);
  }
  const storage = OptAsyncStorage?.default ?? OptAsyncStorage;
  if (storage?.getItem && storage?.setItem) {
    return new AsyncStorageKeyStore(storage);
  }
  return null;
}

let _signingStorageMissingLogged = false;
/**
 * One error per process when `enableSigning` is on and neither `expo-secure-store` nor
 * `@react-native-async-storage/async-storage` is installed: the client then signs nothing and sends no
 * `signing_public_key`. Silent under Jest (`NODE_ENV` `test`), like the warning it replaces.
 */
function _logSigningStorageMissing(): void {
  if (_signingStorageMissingLogged) return;
  _signingStorageMissingLogged = true;
  if (process.env.NODE_ENV === 'test') return;
  console.error(
    '[espresso-notify] enableSigning is on but neither expo-secure-store nor @react-native-async-storage/async-storage is ' +
    'installed, so the device id and the signing key cannot be kept between app starts. The SDK signs no request and sends ' +
    'no signing key; a project that requires signing refuses these calls. Install one of them to sign.',
  );
}

/** Resolve the Signer: wraps react-native-secure-sign, returns null when absent. */
function resolveSecureSign(): Signer | null {
  try {
    const mod = OptSecureSign?.default ?? OptSecureSign;
    if (!mod) return null;
    return {
      async generate(keyId: string): Promise<string> {
        // react-native-secure-sign 0.0.2 exports `generate(keyId, options?)`, which resolves to the public key.
        // Its default, when options are left out, is a key that asks for the user's biometrics on every use (Android);
        // the SDK signs requests in the background, with nobody to ask, so it says no.
        return mod.generate(keyId, { requireUserAuthentication: false });
      },
      async sign(keyId: string, dataBase64: string): Promise<string> {
        return mod.sign(keyId, dataBase64);
      },
      async getPublicKey(keyId: string): Promise<string | null> {
        try {
          return await mod.getPublicKey(keyId);
        } catch {
          return null;
        }
      },
      async isSupported(): Promise<boolean> {
        try {
          return !!(await mod.checkHardwareSupport());
        } catch {
          return false;
        }
      },
      ...(typeof mod.deleteKey === 'function'
        ? { async deleteKey(keyId: string): Promise<void> { await mod.deleteKey(keyId); } }
        : {}),
    };
  } catch {
    return null;
  }
}

// ─── Crypto-random device ID generation (#813) ────────────────────────────────

/**
 * Generate a random hex string of `byteLen` bytes: the device id (16 bytes) and the nonce of a signed request (8).
 *
 * Hermes has no `crypto.getRandomValues`, so the bytes come from the first of these that the app has:
 *   1. `crypto.getRandomValues`;
 *   2. the `randomBytes` of the SDK's own native module (`SecureRandom` on Android, `SecRandomCopyBytes` on iOS);
 *   3. `expo-crypto`;
 *   4. `Math.random`, with one warning per app run (reduced entropy), only when none of the above exists.
 *
 * A source that throws, rejects or answers the wrong size (the module's answer must be exactly `2 x byteLen` lowercase
 * hex characters) hands over to the next one, so a wrong answer never becomes an id. The text of the warning carries no
 * value of the caller. The function is asynchronous because the native module answers with a promise; both callers are
 * already asynchronous. An id that is stored is read back and never drawn again. The sources and the order are in
 * `random.ts`.
 *
 * Callers: `_stableDeviceId` (the install id, created once and stored) and `SigningTransport.request` (the nonce). A
 * failing source never blocks a request, because the last resort always answers. Event ids and the session id of the
 * registration tracker are not secrets and keep their own synchronous fallback.
 * @internal
 */
function _randomHex(byteLen: number): Promise<string> {
  return randomHex(byteLen);
}

// ─── Base64 encoding for canonical string (#813) ──────────────────────────────

/**
 * Encode a string to base64. Works in both Node (Buffer) and browser/RN (btoa).
 * @internal
 */
function _toBase64(input: string): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(input, 'binary').toString('base64');
  }
  if (typeof btoa !== 'undefined') {
    return btoa(input);
  }
  // Manual base64 — last resort
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let result = '';
  const bytes = _toUtf8Bytes(input);
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = bytes[i + 1] ?? 0;
    const b2 = bytes[i + 2] ?? 0;
    result += chars[b0 >> 2];
    result += chars[((b0 & 3) << 4) | (b1 >> 4)];
    result += i + 1 < bytes.length ? chars[((b1 & 0xf) << 2) | (b2 >> 6)] : '=';
    result += i + 2 < bytes.length ? chars[b2 & 0x3f] : '=';
  }
  return result;
}

// ─── Signing session (#813) ───────────────────────────────────────────────────

const SIGNING_KEY_ID   = 'espresso-signing-key';

/**
 * Every key the SDK writes to the storage of the app. `wipeLocalData` deletes each of them, the install id and the public
 * key of request signing once the server confirmed the erase (the test enumerates this constant, so a key added here
 * without a deletion fails it). A value that ends in `.` is a prefix: the real key
 * follows it (the offline queue adds the project id, the device id and the chunk number).
 * @internal
 */
export const RN_STORAGE_KEYS = {
  deviceId: 'espresso.deviceId',
  signingPublicKey: 'espresso.signingPublicKey',
  eventQueue: 'espresso.eventQueue.',
  registration: 'espresso.registration.',
  // The switch of user (src/user-links.ts): a hash of the linked user, and the push tokens still to unlink from the
  // previous one. The mark goes with a confirmed erase only.
  linkedUser: 'espresso.linkedUser.', unlinkPending: 'espresso.unlinkPending.',
  consent: 'espresso.consent', inApp: 'esp.inapp.', // the prefix of src/inapp/keys.ts (a test keeps the two equal)
} as const;

/**
 * The key that `wipeLocalData` keeps on purpose: the choice of `disableSDK` holds until `enableSDK`, an erase included
 * (the iOS and Android SDKs do the same). @internal
 */
export const RN_KEPT_STORAGE_KEYS = {
  disabled: 'espresso.disabled',
} as const;

/** How long the erase of `wipeLocalData` waits for its answer before it counts as not confirmed (30 s). @internal */
const DEVICE_ERASE_TIMEOUT_MS = 30_000;

const SIGNING_DEVICE_ID_KEY = RN_STORAGE_KEYS.deviceId;
const SIGNING_PUBKEY_KEY    = RN_STORAGE_KEYS.signingPublicKey;

/** Deletes a key of a store; a store without `removeItem` gets an empty text, which no reader takes for a value. @internal */
async function _forgetKey(store: KeyStore, key: string): Promise<void> {
  if (typeof store.removeItem === 'function') await store.removeItem(key);
  else await store.setItem(key, '');
}

/**
 * SigningSession — lazy-initialized per-install identity.
 * Generates + persists deviceId and ECDSA-P256 key pair on first use.
 * @internal
 */
class SigningSession {
  private _deviceId: string | null = null;
  private _publicKey: string | null = null;
  private _initialized = false;

  constructor(
    private readonly _keyStore: KeyStore,
    private readonly _signer: Signer,
  ) {}

  async ensureInitialized(): Promise<void> {
    if (this._initialized) return;
    this._initialized = true;

    // Restore or generate deviceId (CREATE-ONLY: once set, never overwrite)
    // (the offline queue reads the same id through the same promise: see `_stableDeviceId`)
    this._deviceId = await _stableDeviceId(this._keyStore);

    // Restore or generate signing key pair
    let pubKey = await this._keyStore.getItem(SIGNING_PUBKEY_KEY);
    if (!pubKey) {
      try {
        pubKey = await this._signer.generate(SIGNING_KEY_ID);
        await this._keyStore.setItem(SIGNING_PUBKEY_KEY, pubKey);
      } catch {
        pubKey = null;
      }
    }
    this._publicKey = pubKey;
  }

  get deviceId(): string | null { return this._deviceId; }
  get publicKey(): string | null { return this._publicKey; }

  /** Forgets the id and the key held in memory, so the next use makes new ones (after `wipeLocalData`). */
  reset(): void {
    this._deviceId = null;
    this._publicKey = null;
    this._initialized = false;
  }
}

// ─── Device attestation (#814) ────────────────────────────────────────────────

/**
 * Result of a successful native attestation. The discriminator `provider` tells
 * the backend which verification path to run:
 *   - 'apple-appattest' → iOS App Attest. `keyId` = base64(SHA256(pubkey)),
 *     `attestation` = base64 CBOR attestation object.
 *   - 'play-integrity'  → Android Play Integrity (via Firebase App Check).
 *     `appCheckToken` = the App Check JWT.
 */
export interface AttestationResult {
  provider: 'apple-appattest' | 'play-integrity';
  /** iOS only — base64(SHA256(public key)) returned by the native module. */
  keyId?: string;
  /** iOS only — base64-encoded CBOR attestation object. */
  attestation?: string;
  /** Android only — Firebase App Check token (Play Integrity backed). */
  appCheckToken?: string;
}

/**
 * AttestationProvider — seam for #814 device attestation.
 *
 * Mirrors the request-signing (#813) `Signer` seam: the native module is an
 * integrator-supplied OPTIONAL peer dep. The SDK never hard-requires it; when a
 * provider is unavailable `isSupported()` returns false and `Devices.attest()`
 * degrades gracefully (no throw, no network call).
 *
 * Concrete implementations: NullAttestationProvider (always unsupported),
 * ExpoAppAttestProvider (iOS), FirebaseAppCheckProvider (Android).
 */
export interface AttestationProvider {
  /** Whether this device/platform can produce an attestation right now. */
  isSupported(): boolean | Promise<boolean>;
  /**
   * Run the native attestation flow for the given server challenge.
   * Returns the provider-specific material the backend's /v1/attest/verify needs.
   */
  attest(challenge: string): Promise<AttestationResult>;
  /**
   * Optional. The same flow with the proof bound to this device and its signing key: `clientData` is the challenge,
   * the device id and the kid of the signing key, one per line, and the provider builds its proof over it instead of
   * over the challenge alone (App Attest does). `Devices.attest()` calls this when the provider has it and calls
   * `attest(challenge)` when it does not; a proof built over the challenge alone still verifies, but in a project in
   * the hard attestation mode it counts toward the per-network limit.
   */
  attestBound?(challenge: string, clientData: string): Promise<AttestationResult>;
}

/**
 * NullAttestationProvider — no-op provider. `isSupported()` is always false, so
 * `Devices.attest()` short-circuits to `{ attested: false }`. Used when neither
 * the iOS nor the Android native module is available (e.g. web/test/Expo Go).
 */
export class NullAttestationProvider implements AttestationProvider {
  isSupported(): boolean {
    return false;
  }
  async attest(_challenge: string): Promise<AttestationResult> {
    throw new Error('[espresso-notify] attestation is not supported on this device');
  }
}

/**
 * ExpoAppAttestProvider — iOS App Attest provider.
 *
 * Like `react-native-secure-sign` (#813), the underlying native module is an
 * integrator-supplied OPTIONAL peer dependency: the SDK lazy-requires it and
 * degrades gracefully (provider resolves to Null) when it is absent. The default
 * module is `react-native-ios-appattest`, loaded with a static `require` so Metro
 * can resolve it. To use another App Attest package, import it in your app and
 * pass it as `nativeModule` (a module name computed at runtime never resolves
 * under Metro).
 *
 * The expected native surface is the one `react-native-ios-appattest` exports:
 *   generateKeys(): Promise<string>                          // → keyId
 *   attestKeys(keyId, challengeHashBase64): Promise<string>  // → base64 CBOR attestation
 * `challengeHashBase64` is the base64 of the SHA-256 of the client data (Apple's `clientDataHash`); the provider
 * computes it from the UTF-8 bytes of the client data, which is what the backend hashes when it verifies:
 * `attestBound()`, which `Devices.attest()` calls, hashes the challenge, the device id and the kid of the signing key,
 * and `attest()` hashes the challenge alone.
 *
 * `attest()` returns `{ provider: 'apple-appattest', keyId, attestation }`.
 * `isSupported()` is true only when the module resolves AND the platform is iOS.
 */
export class ExpoAppAttestProvider implements AttestationProvider {
  private readonly _nativeModule: any;
  private _module: any;
  private _loaded = false;

  constructor(options?: { nativeModule?: unknown }) {
    this._nativeModule = options?.nativeModule ?? null;
  }

  private _resolveModule(): any {
    if (this._loaded) return this._module;
    this._loaded = true;
    try {
      const mod = this._nativeModule ?? OptIosAppAttest;
      this._module = mod?.default ?? mod ?? null;
    } catch {
      this._module = null;
    }
    return this._module;
  }

  isSupported(): boolean {
    if (RNPlatform?.OS !== 'ios') return false;
    return !!this._resolveModule();
  }

  async attest(challenge: string): Promise<AttestationResult> {
    return this._attestOver(challenge);
  }

  /** The proof over the challenge, the device id and the kid of the signing key (`Devices.attest()` calls this one). */
  async attestBound(_challenge: string, clientData: string): Promise<AttestationResult> {
    return this._attestOver(clientData);
  }

  private async _attestOver(clientData: string): Promise<AttestationResult> {
    const mod = this._resolveModule();
    if (!mod) {
      throw new Error('[espresso-notify] iOS App Attest native module is not available');
    }
    const keyId: string = await mod.generateKeys();
    const attestation: string = await mod.attestKeys(keyId, _challengeHashBase64(clientData));
    return { provider: 'apple-appattest', keyId, attestation };
  }
}

/**
 * FirebaseAppCheckProvider — Android Play Integrity provider, backed by
 * `@react-native-firebase/app-check` (the REAL standard package). Lazy-required
 * as an OPTIONAL peer dep; absent → provider resolves to Null (graceful).
 *
 * `attest()` calls `getToken(forceRefresh?)` and returns
 * `{ provider: 'play-integrity', appCheckToken }`. `isSupported()` is true when
 * the module resolves (and, defensively, the platform is not iOS).
 */
export class FirebaseAppCheckProvider implements AttestationProvider {
  private _appCheck: any;
  private _loaded = false;
  private readonly _forceRefresh: boolean;

  constructor(options?: { forceRefresh?: boolean }) {
    this._forceRefresh = options?.forceRefresh ?? false;
  }

  private _resolveModule(): any {
    if (this._loaded) return this._appCheck;
    this._loaded = true;
    try {
      const mod = OptAppCheck;
      // v20 to v25: the default export is a factory, appCheck() → module instance. v26 removed it and has only the
      // modular functions (getToken(appCheck, forceRefresh)). The instance they take comes from
      // initializeAppCheck(app?, options?); both arguments are optional in the v26 types, but there is no default
      // export to ask for an instance, and an instance made without the app's provider options has no provider to get
      // a token from (a call from the SDK would also set App Check up again over the app's own setup). So the SDK stays
      // off and says so, instead of calling the module with the wrong arguments.
      this._appCheck = typeof mod?.default === 'function' ? mod.default : typeof mod === 'function' ? mod : null;
      if (mod && !this._appCheck && process.env.NODE_ENV !== 'test') {
        console.warn(
          '[espresso-notify] @react-native-firebase/app-check is installed but has no default export, which is how ' +
          'version 26 and newer ship; Play Integrity attestation needs version 25 or older (>=20.5.0 <26).',
        );
      }
    } catch {
      this._appCheck = null;
    }
    return this._appCheck;
  }

  isSupported(): boolean {
    if (RNPlatform?.OS === 'ios') return false;
    return !!this._resolveModule();
  }

  async attest(_challenge: string): Promise<AttestationResult> {
    const factory = this._resolveModule();
    if (!factory) {
      throw new Error('[espresso-notify] @react-native-firebase/app-check is not available');
    }
    const instance = typeof factory === 'function' ? factory() : factory;
    const result = await instance.getToken(this._forceRefresh);
    const appCheckToken: string =
      typeof result === 'string' ? result : result?.token ?? '';
    return { provider: 'play-integrity', appCheckToken };
  }
}

/**
 * Resolve the AttestationProvider for the current platform.
 *   ios     → ExpoAppAttestProvider
 *   android → FirebaseAppCheckProvider
 *   else    → NullAttestationProvider
 * Any lazy-load/construction failure resolves to NullAttestationProvider —
 * this function NEVER throws (mirrors resolveSecureSign's graceful-null contract).
 */
function resolveAttestationProvider(
  platform: 'ios' | 'android' | undefined,
  override?: AttestationProvider,
): AttestationProvider {
  if (override) return override;
  try {
    if (platform === 'ios') return new ExpoAppAttestProvider();
    if (platform === 'android') return new FirebaseAppCheckProvider();
    return new NullAttestationProvider();
  } catch {
    return new NullAttestationProvider();
  }
}

// ─── Expo lazy-load ───────────────────────────────────────────────────────────

// Try to load expo-notifications to verify installation
let Notifications: any;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  Notifications = require("expo-notifications");
} catch (error) {
  Notifications = null;
}

// ─── Silent pushes in the background ──────────────────────────────────────────

/**
 * expo-notifications runs a task for a data-only push that reaches the app in the background. The task is defined when
 * the module loads (the push can wake the app before any client exists) and feeds the same queue as the foreground
 * listener. Needs expo-task-manager; without it only the foreground pushes arrive.
 */
const SILENT_TASK = 'ESPRESSO_NOTIFY_SILENT_PUSH';
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const TaskManager = require('expo-task-manager');
  if (Notifications && TaskManager && typeof TaskManager.defineTask === 'function' && typeof Notifications.registerTaskAsync === 'function') {
    TaskManager.defineTask(SILENT_TASK, ({ data, error }: { data?: any; error?: unknown }) => {
      if (error || !data) return;
      const content = data?.notification?.request?.content;
      const pushData = content ? _expoContentData(content) : _pushData(data?.data, data?.dataString);
      if (data?.notification && !isSilentNotification(data.notification)) return; // a visible push is the system's to show
      silentPushHub.push({ notificationId: _idOfData(pushData), data: pushData });
    });
    Promise.resolve(Notifications.registerTaskAsync(SILENT_TASK)).catch(() => { /* best-effort */ });
  }
} catch { /* expo-task-manager not installed: foreground only */ }

// expo-constants — source of the EAS project id for getExpoPushTokenAsync().
// Ships with expo-notifications; optional so bare apps need not install it.
let ExpoConstants: any = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const c = require("expo-constants");
  ExpoConstants = c?.default ?? c ?? null;
} catch { /* not installed — bare RN or test env */ }

// ─── Firebase / React-Native lazy-load (bare RN, #803) ────────────────────────

// FirebaseMessaging: a factory `FirebaseMessaging()` → messaging instance, with
// `AuthorizationStatus` on it, whatever the installed major:
//   - RNFirebase <= 21: the default export is that factory (namespaced API).
//   - RNFirebase >= 22: modular API only (v26 has no default export); the
//     instance comes from `getMessaging()`. It is called lazily, because it
//     throws when there is no default Firebase app.
// Only available in bare React Native projects — treated as optional.
function loadFirebaseMessaging(mod: any): any {
  if (!mod) return null;
  if (typeof mod.default === 'function') return mod.default;
  if (typeof mod.getMessaging === 'function') {
    const factory: any = () => mod.getMessaging();
    factory.AuthorizationStatus = mod.AuthorizationStatus;
    return factory;
  }
  if (typeof mod === 'function') return mod;
  return null;
}

let FirebaseMessaging: any, firebaseLoadError: string | null = null; // the error, when messaging is installed but did not load
/** The module itself: the modular functions (`onNotificationOpenedApp(messaging, listener)`) live on it. */
let FirebaseMessagingModule: any = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  FirebaseMessagingModule = require("@react-native-firebase/messaging");
  FirebaseMessaging = loadFirebaseMessaging(FirebaseMessagingModule);
} catch (err: any) {
  FirebaseMessaging = null; FirebaseMessagingModule = null; firebaseLoadError = _firebaseLoadError(err);
}

// RNPlatform + PermissionsAndroid + AppState from react-native.
// hooks.ts already lazy-requires Platform from react-native — same pattern here.
// `Model`, `Manufacturer` and `Brand` are the constants the platform exposes on Android; iOS has none of them.
let RNPlatform: {
  OS: string;
  Version: number | string;
  Model?: string;
  Manufacturer?: string;
  Brand?: string;
} | null = null;
let PermissionsAndroid: any = null;
let RNAppState: any = null;
let RNLinking: any = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const rn = require("react-native");
  RNPlatform = rn.Platform ?? null;
  PermissionsAndroid = rn.PermissionsAndroid ?? null;
  RNAppState = rn.AppState ?? null;
  RNLinking = rn.Linking ?? null;
} catch { /* not available — web/test env */ }

// react-native-notify-kit — bare-RN display engine (maintained Notifee fork;
// Notifee itself was archived 2026-04-07). Used by BareDisplayAdapter.
let NotifyKit: any = null;
let NotifyKitEventType: any = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const nk = require("react-native-notify-kit");
  NotifyKit = nk.default ?? null;
  NotifyKitEventType = nk.EventType ?? null;
} catch { /* not available — bare RN without notify-kit, or web/test env */ }

// react-native-ssl-public-key-pinning — optional TLS public-key pinning (#808).
// Patches the global networking layer once at init; no per-call changes needed.
let SslPinning: any = null;
/** True while the pins are set in the library, which pins the calls made through `fetch` (see enableCertificatePinning). @internal */
let _libraryPinsActive = false;
/** True while the pins are set in the native module, which pins the calls it sends (see enableCertificatePinning). @internal */
let _nativePinsActive = false;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  SslPinning = require("react-native-ssl-public-key-pinning");
} catch { /* not installed — pinning disabled */ }

// Lazy-load Expo device APIs — available in React Native / Expo environments
let Localization: {
  getLocales?: () => Array<{ languageTag?: string | null }>;
  getCalendars?: () => Array<{ timeZone?: string | null }>;
  /** Not in the current expo-localization (checked on 57); read only as a fallback. */
  locale?: string;
  timezone?: string;
} | null = null;
let Application: { nativeApplicationVersion?: string | null } | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  Localization = require("expo-localization");
} catch { /* not available — web/test env */ }
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  Application = require("expo-application");
} catch { /* not available — web/test env */ }
// The `expo-device` module, when the app has it. `brand`, `manufacturer` and `modelName` say which phone the user
// has; `deviceName` (the name the person gave the device) is never read (device-model DVM-07).
let Device: {
  osVersion?: string | null;
  brand?: string | null;
  manufacturer?: string | null;
  modelName?: string | null;
} | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  Device = require("expo-device");
} catch { /* not available */ }

// ─── Concrete adapter implementations ─────────────────────────────────────────

/** Whether a failed call is the server saying the identity token ran out (401 `identity_token_expired`). @internal */
function _isExpiredIdentityToken(error: unknown): boolean {
  return error instanceof EspressoNotifyHttpError && error.status === 401 && error.code === 'identity_token_expired';
}

/** Whether the server says it holds no such push token: nothing is linked to it any more. @internal */
function _isUnknownToken(error: unknown): boolean {
  return error instanceof EspressoNotifyHttpError && error.status === 404 && error.code === 'token_not_found';
}

/**
 * The error a Devices method that throws hands to the app: the message names the
 * operation, and an HTTP failure keeps its `status` and `code`.
 * @internal
 */
function _operationError(operation: string, error: unknown): Error {
  if (error instanceof EspressoNotifyHttpError) {
    // Whatever transport raised it, the path in the message and in `path` ends before any query string or fragment.
    const path = error.path === undefined ? undefined : redactPath(error.path);
    const inner = error.path !== undefined && path !== error.path ? error.message.split(error.path).join(path ?? '') : error.message;
    return httpErrorFor(
      `[espresso-notify] ${operation} failed: ${inner}`,
      error.status,
      error.code,
      path,
      error.retryAfter,
    );
  }
  const message = `[espresso-notify] ${operation} failed: ${error instanceof Error ? error.message : String(error)}`;
  if (error instanceof EspressoNotifySigningError) return new EspressoNotifySigningError(message);
  if (error instanceof EspressoNotifyError) {
    return new EspressoNotifyError(error.code, message);
  }
  return Object.assign(new Error(message), { network: true }); // no answer from the server: the hooks may try again (retry.ts)
}

/**
 * FetchTransport — default Transport implementation.
 * Wraps fetch with Bearer auth, Content-Type header, and error handling.
 */
class FetchTransport implements Transport {
  constructor(
    private readonly baseURL: string,
    private readonly projectId: string,
  ) {}

  async request(path: string, options: RequestInit = {}): Promise<unknown> {
    const url = `${this.baseURL}${path}`;
    const headers = {
      Authorization: `Bearer ${this.projectId}`,
      "Content-Type": "application/json",
      [SDK_HEADER]: SDK_HEADER_VALUE,
      ...options.headers,
    };

    const response = await fetch(url, { ...options, headers });

    if (!response.ok) {
      // The body and the header are read as text; whatever is unusable counts as absent (buildHttpError never throws).
      let bodyText = "";
      let retryAfter: string | undefined;
      try {
        if (typeof response.text === "function") bodyText = await response.text();
      } catch { /* an unreadable body is no body */ }
      try {
        const raw = response.headers?.get?.("Retry-After");
        if (typeof raw === "string") retryAfter = raw;
      } catch { /* an unusable header is no header */ }
      throw buildHttpError(response.status, response.statusText, path, bodyText, retryAfter);
    }

    return noteEtag(parseJsonBody(await response.text()), response.headers?.get?.("ETag"));
  }
}

/** Which stack sends the requests of a client (`ClientConfig.privateTransport`). */
export type PrivateTransportMode = 'auto' | 'native' | 'js';

/** Which transport a client ended up with (`PushClient.transportKind`). */
export type TransportKind = 'native' | 'js' | 'custom';

/**
 * The transport of `privateTransport: 'native'` when the native module cannot be used: every call raises
 * `NATIVE_TRANSPORT_UNAVAILABLE` and nothing is sent.
 * @internal
 */
class UnavailableTransport implements Transport {
  constructor(private readonly reason: NativeUnusable) {}

  async request(): Promise<unknown> {
    throw new EspressoNotifyError(
      'NATIVE_TRANSPORT_UNAVAILABLE',
      "[espresso-notify] privateTransport is 'native' but the native transport is not usable (" +
      (this.reason === 'version' ? 'contract version not supported' : 'module not linked') +
      '), so the request was not sent. Rebuild the app after installing the SDK, or set privateTransport to \'auto\' or \'js\'.',
    );
  }
}

/** True once the fallback of `'auto'` to `fetch` was logged: it shows once per app run. @internal */
let _nativeFallbackWarned = false;

/**
 * Logs ONE warning per app run when `privateTransport` is `'auto'` and the native module cannot be used, so the calls
 * of the SDK will show in the network inspectors. Development only (`__DEV__` is true and not in a test run).
 * The text names the reason and no URL. Never throws.
 * @internal
 */
function warnNativeFallbackOnce(reason: NativeUnusable): void {
  try {
    if (_nativeFallbackWarned) return;
    if (typeof __DEV__ === "undefined" || __DEV__ !== true) return;
    if (process.env.NODE_ENV === "test") return;
    _nativeFallbackWarned = true;
    console.warn(
      '[espresso-notify] The native transport is not used (' +
      (reason === 'version' ? 'contract version not supported' : 'module not linked') +
      '), so the requests of the SDK go through fetch and show in the network inspectors. ' +
      "Rebuild the app after installing the SDK, or set privateTransport to 'js' to hide this warning. " +
      '(This warning shows once per app run, in development only.)',
    );
  } catch { /* a warning must never break the app */ }
}

/**
 * PinningGuardTransport — refuses a request while certificate pinning is not active
 * (`ClientConfig.requirePinning`). Nothing reaches the network.
 * @internal
 */
class PinningGuardTransport implements Transport {
  /**
   * `kind` is the transport it guards: the native transport needs the native pins, any other (`fetch` or your own) the
   * pins of the library, as before.
   */
  constructor(private readonly _inner: Transport, private readonly _kind: TransportKind) {}

  async request(path: string, options?: RequestInit): Promise<unknown> {
    if (!(this._kind === 'native' ? _nativePinsActive : _libraryPinsActive)) {
      throw new EspressoNotifyError(
        'PINNING_NOT_ACTIVE',
        '[espresso-notify] Certificate pinning is not active, and requirePinning is on, so the request was not sent. ' +
        'Call `await enableEspressoPinning([...pins])` before the first call, and check that react-native-ssl-public-key-pinning is installed.',
      );
    }
    return this._inner.request(path, options);
  }
}

/**
 * SigningTransport — wraps another Transport and injects X-KM-* signing headers
 * on EVERY request (all HTTP methods, GET included) when signing is enabled.
 *
 * Rationale: the server enforces request signing on all public-token paths when
 * `project.require_signing=true`, with the sole exception of the bootstrap
 * `POST /v1/devices/register`. A public-token GET (e.g. fetching notification
 * categories) therefore MUST be signed or the server returns 401
 * `signature_required`. The register POST is signed too: the server checks that signature, and
 * for the first register of a new device it uses the public key that the body carries.
 *
 * Signing fails closed: if the signer or its key is unavailable, the request is not sent
 * and the call throws `EspressoNotifySigningError` (`SIGNING_FAILED`); an event in the offline
 * queue stays queued. Only the routes the server exempts from signing, the register and the
 * attestation calls, go out unsigned when signing is unavailable, so a device can still enroll.
 * @internal
 */
class SigningTransport implements Transport {
  constructor(
    private readonly _inner: Transport,
    private readonly _session: SigningSession,
    private readonly _signer: Signer,
  ) {}

  async request(path: string, options: RequestInit = {}): Promise<unknown> {
    const method = (options.method ?? 'GET').toUpperCase();
    const exempt = _isSigningExempt(path);

    // Sign EVERY method (GET included) — see class doc-comment for rationale.
    try {
      await this._session.ensureInitialized();
      const deviceId = this._session.deviceId;
      const publicKey = this._session.publicKey;

      if (deviceId && publicKey) {
        const bodyStr = typeof options.body === 'string' ? options.body : '';
        const bodyHash = sha256HexUtf8(bodyStr);
        const ts = String(Math.floor(Date.now() / 1000));
        const nonce = await _randomHex(8);

        // Split path into the URL path and its query string. `path` may be a
        // bare path segment ("/v1/...") or a full URL; either way we sign the
        // path WITHOUT the query and pass the sorted query as canonical field 3.
        const rawPath = path.startsWith('/') ? path : new URL(path).pathname + new URL(path).search;
        const qIdx = rawPath.indexOf('?');
        const urlPath = qIdx === -1 ? rawPath : rawPath.slice(0, qIdx);
        const rawQuery = qIdx === -1 ? '' : rawPath.slice(qIdx + 1);
        const sortedQuery = sortQuery(rawQuery);
        const canonical = buildCanonical(method, urlPath, sortedQuery, bodyHash, ts, nonce, deviceId);

        // The signer signs the base64 of the canonical string.
        // react-native-secure-sign hashes internally with SHA-256 (ES256).
        const canonicalB64 = _toBase64(canonical);
        const sig = await this._signer.sign(SIGNING_KEY_ID, canonicalB64);

        const signingHeaders: Record<string, string> = {
          'X-KM-Device-Id': deviceId,
          'X-KM-Timestamp': ts,
          'X-KM-Nonce': nonce,
          'X-KM-Signature': sig,
          'X-KM-Sig-Alg': 'ES256',
        };

        const mergedOptions: RequestInit = {
          ...options,
          headers: { ...signingHeaders, ...(options.headers as Record<string, string> ?? {}) },
        };

        return this._inner.request(path, mergedOptions);
      }
    } catch {
      // A fixed message with a code: the text of the signer's error is never logged (it can carry internals of the
      // native module), so the error is not read.
      return this._unavailable(exempt, path, options);
    }

    // No device id or no key: the signer could not make one, so this request cannot be signed either.
    return this._unavailable(exempt, path, options);
  }

  /** The request cannot be signed: an exempt route goes unsigned, any other is not sent. */
  private _unavailable(exempt: boolean, path: string, options: RequestInit): Promise<unknown> {
    if (exempt) return this._inner.request(path, options);
    // eslint-disable-next-line no-console
    console.warn('[espresso-notify] request signing failed (SIGNING_FAILED); the request was not sent.');
    return Promise.reject(
      new EspressoNotifySigningError('[espresso-notify] request signing failed (SIGNING_FAILED); the request was not sent.'),
    );
  }
}

/** The routes the server does not verify a signature on: the register of a device and the attestation calls. @internal */
function _isSigningExempt(path: string): boolean {
  let pathname = path;
  if (!path.startsWith('/')) {
    try { pathname = new URL(path).pathname; } catch { return false; }
  }
  const bare = pathname.split('?')[0];
  return bare === '/v1/devices/register' || bare.startsWith('/v1/attest/');
}

/**
 * The language tag and the IANA time zone of the device. Current `expo-localization` has
 * `getLocales()` and `getCalendars()`; the old `locale` and `timezone` fields are the fallback
 * for a version that still has them. Each field falls back on its own. Never throws.
 */
function readLocalization(): { locale?: string; timezone?: string } {
  const out: { locale?: string; timezone?: string } = {};
  if (!Localization) return out;
  try {
    const tag = Localization.getLocales?.()?.[0]?.languageTag;
    if (typeof tag === "string" && tag) out.locale = tag;
  } catch { /* the native module can be unavailable: use the fallback */ }
  try {
    const zone = Localization.getCalendars?.()?.[0]?.timeZone;
    if (typeof zone === "string" && zone) out.timezone = zone;
  } catch { /* same */ }
  if (!out.locale && typeof Localization.locale === "string" && Localization.locale) out.locale = Localization.locale;
  if (!out.timezone && typeof Localization.timezone === "string" && Localization.timezone) out.timezone = Localization.timezone;
  return out;
}

/**
 * The brand of the device: the marketing brand of `expo-device` (`brand`, and `manufacturer` when there is no brand).
 * An app without `expo-device` takes it from the platform constants of React Native, which expose the manufacturer
 * on Android and nothing on iOS. The personal name the person gave the device is never read (device-model DVM-07).
 */
function readDeviceBrand(): string | undefined {
  const fromExpo = Device?.brand || Device?.manufacturer;
  if (typeof fromExpo === "string" && fromExpo.trim()) return fromExpo.trim();
  const fromPlatform = RNPlatform?.Manufacturer || RNPlatform?.Brand;
  if (typeof fromPlatform === "string" && fromPlatform.trim()) return fromPlatform.trim();
  return undefined;
}

/**
 * The model of the device: the marketing name of `expo-device` (`modelName`). An app without `expo-device` takes it
 * from the platform constants of React Native, which expose the model on Android; iOS exposes none there, so the model
 * stays empty rather than invented (device-model COLL-02).
 */
function readDeviceModel(): string | undefined {
  const fromExpo = Device?.modelName;
  if (typeof fromExpo === "string" && fromExpo.trim()) return fromExpo.trim();
  const fromPlatform = RNPlatform?.Model;
  if (typeof fromPlatform === "string" && fromPlatform.trim()) return fromPlatform.trim();
  return undefined;
}

/**
 * ExpoDeviceInfo — DeviceInfoAdapter backed by expo-localization/application/device.
 */
class ExpoDeviceInfo implements DeviceInfoAdapter {
  collect(): {
    meta: Record<string, string>;
    appVersion?: string;
    osVersion?: string;
    deviceBrand?: string;
    deviceModel?: string;
  } {
    const meta: Record<string, string> = {};
    let appVersion: string | undefined;
    let osVersion: string | undefined;
    let deviceBrand: string | undefined;
    let deviceModel: string | undefined;
    try {
      const { locale, timezone } = readLocalization();
      if (locale) meta.locale = locale;
      if (timezone) meta.timezone = timezone;
      const version = Application?.nativeApplicationVersion;
      if (version) { meta.app_version = version; appVersion = version; }
      const osVer = Device?.osVersion;
      if (osVer) { meta.os_version = osVer; osVersion = osVer; }
      const brand = readDeviceBrand();
      if (brand) deviceBrand = brand;
      const model = readDeviceModel();
      if (model) deviceModel = model;
    } catch { /* best-effort */ }
    return { meta, appVersion, osVersion, deviceBrand, deviceModel };
  }
}

/** The data of a push as an object; `{}` when the library gave none; the wrapper of Expo is opened (end of file). @internal */
function _pushData(raw: unknown, dataString?: unknown): Record<string, unknown> {
  return _unwrapPushData(raw, dataString);
}

/** The notification id a push carries (`notificationId` only). @internal */
function _idOfData(data: Record<string, unknown>): string | number | undefined {
  const id = data.notificationId;
  return typeof id === 'string' || typeof id === 'number' ? id : undefined;
}

/** The identity of an expo-notifications response, for the launch read; undefined when it has none. @internal */
function _expoResponseKey(response: any): string | undefined {
  const id = response?.notification?.request?.identifier;
  const date = response?.notification?.date;
  if (id === undefined && date === undefined) return undefined;
  return `${String(id ?? '')}|${String(response?.actionIdentifier ?? '')}|${String(date ?? '')}`;
}

/**
 * Identities of the expo-notifications responses already handed to a client in this app run, so that a client built
 * later (a remount) does not hand the same last response again. Bounded. @internal
 */
const _deliveredExpoResponses: string[] = [];

function _rememberExpoResponse(key: string): void {
  _deliveredExpoResponses.push(key);
  if (_deliveredExpoResponses.length > 50) _deliveredExpoResponses.shift();
}

/**
 * The calls of `@react-native-firebase/messaging` that report a tap: the modular functions when the module exports
 * them (22 and later), the methods of the messaging instance otherwise. Null when neither exists. Never throws.
 * @internal
 */
function _fcmOpenedApi(): { onOpened(listener: (message: any) => void): unknown; getInitial(): Promise<any> } | null {
  if (!FirebaseMessaging) return null;
  try {
    const mod = FirebaseMessagingModule;
    const messaging = FirebaseMessaging();
    if (mod && typeof mod.onNotificationOpenedApp === 'function' && typeof mod.getInitialNotification === 'function') {
      return {
        onOpened: (listener) => mod.onNotificationOpenedApp(messaging, listener),
        getInitial: () => mod.getInitialNotification(messaging),
      };
    }
    if (messaging && typeof messaging.onNotificationOpenedApp === 'function') {
      return {
        onOpened: (listener) => messaging.onNotificationOpenedApp(listener),
        getInitial: () =>
          typeof messaging.getInitialNotification === 'function' ? messaging.getInitialNotification() : Promise.resolve(null),
      };
    }
  } catch { /* the messaging instance can throw without a default Firebase app */ }
  return null;
}

/**
 * ExpoDisplayAdapter — DisplayAdapter backed by expo-notifications.
 * Wraps addNotificationResponseReceivedListener and setNotificationCategoryAsync.
 */
class ExpoDisplayAdapter implements DisplayAdapter {
  onResponse(cb: (info: { notificationId?: string | number; actionId?: string }) => void): () => void {
    try {
      const subscription = Notifications.addNotificationResponseReceivedListener((response: any) => {
        const data = _expoContentData(response?.notification?.request?.content);
        const notificationId = _idOfData(data);
        const actionId = response?.actionIdentifier;
        cb({ notificationId, actionId });
      });
      return () => subscription?.remove?.();
    } catch {
      return () => { /* no-op */ };
    }
  }

  /**
   * The taps with their data: the live listener, and the response that launched the app
   * (`getLastNotificationResponseAsync`). The same response can reach both, and expo-notifications keeps
   * answering with the last one, so a response is handed to the app once.
   */
  onOpened(cb: (info: OpenedInfo) => void): () => void {
    const unsubs: Array<() => void> = [subscribeImagePushTaps((info) => cb(info))]; // taps on the push images notify-kit draws (image-push.ts)
    let launchKey: string | undefined;
    const toInfo = (response: any, coldStart: boolean): OpenedInfo => {
      const data = _expoContentData(response?.notification?.request?.content);
      const actionId = response?.actionIdentifier;
      const dismissId = Notifications?.DISMISS_ACTION_IDENTIFIER;
      const info: OpenedInfo = { notificationId: _idOfData(data), actionId, data, coldStart, ...(typeof response?.userText === 'string' && response.userText !== '' ? { replyText: response.userText } : {}), ...(typeof response?.notification?.request?.content?.categoryIdentifier === 'string' ? { category: response.notification.request.content.categoryIdentifier } : {}) };
      if (dismissId && actionId === dismissId) info.dismissed = true;
      return info;
    };
    try {
      const subscription = Notifications.addNotificationResponseReceivedListener((response: any) => {
        if (_isLauncherOnlyResponse(response)) return; // a launch from the icon is no tap (end of file)
        const key = _expoResponseKey(response);
        if (key !== undefined) {
          if (key === launchKey) { launchKey = undefined; return; } // the launch read already handed this one over
          _rememberExpoResponse(key);
        }
        cb(toInfo(response, false));
      });
      unsubs.push(() => subscription?.remove?.());
    } catch { /* best-effort */ }
    try {
      Promise.resolve(_lastExpoResponse())
        .then((response: any) => {
          if (!response || _isLauncherOnlyResponse(response)) return; // no tap, and it keeps the launch place free
          const key = _expoResponseKey(response);
          if (key !== undefined) {
            if (_deliveredExpoResponses.includes(key)) return; // a live tap, or an earlier client, already had it
            launchKey = key;
            _rememberExpoResponse(key);
          }
          cb(toInfo(response, true));
        })
        .catch(() => { /* best-effort */ });
    } catch { /* best-effort */ }
    return () => { for (const u of unsubs) { try { u(); } catch { /* best-effort */ } } };
  }

  /** The one expo-notifications listener of received pushes; `onReceived` and `onSilent` share it. */
  private _receivedSinks = new Set<(n: any) => void>();
  private _receivedSub: any = null;
  private _onExpoReceived(sink: (n: any) => void): () => void {
    try {
      if (this._receivedSinks.size === 0) {
        this._receivedSub = Notifications.addNotificationReceivedListener((n: any) => {
          for (const s of Array.from(this._receivedSinks)) s(n);
        });
      }
      this._receivedSinks.add(sink);
    } catch {
      return () => { /* no-op */ };
    }
    return () => {
      this._receivedSinks.delete(sink);
      if (this._receivedSinks.size === 0) { this._receivedSub?.remove?.(); this._receivedSub = null; }
    };
  }

  onReceived(cb: (info: { notificationId?: string | number }) => void): () => void {
    return this._onExpoReceived((n: any) => {
      if (isSilentNotification(n)) return; // a silent push is never reported as received
      const notificationId = _idOfData(_expoContentData(n?.request?.content));
      cb({ notificationId });
    });
  }

  /** The data-only pushes that reach the app in the foreground (the background ones come through the task, above). */
  onSilent(cb: (event: SilentPushEvent) => void): () => void {
    return this._onExpoReceived((n: any) => {
      if (!isSilentNotification(n)) return;
      const data = _expoContentData(n?.request?.content);
      cb({ notificationId: _idOfData(data), data });
    });
  }

  // Full dismiss tracking on Expo is platform-limited. On iOS,
  // DISMISS_ACTION_IDENTIFIER fires when the user explicitly dismisses a
  // notification from the notification tray — but it requires the user to
  // swipe and select "Clear" (not just swipe away). On Android, Expo does
  // not expose a dismiss callback at all. This is the best-effort approach.
  onDismissed(cb: (info: { notificationId?: string | number }) => void): () => void {
    const dismissId = Notifications?.DISMISS_ACTION_IDENTIFIER;
    if (!dismissId) return () => { /* no-op — Expo doesn't expose DISMISS_ACTION_IDENTIFIER */ };
    try {
      const subscription = Notifications.addNotificationResponseReceivedListener((response: any) => {
        if (response?.actionIdentifier === dismissId) {
          const data = _expoContentData(response?.notification?.request?.content);
          const notificationId = _idOfData(data);
          cb({ notificationId });
        }
      });
      return () => subscription?.remove?.();
    } catch {
      return () => { /* no-op */ };
    }
  }

  async setBadgeCount(count: number): Promise<boolean> {
    if (typeof Notifications?.setBadgeCountAsync !== 'function') return false;
    return (await Notifications.setBadgeCountAsync(count)) !== false;
  }

  /** Dismisses only the delivered notifications that carry an Espresso Notify id; the app's own stay. */
  async dismissDelivered(): Promise<void> {
    if (typeof Notifications?.getPresentedNotificationsAsync !== 'function' || typeof Notifications?.dismissNotificationAsync !== 'function') return;
    const presented = await Notifications.getPresentedNotificationsAsync();
    for (const n of Array.isArray(presented) ? presented : []) {
      const id = n?.request?.identifier;
      if (typeof id !== 'string' || !isEspressoNotificationId(_idOfData(_expoContentData(n?.request?.content)))) continue;
      try { await Notifications.dismissNotificationAsync(id); } catch { /* best-effort: one failure leaves the rest */ }
    }
  }

  supportsCategories(): boolean {
    return !!Notifications?.setNotificationCategoryAsync;
  }

  async setCategories(categories: CategoryDef[]): Promise<void> {
    for (const category of categories) {
      await Notifications.setNotificationCategoryAsync(
        category.identifier,
        category.actions.map((a) => ({
          identifier: a.identifier,
          buttonTitle: a.buttonTitle,
          options: {
            opensAppToForeground: a.opensAppToForeground ?? true,
            isDestructive: a.isDestructive ?? false,
          }, ...(a.input ? { textInput: { submitButtonTitle: a.inputButtonTitle || a.buttonTitle, placeholder: a.inputPlaceholder ?? '' } } : {}), // a reply action: the system field; the text comes back as `userText` and goes no further than the app
        })),
      );
    }
  }
}

/**
 * NullDisplayAdapter — DisplayAdapter no-op for environments where
 * expo-notifications is absent.
 */
/**
 * BareDisplayAdapter — DisplayAdapter backed by react-native-notify-kit
 * (maintained Notifee fork) for bare React Native (no expo-notifications).
 *
 * NOTE: only foreground taps + cold-start are wired here. Background/quit-state
 * tap events require the host app to register notify-kit's `onBackgroundEvent`
 * at startup (before AppRegistry) and forward them — that wiring is a follow-up
 * (task #811) and is intentionally not done here.
 */
export class BareDisplayAdapter implements DisplayAdapter {
  onResponse(cb: (info: { notificationId?: string | number; actionId?: string }) => void): () => void {
    if (!NotifyKit?.onForegroundEvent) return () => { /* no-op */ };

    // Cold-start: a notification that launched the app from the quit state.
    try {
      NotifyKit.getInitialNotification?.()
        .then((initial: any) => {
          if (initial?.notification) {
            const data = initial.notification?.data;
            cb({
              notificationId: data?.notificationId,
              actionId: initial?.pressAction?.id,
            });
          }
        })
        .catch(() => { /* best-effort */ });
    } catch { /* best-effort */ }

    try {
      const unsubscribe = NotifyKit.onForegroundEvent(
        ({ type, detail }: { type: number; detail: any }) => {
          const data = detail?.notification?.data;
          const notificationId = data?.notificationId;
          if (type === NotifyKitEventType?.ACTION_PRESS) {
            cb({ notificationId, actionId: detail?.pressAction?.id });
          } else if (type === NotifyKitEventType?.PRESS) {
            cb({ notificationId });
          }
        },
      );
      return typeof unsubscribe === "function" ? unsubscribe : () => { /* no-op */ };
    } catch {
      return () => { /* no-op */ };
    }
  }

  /**
   * The taps with their data, from both sources of this mode: react-native-notify-kit (a notification it
   * displays: foreground presses, and the one that launched the app) and @react-native-firebase/messaging (a push
   * the system displayed: `onNotificationOpenedApp`, and `getInitialNotification` for the one that launched the
   * app). Either may be absent. The launch tap is handed over once, whichever source reports it first.
   */
  onOpened(cb: (info: OpenedInfo) => void): () => void {
    const unsubs: Array<() => void> = [];
    let launchDelivered = false;
    const launchKeys = new Set<string>();
    const liveKeys: string[] = [];
    const deliver = (info: OpenedInfo, key: string | undefined, launch: boolean) => { if (!isEspressoNotificationId(info.notificationId)) return; // a notification that is not Espresso's neither takes the launch slot nor the dedupe keys (tap-origin.ts)
      if (launch) {
        if (launchDelivered || (key !== undefined && liveKeys.includes(key))) return;
        launchDelivered = true;
        if (key !== undefined) launchKeys.add(key);
        cb({ ...info, coldStart: true });
        return;
      }
      if (key !== undefined) {
        if (launchKeys.delete(key)) return; // the launch read already handed this one over
        liveKeys.push(key);
        if (liveKeys.length > 20) liveKeys.shift();
      }
      cb(info);
    };

    if (NotifyKit?.onForegroundEvent) {
      const infoOf = (notification: any, actionId?: string): OpenedInfo => {
        const data = _pushData(notification?.data);
        const info: OpenedInfo = { notificationId: _idOfData(data), data };
        if (actionId !== undefined) info.actionId = actionId;
        return info;
      };
      const keyOf = (notification: any, actionId?: string) =>
        notification?.id === undefined ? undefined : `nk|${String(notification.id)}|${String(actionId ?? '')}`;
      try {
        Promise.resolve(NotifyKit.getInitialNotification?.())
          .then((initial: any) => {
            if (!initial?.notification) return;
            const actionId = initial?.pressAction?.id;
            deliver(infoOf(initial.notification, actionId), keyOf(initial.notification, actionId), true);
          })
          .catch(() => { /* best-effort */ });
      } catch { /* best-effort */ }
      try {
        const unsubscribe = NotifyKit.onForegroundEvent(({ type, detail }: { type: number; detail: any }) => {
          const notification = detail?.notification;
          if (type === NotifyKitEventType?.ACTION_PRESS) {
            const actionId = detail?.pressAction?.id;
            deliver(infoOf(notification, actionId), keyOf(notification, actionId), false);
          } else if (type === NotifyKitEventType?.PRESS) {
            deliver(infoOf(notification), keyOf(notification), false);
          }
        });
        if (typeof unsubscribe === 'function') unsubs.push(unsubscribe);
      } catch { /* best-effort */ }
    }

    const fcm = _fcmOpenedApi();
    if (fcm) {
      const infoOf = (message: any): OpenedInfo => {
        const data = _pushData(message?.data);
        return { notificationId: _idOfData(data), data };
      };
      const keyOf = (message: any) => (message?.messageId === undefined ? undefined : `fcm|${String(message.messageId)}`);
      try {
        Promise.resolve(fcm.getInitial())
          .then((message: any) => {
            if (message) deliver(infoOf(message), keyOf(message), true);
          })
          .catch(() => { /* best-effort */ });
      } catch { /* best-effort */ }
      try {
        const unsubscribe = fcm.onOpened((message: any) => {
          if (message) deliver(infoOf(message), keyOf(message), false);
        });
        if (typeof unsubscribe === 'function') unsubs.push(unsubscribe as () => void);
      } catch { /* best-effort */ }
    }

    return () => { for (const u of unsubs) { try { u(); } catch { /* best-effort */ } } };
  }

  onReceived(cb: (info: { notificationId?: string | number }) => void): () => void {
    if (!NotifyKit?.onForegroundEvent) return () => { /* no-op */ };
    try {
      const unsubscribe = NotifyKit.onForegroundEvent(
        ({ type, detail }: { type: number; detail: any }) => {
          if (type === NotifyKitEventType?.DELIVERED) {
            const data = detail?.notification?.data;
            const notificationId = data?.notificationId;
            cb({ notificationId });
          }
        },
      );
      return typeof unsubscribe === 'function' ? unsubscribe : () => { /* no-op */ };
    } catch {
      return () => { /* no-op */ };
    }
  }

  onDismissed(cb: (info: { notificationId?: string | number }) => void): () => void {
    if (!NotifyKit?.onForegroundEvent) return () => { /* no-op */ };
    try {
      const unsubscribe = NotifyKit.onForegroundEvent(
        ({ type, detail }: { type: number; detail: any }) => {
          if (type === NotifyKitEventType?.DISMISSED) {
            const data = detail?.notification?.data;
            const notificationId = data?.notificationId;
            cb({ notificationId });
          }
        },
      );
      return typeof unsubscribe === 'function' ? unsubscribe : () => { /* no-op */ };
    } catch {
      return () => { /* no-op */ };
    }
  }

  supportsCategories(): boolean {
    return !!NotifyKit?.setNotificationCategories;
  }

  async setCategories(categories: CategoryDef[]): Promise<void> {
    if (!NotifyKit?.setNotificationCategories) return;
    try {
      await NotifyKit.setNotificationCategories(
        categories.map((category) => ({
          id: category.identifier,
          actions: category.actions.map((a) => ({
            id: a.identifier,
            title: a.buttonTitle,
            foreground: a.opensAppToForeground ?? true,
            destructive: a.isDestructive ?? false,
          })),
        })),
      );
    } catch {
      // best-effort, silent — never breaks app boot
    }
  }
}

class NullDisplayAdapter implements DisplayAdapter {
  onResponse(_cb: (info: { notificationId?: string | number; actionId?: string }) => void): () => void {
    return () => { /* no-op */ };
  }

  onReceived(_cb: (info: { notificationId?: string | number }) => void): () => void {
    return () => { /* no-op */ };
  }

  onDismissed(_cb: (info: { notificationId?: string | number }) => void): () => void {
    return () => { /* no-op */ };
  }

  supportsCategories(): boolean {
    return false;
  }

  async setCategories(_categories: CategoryDef[]): Promise<void> {
    // no-op
  }
}

/**
 * Resolves the appropriate DisplayAdapter:
 * 1. ExpoDisplayAdapter when expo-notifications resolves (each method guards its
 *    own specific API).
 * 2. BareDisplayAdapter when expo absent but react-native-notify-kit or @react-native-firebase/messaging is present.
 * 3. NullDisplayAdapter (no-op) otherwise.
 * Explicit override is task #805.
 */
function resolveDisplayAdapter(): DisplayAdapter {
  if (Notifications) {
    return new ExpoDisplayAdapter();
  }
  if (NotifyKit || FirebaseMessaging) {
    return new BareDisplayAdapter();
  }
  return new NullDisplayAdapter();
}

/** Resolves the appropriate DeviceInfoAdapter. Always available (no dep check needed). */
function resolveDeviceInfo(): DeviceInfoAdapter {
  return new ExpoDeviceInfo();
}

export interface Capabilities {
  /** expo-notifications resolved at runtime. */
  expoNotifications: boolean;
  /** @react-native-firebase/messaging resolved at runtime. */
  firebaseMessaging: boolean;
  /** react-native-notify-kit resolved at runtime. */
  notifyKit: boolean;
  /** Which PushProvider auto-detection would select. */
  pushProvider: "expo" | "bare" | "none";
  /** Which DisplayAdapter auto-detection would select. */
  displayAdapter: "expo" | "bare" | "none";
  /**
   * Certificate pinning is possible: react-native-ssl-public-key-pinning resolved at runtime, or the native module of
   * the SDK is linked and speaks a contract version this SDK supports.
   */
  sslPinning: boolean;
  /**
   * Certificate pinning is on for the path the SDK takes by default (the native module's pins when it is usable, else
   * the library's): enableCertificatePinning or enableEspressoPinning succeeded and disableCertificatePinning has not
   * run since. Pinning is off by default, so this is false until the app turns it on.
   */
  pinningActive: boolean;
  /** The native module of the SDK is linked and speaks a contract version this SDK supports, so `'auto'` sends through it. */
  nativeTransport: boolean;
  /** A client exists (`new PushClient(...)` or `usePush`) and `destroy()` has not run on it. */
  initialized: boolean;
  /** The provider of the push tokens, upper case like the native SDKs: `'EXPO'`, `'FCM'` or `'APNS'`. `ClientConfig.provider`, else the one auto-detection picks. */
  provider: string;
  /** The client reports opens and dismissals without app code (`ClientConfig.autoTrack`, default true). */
  autoTrack: boolean;
  /** The client sends nothing until consent is given (`ClientConfig.requireConsent`). */
  requireConsent: boolean;
  /** The app gave consent with `setConsent(true)`; false until then, and without `requireConsent`. */
  consentGiven: boolean;
  /** What the SDK writes to the console, in the words of the native SDKs. React Native has no setting for it: always `'WARN'` (warnings and errors). */
  logLevel: string;
  /** Request signing is on and a signer is available (`ClientConfig.enableSigning`). */
  signingEnabled: boolean;
  /** The version of this package, for example `'0.2.0'`. */
  sdkVersion: string;
}

/**
 * Introspect which native integrations the SDK detected at runtime. Useful for
 * debugging (e.g. "why is my push token null?") across Expo vs bare React Native.
 * Explicit override of any adapter is still available via ClientConfig
 * (`transport`/`displayAdapter`/`deviceInfo`) and the hook's `provider` option.
 */
export function capabilities(): Capabilities {
  const nativeTransport = inspectNativeModule().module !== null;
  const live = _liveClient?._capabilityReport() ?? null;
  const detected = Notifications ? 'expo' : FirebaseMessaging ? 'fcm' : 'expo';
  return {
    expoNotifications: !!Notifications,
    firebaseMessaging: !!FirebaseMessaging,
    notifyKit: !!NotifyKit,
    pushProvider: Notifications ? "expo" : FirebaseMessaging ? "bare" : "none",
    displayAdapter: Notifications ? "expo" : NotifyKit || FirebaseMessaging ? "bare" : "none",
    sslPinning: !!SslPinning?.initializeSslPinning || nativeTransport,
    pinningActive: _defaultPathPinned(),
    nativeTransport,
    initialized: live !== null,
    provider: (live?.provider ?? detected).toUpperCase(),
    autoTrack: live?.autoTrack ?? true,
    requireConsent: live?.requireConsent ?? false,
    consentGiven: live?.consentGiven ?? false,
    logLevel: 'WARN',
    signingEnabled: live?.signingEnabled ?? false,
    sdkVersion: SDK_VERSION,
  };
}

/** The client `capabilities()` reads: the last one made and not destroyed. @internal */
let _liveClient: PushClient | null = null;

// ─── Offline queue (rn-tap-and-offline-queue) ──────────────────────────────────

/**
 * `ClientConfig.offlineQueue`: the queue that keeps the events the SDK could not deliver and sends them again.
 */
export interface OfflineQueueConfig {
  /** Keep and retry the events that fail. Default: true. With false, an event that fails is dropped, as it always was. */
  enabled?: boolean;
  /** The most events kept (1 to 1000); beyond it the oldest are dropped and counted. Default: 200. */
  maxItems?: number;
}

/** What `client.queueStats()` reports. */
export interface OfflineQueueStats {
  /** Events waiting to be sent. */
  pending: number;
  /** Events given up on since the queue was created: over the cap, older than 3 days, or refused by the server for good. */
  dropped: number;
}

const QUEUE_DEFAULT_MAX_ITEMS = 200;
const QUEUE_MAX_ITEMS_LIMIT = 1000;
/** An event older than this is not worth sending any more (3 days). @internal */
const QUEUE_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;
const QUEUE_BACKOFF_BASE_MS = 5_000;
const QUEUE_BACKOFF_CAP_MS = 15 * 60 * 1000;
/** The longest a `Retry-After` pauses the queue (1 hour). @internal */
const QUEUE_RETRY_AFTER_CAP_MS = 60 * 60 * 1000;
/** SecureStore keeps values over 2048 bytes unreliably; 600 characters stay under it even at 3 bytes each. @internal */
const QUEUE_CHUNK_CHARS = 600;
/** A pass over the queue stops after this many failures in a row: the network or the server is down. @internal */
const QUEUE_PASS_FAILURE_LIMIT = 3;
/**
 * The device id being read or created right now, per backing storage (`KeyStore.backing`, or the store itself when it
 * names none), and the store it is read from. An entry lives only while its read or write is in flight, so a read that
 * never settles holds back its own storage and no other.
 * @internal
 */
const _deviceIdLoads = new WeakMap<object, { store: KeyStore; promise: Promise<string> }>();

/**
 * The `espresso.deviceId` of the install: read, or created once and kept (create-only). Request signing and the offline
 * queue both ask for it here, and whoever asks while the id is being read or written gets that same promise, so a
 * fresh install never gets two ids, whichever of the two starts first. The two usually hold two `KeyStore` objects over
 * one storage (they name it in `backing`); a caller with another object over that storage waits for the id, then makes
 * sure its own store holds it. Callers over two different storages never share an id.
 * @internal
 */
function _stableDeviceId(store: KeyStore): Promise<string> {
  const storage: object = store.backing ?? store;
  const current = _deviceIdLoads.get(storage);
  if (current) {
    if (current.store === store) return current.promise;
    return current.promise.then(async (created) => {
      const stored = await store.getItem(SIGNING_DEVICE_ID_KEY);
      if (stored) return stored;
      await store.setItem(SIGNING_DEVICE_ID_KEY, created);
      return created;
    });
  }
  const promise = (async () => {
    let deviceId = await store.getItem(SIGNING_DEVICE_ID_KEY);
    if (!deviceId) {
      deviceId = await _randomHex(16);
      await store.setItem(SIGNING_DEVICE_ID_KEY, deviceId);
    }
    return deviceId;
  })();
  const load = { store, promise };
  _deviceIdLoads.set(storage, load);
  const settled = () => { if (_deviceIdLoads.get(storage) === load) _deviceIdLoads.delete(storage); };
  promise.then(settled, settled);
  return promise;
}

/**
 * A lifecycle event can reach the server before the register of its token (a token rotation): the answer is 404
 * `token_not_found`. That refusal can pass, so the event is tried this many times in all before it counts as refused.
 * @internal
 */
const QUEUE_TOKEN_RACE_ATTEMPTS = 4;
/** The only routes the queue replays; a stored item for any other path is ignored. @internal */
const QUEUE_PATHS = new Set(['/v1/notifications/track', '/v1/devices/lifecycle']);

/**
 * One event waiting to be sent. The push token is not kept: it is added when the event is sent. `memoryOnly` marks an
 * event that names a user or a token (see `_mayPersist`): it waits in memory and never reaches the store.
 * @internal
 */
interface QueuedEvent {
  id: string;
  path: string;
  body: Record<string, unknown>;
  at: number;
  attempts: number;
  next: number;
  memoryOnly?: boolean;
  /** Waits for consent (`requireConsent`): never sent, never written, and one of at most `bufferMax`. */
  held?: boolean;
}

/** The only fields of a delivery event or a custom event that the store may hold. @internal */
const QUEUE_STORED_TRACK_FIELDS = new Set(['notification_id', 'event', 'push_token', 'event_id', 'action_id']);
/** The only fields of a permission change that the store may hold: a state before and after, no user, no token. @internal */
const QUEUE_STORED_LIFECYCLE_FIELDS = new Set(['push_token', 'kind', 'from', 'to', 'event_id']);

/**
 * Whether an event may be written to the store. The store (AsyncStorage) is not encrypted, so what names a user or
 * holds a push token stays in memory: a token rotation (`subscription`, `from` and `to` are push tokens), an identity
 * change (`identity`, a user id) and any lifecycle event that carries an `external_id`. Everything else is a state
 * name or a notification id; the field list is closed, so a field added later stays out of the store until it is
 * added here on purpose. @internal
 */
function _mayPersist(path: string, body: Record<string, unknown>): boolean {
  const lifecycle = path === '/v1/devices/lifecycle';
  if (lifecycle && body.kind !== 'permission') return false;
  const allowed = lifecycle ? QUEUE_STORED_LIFECYCLE_FIELDS : QUEUE_STORED_TRACK_FIELDS;
  return Object.keys(body).every((key) => body[key] === undefined || allowed.has(key));
}

interface QueueState { v: 1; items: QueuedEvent[]; dropped: number }

type QueueOutcome =
  | { kind: 'ok' }
  | { kind: 'retry'; network: boolean; retryAfterMs?: number; race?: true }
  | { kind: 'refused'; status: number; code?: string }
  | { kind: 'sdk' };

/** The warnings of the queue that already showed in this app run: each shows once. @internal */
const _queueWarned = new Set<string>();

function _queueWarnOnce(key: string, message: string): void {
  if (_queueWarned.has(key)) return;
  _queueWarned.add(key);
  console.warn(message);
}

let _eventSeq = 0;

/** A new id for an event that may be sent again: time, randomness and a counter. 27 to 40 URL-safe characters. @internal */
function _newEventId(): string {
  let random = '';
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      random = _bytesToHex(crypto.getRandomValues(new Uint8Array(8)));
    }
  } catch { /* fall back below */ }
  if (!random) {
    for (let i = 0; i < 16; i++) random += Math.floor(Math.random() * 16).toString(16).slice(-1);
  }
  _eventSeq = (_eventSeq + 1) % 1_679_616;
  return Date.now().toString(16).padStart(11, '0') + random + _eventSeq.toString(36);
}

/** How the queue judges the failure of one send. @internal */
export function _classifySendError(error: unknown): QueueOutcome {
  if (error instanceof EspressoNotifyHttpError) {
    const status = error.status;
    if (status === 408 || status === 429 || status >= 500) {
      const seconds = error.retryAfter;
      return {
        kind: 'retry',
        network: false,
        retryAfterMs: typeof seconds === 'number' && seconds >= 0 ? Math.min(jitterRetryAfter(seconds), QUEUE_RETRY_AFTER_CAP_MS) : undefined, // the header plus a random 0 to 25% (retry.ts)
      };
    }
    return { kind: 'refused', status, code: error.code };
  }
  // The request could not be signed: nothing was sent and it may work later, so the event stays queued.
  if (error instanceof EspressoNotifySigningError) return { kind: 'retry', network: false };
  if (error instanceof EspressoNotifyError) return { kind: 'sdk' };
  return { kind: 'retry', network: true };
}

/**
 * `_classifySendError` for the route of the event: a 404 `token_not_found` on a lifecycle event is a race with the
 * register of its token, so it is kept for a few more tries (`attempt` is the number of this try, starting at 1).
 * @internal
 */
function _classifyForPath(path: string, error: unknown, attempt: number): QueueOutcome {
  const outcome = _classifySendError(error);
  if (
    outcome.kind === 'refused' && outcome.status === 404 && outcome.code === 'token_not_found' &&
    path === '/v1/devices/lifecycle' && attempt < QUEUE_TOKEN_RACE_ATTEMPTS
  ) {
    return { kind: 'retry', network: false, race: true };
  }
  return outcome;
}

/** The wait before attempt number `attempts` + 1: 5 s doubling to 15 min, jittered to between half and all of it. @internal */
function _queueBackoffMs(attempts: number): number {
  const full = Math.min(QUEUE_BACKOFF_CAP_MS, QUEUE_BACKOFF_BASE_MS * 2 ** Math.max(0, attempts - 1));
  return Math.round(full * (0.5 + 0.5 * Math.random()));
}

/** Text with only ASCII characters, so a store never sees half of a surrogate pair. @internal */
function _asciiJson(value: unknown): string {
  return JSON.stringify(value).replace(/[\u007f-￿]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
}

/** Text in a KeyStore as chunks, writing only the chunks that changed. @internal */
class ChunkedTextStore {
  private _written: string[] = [];

  constructor(private readonly _store: KeyStore, private readonly _key: string) {}

  async read(): Promise<string | null> {
    const count = Number(await this._store.getItem(`${this._key}.n`));
    if (!Number.isInteger(count) || count <= 0 || count > 5000) return null;
    const parts: string[] = [];
    for (let i = 0; i < count; i++) {
      const part = await this._store.getItem(`${this._key}.${i}`);
      if (part === null) return null;
      parts.push(part);
    }
    this._written = parts;
    return parts.join('');
  }

  async write(text: string): Promise<void> {
    const chunks: string[] = [];
    for (let i = 0; i < text.length; i += QUEUE_CHUNK_CHARS) chunks.push(text.slice(i, i + QUEUE_CHUNK_CHARS));
    for (let i = 0; i < chunks.length; i++) {
      if (this._written[i] !== chunks[i]) await this._store.setItem(`${this._key}.${i}`, chunks[i]);
    }
    await this._store.setItem(`${this._key}.n`, String(chunks.length));
    // A chunk past the new count is no longer read; blank it so that no text of an event already sent stays in the store.
    for (let i = chunks.length; i < this._written.length; i++) {
      if (this._written[i] !== '') await this._store.setItem(`${this._key}.${i}`, '');
    }
    this._written = chunks;
  }

  /** Deletes the stored text: the count and every chunk that was written or can be read. */
  async clear(): Promise<void> {
    const count = Number(await this._store.getItem(`${this._key}.n`));
    const stored = Number.isInteger(count) && count > 0 && count <= 5000 ? count : 0;
    const total = Math.max(stored, this._written.length);
    for (let i = 0; i < total; i++) await _forgetKey(this._store, `${this._key}.${i}`);
    await _forgetKey(this._store, `${this._key}.n`);
    this._written = [];
  }
}

/**
 * The store of the queue: the one the SDK already resolves for the signing key. SecureStore first, then AsyncStorage,
 * then memory. No push token and no user id is stored (see `_mayPersist`); the queue is written in chunks of 600
 * characters because SecureStore keeps values over 2048 bytes unreliably.
 * @internal
 */
function resolveQueueStore(): { store: KeyStore; persistent: boolean } {
  const SecureStore = OptSecureStore;
  if (SecureStore?.getItemAsync && SecureStore?.setItemAsync) return { store: new ExpoSecureKeyStore(SecureStore), persistent: true };
  const storage = OptAsyncStorage?.default ?? OptAsyncStorage;
  if (storage?.getItem && storage?.setItem) return { store: new AsyncStorageKeyStore(storage), persistent: true };
  return { store: new MemoryKeyStore(), persistent: false };
}

/**
 * How many events the SDK holds while the app has not given consent (`requireConsent`), the oldest dropped first. The
 * number is `consent.buffer_events` of `sdk-parity/constants.json`, the same as the iOS and Android SDKs.
 * @internal
 */
export const CONSENT_BUFFER_EVENTS = 100;

/**
 * Whether the client may use the network. Two things close it: `disableSDK` (until `enableSDK`) and, with `requireConsent`,
 * the lack of consent (until `setConsent(true)`). Both answers are kept in the store and read after the client was made;
 * `ready` settles when they were. Until then a gate that needs consent is closed, and a request waits for `ready`.
 * @internal
 */
class NetworkGate {
  private _consent = false;
  private _disabled = false;
  private _consentTouched = false;
  private _disabledTouched = false;
  private _loaded = false;
  readonly ready: Promise<void>;
  private readonly _openListeners: Array<() => void> = [];
  private readonly _disabledListeners: Array<() => void> = [];

  constructor(
    private readonly _required: boolean,
    private readonly _store: KeyStore,
  ) {
    this.ready = this._restore();
  }

  /** Reads the answers of an earlier run. A store that fails to answer leaves the gate as it is. */
  private async _restore(): Promise<void> {
    try {
      const [consent, disabled] = await Promise.all([
        this._required ? this._store.getItem(RN_STORAGE_KEYS.consent) : Promise.resolve(null),
        this._store.getItem(RN_KEPT_STORAGE_KEYS.disabled),
      ]);
      const wasOpen = this.isOpen();
      if (!this._consentTouched && consent === 'true') this._consent = true;
      if (!this._disabledTouched && disabled === 'true') this._disabled = true;
      if (this._disabled) this._notify(this._disabledListeners);
      else if (!wasOpen && this.isOpen()) this._notify(this._openListeners);
    } catch { /* as it was: the app can say it again */ }
    this._loaded = true;
  }

  /** True once the answers of an earlier run were read (or could not be). */
  get loaded(): boolean { return this._loaded; }
  get required(): boolean { return this._required; }
  /** True after `setConsent(true)` (or the answer of an earlier run); never true without `required`. */
  get consentGiven(): boolean { return this._required && this._consent; }
  get disabled(): boolean { return this._disabled; }

  isOpen(): boolean {
    return !this._disabled && (!this._required || this._consent);
  }

  /** Calls `listener` every time the gate goes from closed to open. */
  onOpen(listener: () => void): void {
    this._openListeners.push(listener);
  }

  /** Calls `listener` when the SDK is turned off: with `disableSDK`, and when the stored answer says it was. */
  onDisabled(listener: () => void): void {
    this._disabledListeners.push(listener);
  }

  private _notify(listeners: Array<() => void>): void {
    for (const listener of listeners) {
      try { listener(); } catch { /* a listener never breaks the gate */ }
    }
  }

  /** Records the answer of the user. Without `requireConsent` there is no gate, and nothing changes. Never throws. */
  async setConsent(granted: boolean): Promise<void> {
    if (!this._required) return;
    const wasOpen = this.isOpen();
    this._consentTouched = true;
    this._consent = granted;
    try {
      if (granted) await this._store.setItem(RN_STORAGE_KEYS.consent, 'true');
      else await _forgetKey(this._store, RN_STORAGE_KEYS.consent);
    } catch { /* kept for this run; the app can grant it again */ }
    if (!wasOpen && this.isOpen()) this._notify(this._openListeners);
  }

  /** Turns the SDK off, and keeps that across restarts. Never throws. */
  async disable(): Promise<void> {
    this._disabledTouched = true;
    const was = this._disabled;
    this._disabled = true;
    if (!was) this._notify(this._disabledListeners);
    try { await this._store.setItem(RN_KEPT_STORAGE_KEYS.disabled, 'true'); } catch { /* off for this run */ }
  }

  /** Turns the SDK on again. Never throws. */
  async enable(): Promise<void> {
    this._disabledTouched = true;
    const wasOpen = this.isOpen();
    this._disabled = false;
    try { await _forgetKey(this._store, RN_KEPT_STORAGE_KEYS.disabled); } catch { /* on for this run */ }
    if (!wasOpen && this.isOpen()) this._notify(this._openListeners);
  }

  /** Back to no consent, after `wipeLocalData`. The choice of `disableSDK` stays. */
  reset(): void {
    this._consent = false;
  }
}

/** Refuses every request while the gate is closed; the request never reaches the signer or the network. @internal */
class GateTransport implements Transport {
  constructor(
    private readonly _inner: Transport,
    private readonly _gate: NetworkGate,
  ) {}

  /** A call of the app (`register`, `identify`, ...): it waits for the stored answers when they are not read yet. */
  async request(path: string, options?: RequestInit): Promise<unknown> {
    if (!this._gate.loaded) await this._gate.ready; // the answers of an earlier run decide
    return this._pass(path, options);
  }

  /**
   * A report of the queue or the batcher: it leaves in the tick of the call, as it did before the gate existed, unless
   * consent is required and not read yet. An event reported in the first moments after the client was created, before
   * the stored `disableSDK` answer is read, can therefore go out; when the answer says off, what waits is deleted.
   */
  requestFast(path: string, options?: RequestInit): Promise<unknown> {
    if (!this._gate.loaded && this._gate.required) return this.request(path, options);
    return this._pass(path, options);
  }

  /**
   * The error a request gets from the gate as it stands now, or null when it is open. `wipeLocalData` reads it before it
   * closes the consent, so the erase it makes afterwards is decided by the gate as it was when the app called it.
   */
  refusal(): EspressoNotifyError | null {
    if (this._gate.disabled) {
      return new EspressoNotifyError(
        'SDK_DISABLED',
        '[espresso-notify] the SDK is turned off (disableSDK): no request is sent until the app calls enableSDK().',
      );
    }
    if (!this._gate.isOpen()) {
      return new EspressoNotifyError(
        'CONSENT_REQUIRED',
        '[espresso-notify] consent is required (requireConsent): no request is sent until the app calls setConsent(true).',
      );
    }
    return null;
  }

  private async _pass(path: string, options?: RequestInit): Promise<unknown> {
    const refused = this.refusal();
    if (refused) throw refused;
    return this._inner.request(path, options);
  }
}

/**
 * A switch of user under way, in memory only: the ids of what was recorded after it started (never the previous user's,
 * never sent while it is in flight) and, once the requests already asked have ended, the ids of what is.
 * @internal
 */
interface QueueSwitch {
  readonly fresh: Set<string>;
  previous: Set<string>;
}

/**
 * The offline queue: sends an event now, keeps it when the send fails for a reason that can pass, and sends it again
 * later. Used by `Devices` for the events it reports (opens, clicks, conversions, custom and lifecycle events).
 * @internal
 */
class EventQueue {
  /** The queue of this project and device id; null while the id cannot be read (`_attachStore`): memory only until then. */
  private _store: ChunkedTextStore | null = null;
  private _attaching: Promise<boolean> | null = null;
  private readonly _keyStore: KeyStore;
  private readonly _maxItems: number;
  private readonly _persistent: boolean;
  private _items: QueuedEvent[] = [];
  private _dropped = 0;
  private _loading: Promise<void> | null = null;
  private _loadedOnce = false;
  private _chain: Promise<unknown> = Promise.resolve();
  /** The events of `send` whose request, or the keeping after its failure, has not ended (`beginSwitch`). */
  private readonly _sending = new Set<Promise<void>>();
  private _switch: QueueSwitch | null = null;
  /** A switch could not read the stored queue: what it holds from before this time is the previous user's. */
  private _previousBefore = 0;
  /** A `Retry-After` from the server: nothing is sent before this time, a forced flush excepted. */
  private _retryAfterUntil = 0;
  /** The wait of the last failure: the periodic retry does not start before it. */
  private _holdUntil = 0;
  private _timer: any = null;
  private _destroyed = false;

  constructor(
    private readonly _request: RequestFn,
    private readonly _getToken: TokenGetter,
    store: KeyStore,
    persistent: boolean,
    /** `espresso.eventQueue.<projectId>`: the prefix of the key of the queue; the device id of the install follows it. */
    private readonly _storageKey: string,
    maxItems: number,
    /** `requireConsent`: while it is closed nothing is sent and the events wait here, at most `CONSENT_BUFFER_EVENTS`. */
    private readonly _gate: NetworkGate | null = null,
  ) {
    this._keyStore = store;
    this._persistent = persistent;
    this._maxItems = maxItems;
  }

  /**
   * Sends the event now; keeps it for later when it fails in a way that can pass. While a switch of user is in flight
   * the event is only kept, and goes when the switch ends. Never throws.
   */
  send(path: string, body: Record<string, unknown>, withEventId: boolean): Promise<void> {
    const during = this._switch;
    return during ? this._keepForLater(during, path, body, withEventId) : this.sendAsked(path, body, withEventId);
  }

  /** `send` for a report that was made before a switch started (the batcher): it goes now, and a switch waits for it. */
  sendAsked(path: string, body: Record<string, unknown>, withEventId: boolean): Promise<void> {
    const sending = this._send(path, body, withEventId);
    const ended = () => { this._sending.delete(sending); };
    this._sending.add(sending);
    void sending.then(ended, ended);
    return sending;
  }

  /**
   * Starts a switch of user: from this call on, what is reported is kept and not sent. `handOver` gives the queue what
   * the batcher still held. Resolves once every request already asked has its answer, with the events pending then
   * recorded as the previous user's, the ones the app waits to give consent for included. Never throws.
   */
  async beginSwitch(handOver: (take: (path: string, body: Record<string, unknown>) => Promise<void>) => Promise<void>): Promise<void> {
    const started: QueueSwitch = { fresh: new Set(), previous: new Set() };
    this._switch = started;
    if (this._timer) { clearTimeout(this._timer); this._timer = null; }
    try {
      await handOver((path, body) => this._take(path, body));
      while (this._sending.size > 0) await Promise.all([...this._sending].map((sending) => sending.catch(() => undefined)));
      await this._serial(async () => {
        await this._load(); // behind a pass that is running: it ends first
        if (!this._store) await this._attachStore();
        if (!this._store) this._previousBefore = Date.now();
        started.previous = new Set(this._items.filter((i) => !started.fresh.has(i.id)).map((i) => i.id));
      });
    } catch { /* best-effort: the switch goes on */ }
  }

  /** The one attempt of the previous user's events, while the token is still theirs; `token` is used when the client holds none. */
  flushPrevious(token?: string): Promise<void> {
    return this._flush('switch', token);
  }

  /** Deletes every event of the previous user that is still here, and counts it as dropped. Never throws. */
  async discardPrevious(): Promise<void> {
    try {
      await this._serial(async () => {
        const current = this._switch;
        if (!current) return;
        await this._load();
        const kept = this._items.filter((i) => !current.previous.has(i.id));
        this._dropped += this._items.length - kept.length;
        this._items = kept;
        this._holdUntil = 0; // the wait of a failed event that is gone holds nothing back
        await this._persist();
      });
    } catch { /* the memory is emptied of them at best */ }
  }

  /** The switch is over: what was kept meanwhile goes. */
  endSwitch(): void {
    this._switch = null;
    void this._flush('due');
  }

  /** An event reported while a switch is in flight: it is kept, due at once, and never counted as the previous user's. */
  private async _keepForLater(during: QueueSwitch, path: string, body: Record<string, unknown>, withEventId: boolean): Promise<void> {
    try {
      if (this._gate?.disabled) return;
      if (this._gate && !this._gate.isOpen()) return await this._hold(path, body, withEventId, during);
      const full = withEventId ? { ...body, event_id: _newEventId() } : body;
      await this._keepRetry(path, full, { kind: 'retry', network: false }, true, during);
    } catch { /* the event is best-effort */ }
  }

  /** A report the batcher still held when a switch started: it joins the queue, due at once. */
  private async _take(path: string, body: Record<string, unknown>): Promise<void> {
    if (this._gate?.disabled) return;
    const withoutConsent = !!this._gate && !this._gate.isOpen();
    await this._serial(async () => {
      await this._load();
      const now = Date.now();
      const stored: Record<string, unknown> = { ...body };
      if ('push_token' in stored) stored.push_token = null;
      const memoryOnly = withoutConsent || !_mayPersist(path, stored);
      this._items.push({ id: _newEventId(), path, body: stored, at: now, attempts: 0, next: now, ...(memoryOnly ? { memoryOnly: true } : {}), ...(withoutConsent ? { held: true } : {}) });
      this._applyCap();
      await this._persist();
    });
  }

  private async _send(path: string, body: Record<string, unknown>, withEventId: boolean): Promise<void> {
    if (this._gate?.disabled) return; // turned off: the event is not kept
    if (this._gate && !this._gate.isOpen()) return this._hold(path, body, withEventId);
    // The request goes out at once (the store is read only when something has to be kept or sent again), so an
    // event leaves the app exactly when it did before the queue existed.
    const full = withEventId ? { ...body, event_id: _newEventId() } : body;
    const paused = Date.now() < this._retryAfterUntil;
    let outcome: QueueOutcome = { kind: 'retry', network: false };
    if (!paused) {
      try {
        await this._request(path, { method: 'POST', body: JSON.stringify(full) });
        outcome = { kind: 'ok' };
      } catch (error) {
        outcome = _classifyForPath(path, error, 1);
      }
    }
    if (outcome.kind === 'ok') {
      // The network is back: the events that waited go too.
      if (!this._loadedOnce || this._items.length > 0) void this._flush('due');
      return;
    }
    if (outcome.kind === 'sdk') return;
    if (outcome.kind === 'refused') {
      await this._serial(async () => {
        await this._load();
        this._countRefused(outcome as { kind: 'refused'; status: number; code?: string });
        await this._persist();
      });
      return;
    }
    await this._keepRetry(path, full, outcome, paused);
  }

  /**
   * Keeps an event until the app gives consent: in memory only, never written, and at most `CONSENT_BUFFER_EVENTS` of
   * them (the oldest go first). No request is made. Never throws.
   */
  private async _hold(path: string, body: Record<string, unknown>, withEventId: boolean, during?: QueueSwitch): Promise<void> {
    try {
      const full = withEventId ? { ...body, event_id: _newEventId() } : { ...body };
      if ('push_token' in full) full.push_token = null; // the token is added when the event is sent
      await this._serial(async () => {
        await this._load();
        const now = Date.now();
        const id = _newEventId();
        during?.fresh.add(id);
        this._items.push({ id, path, body: full, at: now, attempts: 0, next: now, memoryOnly: true, held: true });
        const held = this._items.filter((i) => i.held);
        const over = held.length - CONSENT_BUFFER_EVENTS;
        if (over > 0) {
          const gone = new Set(held.slice(0, over));
          this._items = this._items.filter((i) => !gone.has(i));
          this._dropped += over;
        }
      });
    } catch { /* the event is best-effort */ }
  }

  /** The app gave consent: what waited for it is sent now. Never throws. */
  async release(): Promise<void> {
    try {
      await this._serial(async () => {
        await this._load();
        for (const item of this._items) {
          if (!item.held) continue;
          delete item.held;
          if (_mayPersist(item.path, item.body)) delete item.memoryOnly; // what may be kept is kept from here on
        }
      });
      await this._flush('force');
    } catch { /* a release never rejects */ }
  }

  /**
   * Keeps an event whose send failed in a way that can pass; `paused`: no request was made (a Retry-After holds the
   * queue, or a switch of user is in flight, `during`).
   */
  private async _keepRetry(path: string, full: Record<string, unknown>, outcome: Extract<QueueOutcome, { kind: 'retry' }>, paused: boolean, during?: QueueSwitch): Promise<void> {
    await this._serial(async () => {
      await this._load();
      const now = Date.now();
      const stored: Record<string, unknown> = { ...full };
      if ('push_token' in stored) stored.push_token = null; // the token is not kept: it is added when the event is sent
      const attempts = paused ? 0 : 1;
      let next = paused ? this._retryAfterUntil : now + _queueBackoffMs(1);
      if (!paused && outcome.retryAfterMs !== undefined) {
        this._retryAfterUntil = Math.max(this._retryAfterUntil, now + outcome.retryAfterMs);
        next = Math.max(next, this._retryAfterUntil);
      }
      // A race with the register of the token says nothing about the network: it holds back no other event.
      if (!paused && !outcome.race) this._holdUntil = Math.max(this._holdUntil, next);
      // What names a user or holds a push token waits in memory and is never written (see `_mayPersist`).
      const memoryOnly = !_mayPersist(path, stored);
      const id = _newEventId();
      during?.fresh.add(id);
      this._items.push({ id, path, body: stored, at: now, attempts, next, ...(memoryOnly ? { memoryOnly: true } : {}) });
      this._applyCap();
      await this._persist();
      this._schedule();
    });
  }

  // ── What the batcher of the delivery events asks of the queue (track-batch.ts) ──────────────────────────────

  /** The time (ms) until which a `Retry-After` holds every request, or 0. */
  pausedUntil(): number {
    return this._retryAfterUntil;
  }

  /** Keeps an event for later with the outcome of the failure that held it (the events of a batch that failed). Never throws. */
  async keep(path: string, body: Record<string, unknown>, outcome: Extract<QueueOutcome, { kind: 'retry' }>): Promise<void> {
    try { await this._keepRetry(path, body, outcome, false); } catch { /* the event is best-effort */ }
  }

  /** An event the server refused for good (status 200: rejected inside a batch it accepted; 0: an error of the SDK). Never throws. */
  async refused(status: number, code?: string): Promise<void> {
    try {
      await this._serial(async () => {
        await this._load();
        if (status === 0) this._dropped += 1;
        else this._countRefused({ status, code });
        await this._persist();
      });
    } catch { /* counted at best */ }
  }

  /** A request worked: the network is back, so the events that waited go too. */
  delivered(): void {
    if (!this._loadedOnce || this._items.length > 0) void this._flush('due');
  }

  /** Sends what waits. 'due': the items whose time came. 'foreground': all, but not through a Retry-After. 'force': all. */
  flush(mode: 'due' | 'foreground' | 'force'): Promise<void> {
    return this._flush(mode);
  }

  /** Reads what the last run left, and arranges for it to be sent when its time comes. */
  start(): void {
    void this._load();
  }

  /** The client got a push token: what waited for one is sent when its time comes (now, if it is already due). */
  tokenSet(): void {
    if (this._getToken()) void this._flush('due');
  }

  async stats(): Promise<OfflineQueueStats> {
    await this._load();
    await this._chain; // the work that is under way ends first
    return { pending: this._items.length, dropped: this._dropped };
  }

  destroy(): void {
    this._destroyed = true;
    if (this._timer) { clearTimeout(this._timer); this._timer = null; }
  }

  /**
   * Drops every event that waits, in memory and in the store, and every wait the server asked for. The next use opens
   * the queue again under whatever device id the install has by then. Never throws.
   */
  async wipe(): Promise<void> {
    try {
      await this._serial(async () => {
        if (this._timer) { clearTimeout(this._timer); this._timer = null; }
        // The stored text first: its key follows the device id, which the wipe deletes next.
        let store = this._store;
        if (!store) { try { store = await this._openStore(); } catch { store = null; } }
        try { await store?.clear(); } catch { /* the memory is emptied anyway */ }
        this._items = [];
        this._dropped = 0;
        this._retryAfterUntil = 0;
        this._holdUntil = 0;
        this._store = null;
        this._attaching = null;
        this._loading = null;
        this._loadedOnce = false;
      });
    } catch { /* a wipe never rejects */ }
  }

  private _flush(mode: 'due' | 'foreground' | 'force' | 'switch', fallbackToken?: string): Promise<void> {
    return this._serial(async () => {
      await this._load();
      if (!this._store) await this._attachStore(); // the id may be readable by now (a store that was locked at launch)
      await this._pass(mode, fallbackToken);
    }).catch(() => { /* a flush never rejects */ });
  }

  private _serial<T>(fn: () => Promise<T>): Promise<T> {
    const run = this._chain.then(fn, fn);
    this._chain = run.then(() => undefined, () => undefined);
    return run;
  }

  /**
   * The stored queue of this project and install: `<storageKey>.<device id>`, the device id being the
   * `espresso.deviceId` that request signing already keeps (created here when it is not there yet, and never replaced).
   * Throws when the id cannot be read (a locked store): there is then no key, and the queue stays in memory.
   */
  private async _openStore(): Promise<ChunkedTextStore> {
    const deviceId = await _stableDeviceId(this._keyStore);
    const suffix = deviceId.replace(/[^A-Za-z0-9._-]/g, '_');
    return new ChunkedTextStore(this._keyStore, `${this._storageKey}.${suffix}`);
  }

  /** The items and the dropped count of a stored text, safe to keep: see the comments inside. */
  private _adopt(text: string | null): boolean {
    const state = text ? JSON.parse(text) : null;
    if (!state || state.v !== 1 || !Array.isArray(state.items)) return false;
    let rewrite = false;
    const valid = state.items.filter(
      (i: any) =>
        i && typeof i.id === 'string' && QUEUE_PATHS.has(i.path) && i.body && typeof i.body === 'object' &&
        Number.isFinite(i.at) && Number.isFinite(i.attempts) && Number.isFinite(i.next),
    ).map((i: any) => (i.body.push_token != null ? ((rewrite = true), { ...i, body: { ...i.body, push_token: null } }) : i));
    // An event that names a user or holds a token is not kept from disk, whoever wrote it: it is dropped, counted,
    // and the store is rewritten without it. A push token found in a body is blanked (the event goes out with the client's).
    // A switch of user could not read this store: what it held from before the switch is the previous user's.
    const safe = valid.filter((i: any) => _mayPersist(i.path, i.body) && !(i.at < this._previousBefore));
    this._previousBefore = 0;
    // What the memory already holds wins over the same event id on disk (a queue opened late is merged, not doubled).
    const known = new Set(this._items.map((i) => i.id));
    const merged = [...safe.filter((i: any) => !known.has(i.id)), ...this._items];
    const cut = Math.max(0, merged.length - this._maxItems);
    this._items = merged.slice(cut);
    this._dropped += (Number.isFinite(state.dropped) ? state.dropped : 0) + (valid.length - safe.length) + cut;
    return rewrite || cut > 0 || valid.length > safe.length;
  }

  /**
   * Opens the stored queue and merges it with the memory (by event id), then writes it; true when open. Retried on each
   * send and flush while the device id cannot be read.
   */
  private _attachStore(): Promise<boolean> {
    if (this._store) return Promise.resolve(true);
    if (!this._attaching) {
      this._attaching = (async () => {
        let store: ChunkedTextStore;
        try {
          store = await this._openStore();
        } catch {
          return false; // still unreadable: the queue stays in memory
        }
        this._store = store;
        let rewrite = this._items.some((i) => !i.memoryOnly);
        // What the memory holds is written even when the stored text is damaged (it is then replaced by the memory).
        try { rewrite = this._adopt(await store.read()) || rewrite; } catch { /* damaged: the memory is kept */ }
        if (rewrite) await this._persist();
        return true;
      })().finally(() => { this._attaching = null; });
    }
    return this._attaching;
  }

  private _load(): Promise<void> {
    if (!this._loading) {
      this._loading = (async () => {
        let rewrite = false;
        try {
          this._store = await this._openStore();
          rewrite = this._adopt(await this._store.read());
        } catch { /* damaged or unreadable: start empty (a locked store is opened again by `_attachStore`) */ }
        this._loadedOnce = true;
        if (rewrite) await this._persist();
        this._schedule();
      })();
    }
    return this._loading;
  }

  /** Writes the queue; false when the write did not land (the queue keeps working in memory). */
  private async _persist(): Promise<boolean> {
    try {
      if (!this._persistent) {
        if (process.env.NODE_ENV !== 'test') {
          _queueWarnOnce(
            'memory',
            '[espresso-notify] offline queue: neither @react-native-async-storage/async-storage nor expo-secure-store is ' +
              'installed, so the events that wait are kept in memory only and are lost when the app closes.',
          );
        }
      }
      if (!this._store && !(await this._attachStore())) return false; // never a key without the device id: memory only
      const state: QueueState = { v: 1, items: this._items.filter((i) => !i.memoryOnly), dropped: this._dropped };
      await this._store!.write(_asciiJson(state));
      return true;
    } catch { /* the queue keeps working in memory */ }
    return false;
  }

  private _applyCap(): void {
    const over = this._items.length - this._maxItems;
    if (over > 0) {
      this._items.splice(0, over);
      this._dropped += over;
      _queueWarnOnce(
        'full',
        `[espresso-notify] offline queue is full (${this._maxItems} events): the oldest events are dropped. ` +
          'Read client.queueStats().dropped to count them.',
      );
    }
  }

  /** Drops the items past the age limit. */
  private _expire(): boolean {
    const limit = Date.now() - QUEUE_MAX_AGE_MS;
    const kept = this._items.filter((i) => i.at >= limit);
    const gone = this._items.length - kept.length;
    if (gone > 0) { this._items = kept; this._dropped += gone; }
    return gone > 0;
  }

  private _countRefused(outcome: { status: number; code?: string }): void {
    this._dropped += 1;
    _queueWarnOnce(
      `refused:${outcome.status}:${outcome.code ?? ''}`,
      `[espresso-notify] offline queue: an event was dropped because the server refused it (HTTP ${outcome.status}` +
        `${outcome.code ? ` ${outcome.code}` : ''}). Retrying cannot fix it, so it will not be sent again.`,
    );
  }

  private async _pass(mode: 'due' | 'foreground' | 'force' | 'switch', fallbackToken?: string): Promise<void> {
    if (this._destroyed) return;
    const current = this._switch;
    // While a switch of user is in flight nothing leaves but its one attempt of the previous user's events.
    if (current && mode !== 'switch') return;
    if (this._gate && !this._gate.isOpen()) return; // no consent: nothing leaves, and no timer spins
    let changed = this._expire();
    const start = Date.now();
    const blocked =
      (mode !== 'force' && mode !== 'switch' && start < this._retryAfterUntil) || (mode === 'due' && start < this._holdUntil);
    const token = this._getToken() || fallbackToken;
    if (blocked || !token || this._items.length === 0) {
      if (changed) await this._persist();
      this._schedule();
      return;
    }
    let failures = 0;
    for (const item of [...this._items]) {
      if (this._destroyed) break;
      if (mode === 'due' && item.next > Date.now()) continue;
      if (mode === 'switch' && !current?.previous.has(item.id)) continue;
      let outcome: QueueOutcome;
      try {
        const body: Record<string, unknown> = { ...item.body };
        if ('push_token' in body) body.push_token = token;
        await this._request(item.path, { method: 'POST', body: JSON.stringify(body) });
        outcome = { kind: 'ok' };
      } catch (error) {
        outcome = _classifyForPath(item.path, error, item.attempts + 1);
      }
      const now = Date.now();
      if (outcome.kind === 'ok') {
        this._items = this._items.filter((i) => i !== item);
        this._holdUntil = 0;
        failures = 0;
        changed = true;
      } else if (outcome.kind === 'refused') {
        this._items = this._items.filter((i) => i !== item);
        this._countRefused(outcome);
        changed = true;
      } else if (outcome.kind === 'sdk') {
        this._items = this._items.filter((i) => i !== item);
        this._dropped += 1;
        changed = true;
      } else if (outcome.race) {
        // The register of the token may not have arrived yet: try this one again later, and go on with the others.
        item.attempts += 1;
        item.next = now + _queueBackoffMs(item.attempts);
        changed = true;
      } else {
        item.attempts += 1;
        item.next = now + _queueBackoffMs(item.attempts);
        if (outcome.retryAfterMs !== undefined) {
          this._retryAfterUntil = Math.max(this._retryAfterUntil, now + outcome.retryAfterMs);
          item.next = Math.max(item.next, this._retryAfterUntil);
        }
        this._holdUntil = Math.max(this._holdUntil, item.next);
        changed = true;
        failures += 1;
        if (outcome.retryAfterMs !== undefined || outcome.network || failures >= QUEUE_PASS_FAILURE_LIMIT) break;
      }
    }
    if (changed) await this._persist();
    this._schedule();
  }

  /** One timer, for the soonest moment something can be sent. */
  private _schedule(): void {
    if (this._timer) { clearTimeout(this._timer); this._timer = null; }
    // No token, nothing to send with: the timer stays off (a spin at 0 ms otherwise); `tokenSet()` starts it again.
    // A switch of user in flight sends nothing either: `endSwitch` starts it again.
    if (this._destroyed || this._switch || this._items.length === 0 || !this._getToken()) return;
    if (this._gate && !this._gate.isOpen()) return; // `release` starts it again
    const soonest = Math.min(...this._items.map((i) => i.next));
    const at = Math.max(soonest, this._holdUntil, this._retryAfterUntil);
    const timer: any = setTimeout(() => { this._timer = null; void this._flush('due'); }, Math.max(0, at - Date.now()));
    if (timer && typeof timer.unref === 'function') timer.unref();
    this._timer = timer;
  }
}

// ─── ClientConfig ──────────────────────────────────────────────────────────────

export interface ClientConfig {
  projectId: string;
  /**
   * Sends nothing until the app calls `setConsent(true)`. While consent is missing the client makes no request:
   * the events it would report wait in memory (at most 100, the oldest dropped first) and are sent once consent is
   * given, and the other calls (`register`, `identify`, ...) reject with `EspressoNotifyError` of code
   * `CONSENT_REQUIRED`. The answer is kept across restarts. Default: false (no gate).
   */
  requireConsent?: boolean;
  pushToken?: string;
  platform?: "ios" | "android";
  /**
   * Push provider discriminator ('expo' | 'fcm' | 'apns').
   * Forwarded to register() so the backend can route the token correctly.
   * Defaults to 'expo' when unset and the token was acquired via ExpoPushProvider.
   */
  provider?: 'expo' | 'fcm' | 'apns';
  /**
   * Gets a push token other than `refused` after the server refused a `register` of `refused` with 403
   * `signature_device_mismatch`, or `null` when there is none. The client then registers again once, and only with a
   * different token; with `null`, the same token or no function, it stops and `register` rejects with
   * `EspressoNotifySignatureDeviceMismatchError`. `usePushNotifications` passes the `renewToken` of its provider.
   * @internal
   */
  renewPushToken?: (refused: string) => Promise<PushProviderToken | null>;
  /**
   * Automatically track open events when the user taps a push notification.
   * Reads `notificationId` from the notification's data payload.
   * Default: true
   */
  autoTrack?: boolean;
  /**
   * Called once for every tap on a notification, with `{ notificationId, data, url, actionId }`: while the app
   * runs, and for the tap that launched it from the closed state. It is the same as
   * `client.onNotificationOpened(handler)`, registered before the first tap can arrive. The tracking of `opened`
   * does not depend on it, and an error it throws is swallowed.
   */
  onNotificationOpened?: NotificationOpenedHandler;
  /**
   * Let the SDK open the link of a tap: the `url` key of the push data, with `Linking.openURL`, after your
   * `onNotificationOpened` handler ran. Only the schemes and hosts of `deepLinkAllowList` open, never
   * `javascript:`, `data:`, `file:`, `vbscript:`, `blob:`, `about:`, `intent:` or `content:`, and only a tap on the
   * notification itself (not on an action button). With it off, nothing opens and your handler still gets `url`.
   *
   * Default: **false**.
   */
  handleDeepLinks?: boolean;
  /**
   * Where `handleDeepLinks` may send the app. Each entry is a scheme (`'myapp://'` or `'myapp:'`) or an HTTPS
   * origin (`'https://shop.example.com'`, a host and an optional port, no path, no wildcard). `'https://'` alone
   * allows every HTTPS URL; name a host instead. An entry of another shape is ignored. A URL that matches no entry
   * is not opened. Default: none, so nothing opens.
   */
  deepLinkAllowList?: string[];
  /**
   * Sets the badge of the app icon to 0 when the app comes to the foreground and when the person taps a notification of
   * Espresso Notify. Set it to `false` to keep the badge until `devices.clearBadge()` or `devices.setBadgeCount(n)`.
   *
   * Default: **true**.
   */
  clearBadgeOnOpen?: boolean;
  /**
   * Also removes, at the same moments, the delivered notifications the SDK created (the ones that carry an Espresso
   * Notify id; the notifications of your own app stay). Default: **false**.
   */
  clearNotificationsOnOpen?: boolean;
  /**
   * The offline queue: an event the SDK reports (open, click, received, dismissed, conversion, custom event,
   * lifecycle event) and cannot deliver is kept, saved with the store the SDK finds (SecureStore, else AsyncStorage,
   * else memory), and sent again with a growing wait, when the app returns to the foreground, on the next call and
   * on `flush()`. A `Retry-After` is honored; a refusal that retrying cannot fix (a 4xx other than 408 and 429)
   * drops the event, except a lifecycle event answered 404 `token_not_found` (it can race the register of its token):
   * that one is tried 4 times in all. The store is keyed by the project and the device id of the install
   * (`espresso.deviceId`). A token rotation and an identity change hold push tokens or a user id, so they wait in
   * memory only and are never written to the store. `enabled: false` restores the old behavior: one attempt, the error dropped.
   *
   * Default: `{ enabled: true, maxItems: 200 }`.
   */
  offlineQueue?: OfflineQueueConfig;
  /** @internal Override the store of the offline queue for testing. */
  _queueStore?: KeyStore;
  /**
   * Asks your app for a new identity token when the server refuses one as expired (401 `identity_token_expired`).
   * The client calls it once with the `externalId` of the user, keeps the token it returns in memory, and repeats
   * the call once. Without it, a call with an expired token fails with that error. A provider that throws, or a
   * repeated call that fails again, also ends in the error, with no further try. Never called for any other error.
   */
  identityTokenProvider?: IdentityTokenProvider;
  /**
   * The in-app messages (`client.inApp`). Left out, the `InAppHost` component starts them when it mounts; `autoStart: true` starts them as soon as the client
   * is made, and `autoStart: false` never starts them by itself (call `client.inApp.start()`). Until they start the SDK asks the API for nothing.
   */
  inApp?: { autoStart?: boolean };
  /**
   * Optional custom Transport implementation (for testing or alternative HTTP stacks).
   * When not provided, FetchTransport is used.
   */
  transport?: Transport;
  /**
   * Which stack sends the requests of the SDK. `'auto'` (the default) sends through the native module of the SDK when
   * it is linked and speaks a contract version this SDK supports, and through `fetch` otherwise. `'native'` always uses
   * the native module and refuses every call with `NATIVE_TRANSPORT_UNAVAILABLE`, sending nothing, when it is not
   * usable. `'js'` always uses `fetch`. A `transport` of your own wins over all three. `client.transportKind` tells
   * which one a client uses.
   *
   * The native module keeps the calls of the SDK out of the JavaScript network inspectors (Reactotron, the React Native
   * DevTools Network panel, the Expo Network panel). It is not a security measure: a proxy or a native profiler still
   * sees the traffic.
   */
  privateTransport?: PrivateTransportMode;
  /**
   * @internal The API url, for the tests of the native path: the url is written into the build and the source has a
   * placeholder, which the native transport (it checks the scheme) does not accept.
   */
  _apiUrl?: string;
  /**
   * Optional custom DisplayAdapter (for testing or non-Expo environments).
   * When not provided, auto-selected based on expo-notifications availability.
   */
  displayAdapter?: DisplayAdapter;
  /**
   * Optional custom DeviceInfoAdapter (for testing or non-Expo environments).
   * When not provided, ExpoDeviceInfo is used (returns empty when Expo APIs absent).
   */
  deviceInfo?: DeviceInfoAdapter;
  /**
   * Enable hardware-bound request signing (#813).
   *
   * When true: generates a per-install ECDSA-P256 key pair (via
   * `react-native-secure-sign`, optional peer dep), persists its public key and the device id in
   * `expo-secure-store` or `@react-native-async-storage/async-storage` (optional peer deps; with neither the SDK signs
   * nothing, sends no `signing_public_key` and logs one error), and signs
   * every request (all methods) with X-KM-* headers.
   * Also includes `signing_public_key`, `signing_key_type`, and `device_id`
   * in the `register()` payload.
   *
   * Default: **false** — behaviour is byte-identical to previous releases.
   * Requires the backend project to have `require_signing=true` to enforce
   * signature verification.
   *
   * Optional: supply your own `keyStore` and/or `signer` for testing.
   */
  enableSigning?: boolean;
  /**
   * Refuse every request while certificate pinning is not active.
   *
   * Pinning is off by default and `enableEspressoPinning` returns `false` (it never
   * throws) when the library is missing or the pins are refused, so an app that
   * forgot it would otherwise run unpinned without a sign. With `requirePinning:
   * true` each call fails with an `EspressoNotifyError` of code `PINNING_NOT_ACTIVE`
   * and nothing is sent, until `enableCertificatePinning` or `enableEspressoPinning`
   * succeeds. The calls that never throw (the tracking events) are dropped.
   * Applies to the default transport and to one you pass in `transport`.
   *
   * Default: **false**.
   */
  requirePinning?: boolean;
  /** @internal Override KeyStore for testing. */
  _keyStore?: KeyStore;
  /** @internal Override Signer for testing. */
  _signer?: Signer;
  /**
   * Enable device attestation orchestration (#814).
   *
   * When true: `devices.attest()` runs the native attestation flow
   * (challenge → native attest → verify) and FLAGS the existing per-install
   * signing key as attested on the backend (register-first; it does NOT replace
   * the signing key). On iOS this uses Apple App Attest; on Android it uses
   * Play Integrity via Firebase App Check. Both native modules are OPTIONAL peer
   * deps — when absent, `attest()` is a graceful no-op.
   *
   * **Requires `enableSigning: true`.** Attestation is bound to the persisted
   * per-install `device_id` (the same value sent as `X-KM-Device-Id`), which is
   * produced by the signing session. Without signing there is no stable
   * device_id to attest, so `attest()` no-ops.
   *
   * Default: **false** — total no-op; behaviour is byte-identical to releases
   * without attestation, and no network call is made.
   */
  enableAttestation?: boolean;
  /** @internal Override AttestationProvider for testing. */
  _attestationProvider?: AttestationProvider;
}

type RequestFn = (path: string, options?: RequestInit) => Promise<unknown>;
type TokenGetter = () => string | undefined;
type PlatformGetter = () => "ios" | "android" | undefined;
type ProviderGetter = () => 'expo' | 'fcm' | 'apns' | undefined;

/** The most characters of a link the SDK opens. @internal */
const MAX_DEEP_LINK_LENGTH = 2048;

/** Schemes that are never opened, whatever the allow-list says: code, local files, intents. @internal */
const REFUSED_LINK_SCHEMES = new Set(['javascript', 'data', 'file', 'vbscript', 'blob', 'about', 'intent', 'content']);

/** The reason a link is not opened; 'ok' when it may be. @internal */
type DeepLinkVerdict = 'ok' | 'refused' | 'not_allowed';

/** An entry of deepLinkAllowList: a scheme, or an HTTPS authority (host and optional port). @internal */
type AllowEntry = { scheme: string } | { httpsAuthority: string };

/** Parses an allow-list; an entry of another shape is dropped. @internal */
function _parseAllowList(list: unknown): AllowEntry[] {
  if (!Array.isArray(list)) return [];
  const out: AllowEntry[] = [];
  for (const raw of list) {
    if (typeof raw !== 'string') continue;
    const scheme = /^([A-Za-z][A-Za-z0-9+.-]*):(?:\/\/)?$/.exec(raw);
    if (scheme) { out.push({ scheme: scheme[1].toLowerCase() }); continue; }
    const origin = /^https:\/\/([^/?#@\s]+)$/i.exec(raw);
    if (origin) out.push({ httpsAuthority: origin[1].toLowerCase() });
  }
  return out;
}

/** Decides whether `url` may be opened with this allow-list. Pure. @internal */
function _deepLinkVerdict(url: string, allow: AllowEntry[]): DeepLinkVerdict {
  if (url.length > MAX_DEEP_LINK_LENGTH || /[\s\u0000-\u001f\u007f-\u009f]/.test(url)) return 'refused';
  const m = /^([A-Za-z][A-Za-z0-9+.-]*):/.exec(url);
  if (!m) return 'refused';
  const scheme = m[1].toLowerCase();
  if (REFUSED_LINK_SCHEMES.has(scheme)) return 'refused';
  const authority = /^[A-Za-z][A-Za-z0-9+.-]*:\/\/([^/?#]*)/.exec(url)?.[1];
  if (scheme === 'https' || scheme === 'http') {
    if (!authority || authority.includes('@')) return 'refused';
  }
  for (const entry of allow) {
    if ('scheme' in entry && entry.scheme === scheme) return 'ok';
    if ('httpsAuthority' in entry && scheme === 'https' && authority?.toLowerCase() === entry.httpsAuthority) return 'ok';
  }
  return 'not_allowed';
}

/** The reasons already warned about in this app run: each warning shows once. @internal */
const _deepLinkWarned = new Set<DeepLinkVerdict>();

/**
 * True for the id a library reports when the notification itself was tapped, not an action button: no id, the
 * default action of expo-notifications, and the `default` press action of notify-kit.
 * @internal
 */
function _isDefaultAction(actionId: string | undefined): boolean {
  if (actionId === undefined || actionId === null || actionId === '') return true;
  return actionId === 'default' || (!!Notifications?.DEFAULT_ACTION_IDENTIFIER && actionId === Notifications.DEFAULT_ACTION_IDENTIFIER);
}

/** Whether the server takes this as the `action_id` of a click: 1 to 64 characters, no control or format character. @internal */
function _validActionId(actionId: unknown): actionId is string {
  return typeof actionId === 'string' && actionId.length > 0 && [...actionId].length <= 64 && !/[\p{Cc}\p{Cf}]/u.test(actionId);
}

/** What iOS reports when the user dismisses a push of a category registered with `customDismissAction`. @internal */
const APPLE_DISMISS_ACTION_IDENTIFIER = 'com.apple.UNNotificationDismissActionIdentifier';

/** The category of the notification that was tapped, for the push_open trigger: the adapter's, else a text key of the push data. @internal */
function _openedCategory(info: OpenedInfo): string | undefined {
  if (typeof info.category === 'string' && info.category) return info.category;
  const data = info.data ?? {};
  for (const key of ['categoryId', 'category_id', 'category']) {
    const value = data[key];
    if (typeof value === 'string' && value) return value;
  }
  return undefined;
}

// The in-app messages (see src/inapp): the engine, the host store and the secret of the device behind `client.inApp`.
import { createNativeInApp } from './inapp'
import type { InAppApi, NativeInAppRuntime } from './inapp'
import { noteEtag } from './inapp/etag'

/**
 * True for the response of a dismissal (a swipe away), not a tap: the Apple identifier, or the constant that
 * expo-notifications exports when a version of it does. A dismissal is never an open. @internal
 */
function _isDismissAction(actionId: string | undefined): boolean {
  if (!actionId) return false;
  return actionId === APPLE_DISMISS_ACTION_IDENTIFIER || (!!Notifications?.DISMISS_ACTION_IDENTIFIER && actionId === Notifications.DISMISS_ACTION_IDENTIFIER);
}

export class PushClient {
  private readonly projectId: string;
  private readonly baseURL: string;
  private _pushToken?: string;
  private _platform?: "ios" | "android";
  private _provider?: 'expo' | 'fcm' | 'apns';
  /** All active auto-tracking unsubscribes — cleaned up in destroy(). */
  private _trackingUnsubscribes: Array<() => void> = [];
  private _zoneListening = false;
  private readonly _transport: Transport;
  /** Which stack sends the requests: `'native'` (the native module), `'custom'` (`ClientConfig.transport`) or `'js'` (`fetch`). */
  public readonly transportKind: TransportKind;
  private readonly _displayAdapter: DisplayAdapter;
  private readonly _autoTrack: boolean;
  /** The handlers of onNotificationOpened, in the order they were registered. */
  private _openedHandlers: NotificationOpenedHandler[] = [];
  /** The tap that launched the app, when it arrived before any handler existed; the first handler gets it. */
  private _pendingLaunchTap: NotificationOpenedEvent | null = null;
  /** The last pushes whose dismissal was recorded, so that two listeners of one response record it once. */
  private _dismissedSeen: string[] = [];
  private _responseListening = false;
  private _silentListening = false;
  private readonly _handleDeepLinks: boolean;
  private readonly _clearBadgeOnOpen: boolean;
  private readonly _clearNotificationsOnOpen: boolean;
  private readonly _allowList: AllowEntry[];
  private readonly _queue: EventQueue | null;
  /** The batcher of the delivery events; there with the offline queue, which keeps what it cannot send. */
  private readonly _batcher: TrackBatcher | null;

  /** The stores that hold the keys of `RN_STORAGE_KEYS` (the one of request signing, the one of the queue), each once. */
  private readonly _wipeStores: KeyStore[] = [];
  private _signingSession: SigningSession | null = null;
  private _signer: Signer | null = null;
  /**
   * What the one erase of `wipeLocalData` goes through, below the gate: the signing transport, or the plain one when
   * signing is off (also when no storage package is installed) or the signing key lives in memory only (`MemoryKeyStore`). The erase is never signed with a key that
   * does not survive the app.
   */
  private readonly _eraseInner: Transport;
  private readonly _gate: NetworkGate;
  private readonly _gateTransport: GateTransport;

  public readonly devices: Devices;
  /**
   * The in-app messages: `start`, `pause`, `resume`, `setEnabled`, `screen`, `track`, `setContext`, `refresh`, `explain`, `onBeforeDisplay`, `on`,
   * `registerRenderer`, `dismissCurrent`, `notifyReady`, `suppressUntil` and `clear`, the same names and types as `push.inApp` of the Web SDK. Mount
   * `InAppHost` once at the root to draw them. `devices.trackEvent` feeds them too.
   */
  public readonly inApp: InAppApi;
  /** @internal The engine, the host store and the secret of the device behind `inApp`. */
  public readonly _inApp: NativeInAppRuntime;
  /** @internal What the hooks sent that worked, by session: they register and identify only on a change or a new session. */
  public readonly registration: RegistrationTracker;

  constructor(config: ClientConfig) {
    this.warnMissingOptionalDeps();
    this.validateProjectId(config.projectId);
    const mode = config.privateTransport === undefined ? 'auto' : config.privateTransport;
    if (mode !== 'auto' && mode !== 'native' && mode !== 'js') {
      throw new Error("❌ Validation Error: 'privateTransport' must be 'auto', 'native' or 'js'.");
    }
    this.projectId = config.projectId;
    this._pushToken = config.pushToken;
    this._platform = config.platform;
    this._provider = config.provider;
    this.baseURL = config._apiUrl ?? API_URL;

    // Resolve adapters — injected takes priority, then auto-select defaults
    let plainTransport: Transport;
    if (config.transport) {
      plainTransport = config.transport;
      this.transportKind = 'custom';
    } else if (mode === 'js') {
      plainTransport = new FetchTransport(this.baseURL, this.projectId);
      this.transportKind = 'js';
    } else {
      const { module: nativeModule, reason } = inspectNativeModule();
      if (nativeModule) {
        plainTransport = new NativeTransport(this.baseURL, this.projectId, nativeModule);
        this.transportKind = 'native';
      } else if (mode === 'native') {
        plainTransport = new UnavailableTransport(reason ?? 'not_linked');
        this.transportKind = 'js'; // nothing sends: the native transport is not the one in use
      } else {
        warnNativeFallbackOnce(reason ?? 'not_linked');
        plainTransport = new FetchTransport(this.baseURL, this.projectId);
        this.transportKind = 'js';
      }
    }
    const baseFetch: Transport = config.requirePinning ? new PinningGuardTransport(plainTransport, this.transportKind) : plainTransport;
    this._displayAdapter = config.displayAdapter ?? resolveDisplayAdapter();
    const deviceInfo = config.deviceInfo ?? resolveDeviceInfo();

    // ── Signing (#813) ──────────────────────────────────────────────────────
    let signingSession: SigningSession | null = null;

    if (config.enableSigning) {
      const keyStore = config._keyStore ?? resolveKeyStore();
      const signer   = config._signer   ?? resolveSecureSign();
      if (keyStore && signer) {
        signingSession  = new SigningSession(keyStore, signer);
        this._signingSession = signingSession;
        this._signer = signer;
        this._wipeStores.push(keyStore);
        this._transport = new SigningTransport(baseFetch, signingSession, signer);
        this._eraseInner = keyStore instanceof MemoryKeyStore ? baseFetch : this._transport;
      } else {
        // Signing requested but impossible: say so. Without a storage package nothing keeps the device id and the key
        // between app starts, so the SDK signs nothing and sends no key (Q22); without the signer it cannot sign.
        this._transport = baseFetch;
        if (!signer) _warnSigningUnavailable();
        if (!keyStore) _logSigningStorageMissing();
        this._eraseInner = baseFetch;
      }
    } else {
      this._transport = baseFetch;
      this._eraseInner = baseFetch;
    }

    // ── Consent gate (requireConsent) ───────────────────────────────────────
    // The store is resolved once: the gate, the queue and the register read the one `espresso.deviceId` through it.
    // The gate sits outside the signing, so a request that is refused is never signed and never reaches the network.
    const queueStore = config._queueStore ? { store: config._queueStore, persistent: true } : resolveQueueStore();
    this._gate = new NetworkGate(config.requireConsent === true, queueStore.store);
    this._gateTransport = new GateTransport(this._transport, this._gate);
    this._transport = this._gateTransport;

    // ── Attestation (#814) ──────────────────────────────────────────────────
    // Total no-op unless explicitly enabled. Attestation needs the persisted
    // per-install device_id from the signing session, so resolve a provider only
    // when enabled (Devices.attest() additionally guards on signingSession).
    let attestationProvider: AttestationProvider | null = null;
    if (config.enableAttestation) {
      const resolvedPlatform =
        config.platform ?? (RNPlatform?.OS as 'ios' | 'android' | undefined);
      attestationProvider = resolveAttestationProvider(
        resolvedPlatform,
        config._attestationProvider,
      );
    }

    // ── Offline queue ───────────────────────────────────────────────────────
    const queueConfig = config.offlineQueue;
    if (queueConfig?.enabled === false) {
      this._queue = null;
    } else {
      const requested = queueConfig?.maxItems;
      const maxItems =
        typeof requested === 'number' && Number.isFinite(requested) && requested >= 1
          ? Math.min(Math.floor(requested), QUEUE_MAX_ITEMS_LIMIT)
          : QUEUE_DEFAULT_MAX_ITEMS;
      const resolved = queueStore;
      this._queue = new EventQueue(
        this._gateTransport.requestFast.bind(this._gateTransport),
        () => this._pushToken,
        resolved.store,
        resolved.persistent,
        `${RN_STORAGE_KEYS.eventQueue}${this.projectId.replace(/[^A-Za-z0-9._-]/g, '_')}`,
        maxItems,
        this._gate,
      );
      this._queue.start();
      // Consent of an earlier run, read from the store after the client was made: what waited is sent now.
      this._gate.onOpen(() => { void this._queue?.release(); });
      // Turned off: nothing waits, in memory or in the store, not even what an earlier launch left.
      this._gate.onDisabled(() => { void this._queue?.wipe(); });
    }

    // The store of the queue is the one of the register ledger and of the install id; the signing store may be another object.
    if (!this._wipeStores.some((known) => known === queueStore.store || (known.backing !== undefined && known.backing === queueStore.store.backing))) {
      this._wipeStores.push(queueStore.store);
    }
    this.registration = new RegistrationTracker(
      config._queueStore ?? resolveQueueStore().store,
      `${RN_STORAGE_KEYS.registration}${this.projectId.replace(/[^A-Za-z0-9._-]/g, '_')}`,
      { getAppVersion: () => deviceInfo.collect().appVersion },
    );

    const queue = this._queue;
    this._batcher = queue
      ? new TrackBatcher({
          request: this._gateTransport.requestFast.bind(this._gateTransport),
          classify: _classifySendError,
          pausedUntil: () => queue.pausedUntil(),
          sendSingle: (path, body) => queue.sendAsked(path, body, false),
          keep: (path, body, outcome) => queue.keep(path, body, outcome),
          refused: (status, code) => { void queue.refused(status, code); },
          delivered: () => queue.delivered(),
        })
      : null;

    this.devices = new Devices(
      this._transport.request.bind(this._transport),
      () => this._pushToken,
      () => this._platform,
      () => this._provider,
      deviceInfo,
      this._displayAdapter,
      signingSession,
      attestationProvider,
      this._queue,
      this._batcher,
      typeof config.identityTokenProvider === 'function' ? config.identityTokenProvider : null,
      queueStore.store,
      () => this._wipeAfterConfirmedErase(),
      this._gate,
      this._gateTransport.requestFast.bind(this._gateTransport),
    );

    const asyncStorage = OptAsyncStorage?.default ?? OptAsyncStorage;
    this._inApp = createNativeInApp({
      projectKey: this.projectId,
      baseUrl: this.baseURL,
      transport: this._transport,
      secretStore: queueStore.store,
      cacheStore: config._queueStore ? queueStore.store : asyncStorage?.getItem && asyncStorage?.setItem ? new AsyncStorageKeyStore(asyncStorage) : null,
      deviceId: () => this.devices._inAppDeviceId(),
      externalId: () => this.devices._currentExternalId(),
      tokenSource: { get: async () => this.devices._identityTokenOf() ?? null, renew: () => this.devices._renewIdentityTokenForInApp() },
      platform: () => this._platform ?? (RNPlatform?.OS === 'android' ? 'android' : 'ios'),
      appVersion: () => deviceInfo.collect().appVersion,
      locale: () => readLocalization().locale,
      appState: RNAppState,
      linking: RNLinking,
      setAttribute: async (key, value) => { await this.devices.updateMetadata({ [key]: value }); },
      permission: { get: async () => (await resolvePushProvider()?.getPermissionStatus?.()) ?? null, request: async () => (await resolvePushProvider()?.requestPermissions()) ?? null },
      attach: (control) => {
        this._listenForTaps(); // the taps feed the push_open trigger; the push received in the foreground refreshes the set
        const off = this._displayAdapter.onReceived(() => control.pushReceived());
        this._trackingUnsubscribes.push(off);
        return off;
      },
      autoStart: config.inApp?.autoStart,
    });
    this.inApp = this._inApp.api;
    // One change of person at a time: a switch of user asks for two (anonymous, then the new user), and the core drops
    // a change that arrives while it is still opening the person before.
    let personChange: Promise<void> | null = null;
    this.devices._inApp = {
      identityChanged: (externalId, incoming) => { void eraseStoredInbox(asyncStorage, this.projectId, externalId ?? incoming); // the stored inbox of anyone else goes too
        const change = () => this._inApp.api.control.identityChanged(externalId, incoming).catch(() => undefined);
        const next = personChange ? personChange.then(change) : change();
        personChange = next;
        void next.then(() => { if (personChange === next) personChange = null; });
      },
      registered: (answer) => { void this._inApp.credential.adopt(answer); },
      track: (name) => { this._inApp.api.track(name); },
    };

    this._autoTrack = config.autoTrack !== false;
    this._handleDeepLinks = config.handleDeepLinks === true;
    this._clearBadgeOnOpen = config.clearBadgeOnOpen !== false;
    this._clearNotificationsOnOpen = config.clearNotificationsOnOpen === true;
    this._allowList = _parseAllowList(config.deepLinkAllowList);
    if (config.onNotificationOpened) this._openedHandlers.push(config.onNotificationOpened);
    if (this._autoTrack) {
      this._setupAutoTracking();
    } else {
      if (this._openedHandlers.length > 0) this._listenForTaps();
      if (this._queue || this._clearBadgeOnOpen || this._clearNotificationsOnOpen) this._listenForForeground();
    }
    this._listenForSilent();
    const projectKey = this.projectId.replace(/[^A-Za-z0-9._-]/g, '_');
    this.devices._userLinks = new UserLinks(queueStore.store, `${RN_STORAGE_KEYS.unlinkPending}${projectKey}`, `${RN_STORAGE_KEYS.linkedUser}${projectKey}`, this.projectId);
    this.devices._gateRefusal = async () => {
      if (!this._gate.loaded) await this._gate.ready;
      return this._gateTransport.refusal();
    };
    this.devices._forgetIdentifyRecord = () => this.registration.forget('identify');
    this.devices._startUnlink();
    this._gate.onOpen(() => { void this.devices._unlinkWhenOpen(); });
    this.devices._onRegistered = () => this._listenForTimeZone();
    if (typeof config.renewPushToken === 'function') {
      this.devices._tokenRenewal = {
        renew: config.renewPushToken,
        adopt: (fresh) => { this.pushToken = fresh.token; this.provider = fresh.provider; },
      };
    }
    if (RNAppState?.currentState === 'active') this._clearOnOpen(); // the app starts in the foreground: that is an open
    _liveClient = this;
  }

  /** What `capabilities()` reports about this client. @internal */
  public _capabilityReport(): { provider: string; autoTrack: boolean; requireConsent: boolean; consentGiven: boolean; signingEnabled: boolean } {
    return {
      provider: this._provider ?? (Notifications ? 'expo' : FirebaseMessaging ? 'fcm' : 'expo'),
      autoTrack: this._autoTrack,
      requireConsent: this._gate.required,
      consentGiven: this._gate.consentGiven,
      signingEnabled: this._signingSession !== null,
    };
  }

  /**
   * Calls `listener` for every silent push (data only, no title and no body) that reaches the app, with
   * `{ notificationId, data }`. A silent push that arrived while no listener existed (for example the one that woke
   * the app) waits in memory, at most 10 of them for 60 seconds, and the first listener gets them in order; a message
   * id is delivered once. Nothing is written to disk and a silent push is never reported as received. Delivery is
   * best effort: the system decides when a background push runs. Returns a function that removes the listener.
   *
   * @example
   * const off = push.onSilentPush(({ data }) => refreshOrders(data.orderId))
   */
  public onSilentPush(listener: SilentPushListener): () => void {
    this._listenForSilent();
    return silentPushHub.subscribe(listener);
  }

  /** Starts the one subscription to the silent pushes of the adapter, if it has one and it is not running. */
  private _listenForSilent(): void {
    if (this._silentListening || typeof this._displayAdapter.onSilent !== 'function') return;
    this._silentListening = true;
    try {
      this._trackingUnsubscribes.push(this._displayAdapter.onSilent((event) => silentPushHub.push(event)));
    } catch { /* best-effort */ }
  }

  /**
   * Sends every event the offline queue is holding, now: the wait of each event and a `Retry-After` do not hold it
   * back. Resolves when the pass ends and never rejects; an event that fails again stays queued. It does nothing
   * when the queue is turned off.
   */
  public async flush(): Promise<void> {
    if (this._batcher) await this._batcher.flush();
    if (this._queue) await this._queue.flush('force');
  }

  /**
   * How many events wait in the offline queue, and how many it gave up on (over the cap, older than 3 days, or
   * refused by the server for good). Both are 0 when the queue is turned off.
   */
  public async queueStats(): Promise<OfflineQueueStats> {
    return this._queue ? this._queue.stats() : { pending: 0, dropped: 0 };
  }

  /**
   * Deletes what the SDK keeps for the user on this device at once, then erases the device on the server in one request:
   * the events that wait in the offline queue, the user and the identity tokens the client holds, the record of what was
   * registered, the consent and the in-app data. The install id (`espresso.deviceId`), the request signing key and the
   * push token the client holds stay until the server answers.
   *
   * The request is a single `DELETE /v1/devices` with the old `device_id` only (never the push token, so a row the device
   * registered under an earlier token is reached too), signed with the current key when request signing applies, and with
   * the identity token the client held for the old user. That token is read before the wipe, lives in memory for that one
   * call and is never stored or logged. The call is never repeated: not at the next start, not before a `register`.
   *
   * - The server answers 204, or 404 `not_found`: the SDK drops the signing key, the install id and the push token the
   *   client holds, and the next `register` starts a new device (give it a push token; the one of the client is gone).
   * - Any other answer, a timeout or no network: they stay, the SDK logs one warning (`device_erase_not_confirmed`) and the
   *   device is still on the server. Remove it from your backend with the secret key (`DELETE /v1/devices`) or in the
   *   dashboard. A `register` after it goes on under the same id.
   *
   * Resolves when the local data is gone and the request has its answer; never rejects. The choice of `disableSDK` is
   * kept. For an erase that must fail loudly, call `devices.forgetDevice`.
   *
   * @example
   * await push.wipeLocalData()
   */
  public async wipeLocalData(): Promise<void> {
    const held = await this._readBeforeWipe();
    await this._wipeLocalSteps(held !== null);
    if (held === null) {
      // No install id: this install never registered, so there is nothing to erase on the server and nothing to keep.
      await this._dropSigningIdentity();
      return;
    }
    if (await this._eraseDeviceOnce(held)) await this._dropDevice();
    else {
      // The one warning of an erase the server did not confirm: a fixed text, no id, token or answer is ever in it.
      console.warn(
        '[espresso-notify] device_erase_not_confirmed: wipeLocalData cleared this phone, but the server did not confirm the erase ' +
        'of the device, so it keeps its id. Remove it with your secret key or in the dashboard.',
      );
    }
  }

  /**
   * What the wipe is about to lose and the erase needs, read first: the install id, the identity token the client holds for
   * the old user (in memory for the one erase request, never stored) and what the consent gate says now. Null when the
   * install has no id. Never throws.
   */
  private async _readBeforeWipe(): Promise<{ deviceId: string; identityToken: string | undefined; refusal: EspressoNotifyError | null } | null> {
    try {
      const identityToken = this.devices._identityTokenOf();
      if (!this._gate.loaded) await this._gate.ready;
      const refusal = this._gateTransport.refusal();
      let deviceId: string | null | undefined = this._signingSession?.deviceId;
      for (const store of this._wipeStores) {
        if (deviceId) break;
        try { deviceId = await store.getItem(RN_STORAGE_KEYS.deviceId); } catch { /* the next store may answer */ }
      }
      return deviceId ? { deviceId, identityToken, refusal } : null;
    } catch {
      return null;
    }
  }

  /**
   * The one `DELETE /v1/devices` of `wipeLocalData`. True when the server confirmed it (2xx, or 404 `not_found`: nothing
   * left to erase); false for any other answer, a timeout, no network, or a gate that was closed when the app called. It
   * writes nothing and sends nothing a second time. Never throws.
   */
  private async _eraseDeviceOnce(held: { deviceId: string; identityToken: string | undefined; refusal: EspressoNotifyError | null }): Promise<boolean> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      if (held.refusal) return false;
      const body = JSON.stringify(held.identityToken
        ? { device_id: held.deviceId, identity_token: held.identityToken }
        : { device_id: held.deviceId });
      const sent = Promise.resolve(this._eraseInner.request('/v1/devices', { method: 'DELETE', body }));
      sent.catch(() => { /* a lost race is read below */ });
      const timedOut = new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), DEVICE_ERASE_TIMEOUT_MS);
      });
      await Promise.race([sent, timedOut]);
      return true;
    } catch (error) {
      return error instanceof EspressoNotifyHttpError && error.status === 404 && error.code === 'not_found';
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
  }

  /** What `forgetDevice` runs once the server answered 204 or 404: the local steps and the confirmed branch. Never rejects. */
  private async _wipeAfterConfirmedErase(): Promise<void> {
    await this._wipeLocalSteps(false);
    await this._dropDevice();
  }

  /**
   * The local half of the wipe, at once: the user and the tokens, the consent, the offline queue, the register record, the
   * consent answer and the in-app data. `keepDevice` leaves the install id, the signing key and the push token for the
   * erase request. Never rejects.
   */
  private async _wipeLocalSteps(keepDevice: boolean): Promise<void> {
    this.devices._eraseIdentity();
    this._gate.reset();
    const steps: Array<() => Promise<unknown> | void> = [
      () => this._queue?.wipe(),
      () => this.registration.reset(),
      () => this.devices._userLinks.forget(),
      () => this._eraseKeys(keepDevice),
      () => this._wipeInApp(),
    ];
    for (const step of steps) {
      try { await step(); } catch { /* best effort: the next step still runs */ }
    }
  }

  /**
   * Tells the client whether the user gave consent. Only matters with `requireConsent`. `true` lets the client make
   * requests and sends the events that waited; it is kept across restarts. `false` closes the gate again and removes
   * the kept answer; what is already stored stays until it is sent or erased. Resolves when it is done and never
   * rejects.
   *
   * @example
   * await push.setConsent(true)
   */
  public async setConsent(granted: boolean): Promise<void> {
    await this._gate.setConsent(granted === true);
  }

  /**
   * Turns the SDK off: it makes no request, reports nothing and holds no event, and the events that wait are deleted,
   * in memory and in the store. The choice is kept and holds after the app restarts, until `enableSDK()`. The calls
   * that need the server reject with `EspressoNotifyError` of code `SDK_DISABLED`. `wipeLocalData` and `forgetDevice`
   * leave the choice as it is. Resolves when it is done and never rejects.
   *
   * @example
   * await push.disableSDK()
   */
  public async disableSDK(): Promise<void> {
    await this._gate.disable();
    await this._queue?.wipe();
  }

  /**
   * Turns the SDK on after `disableSDK()`: requests go out again, and what the app reports from now on is sent. What was
   * reported while it was off is gone. With `requireConsent`, consent is still asked for. Resolves when it is done and
   * never rejects.
   *
   * @example
   * await push.enableSDK()
   */
  public async enableSDK(): Promise<void> {
    await this._gate.enable();
    this._queue?.tokenSet();
  }

  /** The cache, the state and the queued events of the in-app messages, and the secret of the device. */
  private async _wipeInApp(): Promise<void> {
    await this._inApp.api.clear();
    await this._inApp.credential.forget(); await eraseStoredInbox(OptAsyncStorage?.default ?? OptAsyncStorage, this.projectId);
  }

  /**
   * The consent answer, in each store; unless `keepDevice`, the install id and the public key of request signing too (see
   * `_dropSigningIdentity`).
   */
  private async _eraseKeys(keepDevice: boolean): Promise<void> {
    for (const store of this._wipeStores) {
      try { await _forgetKey(store, RN_STORAGE_KEYS.consent); } catch { /* the other keys are still deleted */ }
    }
    if (!keepDevice) await this._dropSigningIdentity();
  }

  /** The install id and the public key of request signing, in each store, and the signing key in the native signer. */
  private async _dropSigningIdentity(): Promise<void> {
    for (const store of this._wipeStores) {
      for (const key of [RN_STORAGE_KEYS.deviceId, RN_STORAGE_KEYS.signingPublicKey]) {
        try { await _forgetKey(store, key); } catch { /* the other keys are still deleted */ }
      }
    }
    this._signingSession?.reset();
    try { await this._signer?.deleteKey?.(SIGNING_KEY_ID); } catch { /* the next generate replaces the key */ }
  }

  /**
   * The confirmed branch: the server erased the device (or no longer knows it), so the signing key, the install id and the
   * push token the client holds go, and the next `register` starts a new device. A kept id and key would be refused on the
   * next register, because the erase deleted the key the server held for that id.
   */
  private async _dropDevice(): Promise<void> {
    await this._dropSigningIdentity();
    await this.devices._userLinks.clearMark(); // nothing of the device is linked to anyone any more
    this._pushToken = undefined;
  }

  /**
   * Calls `handler` once for every tap on a notification, with `{ notificationId, data, url, actionId }`, while the
   * app runs and for the tap that launched it. Returns a function that removes the handler.
   *
   * The tap that launched the app can arrive before your code runs (the hook creates its client after it
   * registered the device). When it arrived while no handler existed, the first handler registered gets it, once.
   * A tap while the app runs with no handler is not kept.
   *
   * Your handler's errors are swallowed and never reach the tracking. See `handleDeepLinks` to let the SDK open
   * the link of the notification.
   *
   * @example
   * const off = push.onNotificationOpened(({ data, url }) => router.push(url ?? `/orders/${data.orderId}`))
   */
  public onNotificationOpened(handler: NotificationOpenedHandler): () => void {
    if (typeof handler !== 'function') return () => { /* nothing to remove */ };
    this._openedHandlers.push(handler);
    this._listenForTaps();
    const pending = this._pendingLaunchTap;
    if (pending) {
      this._pendingLaunchTap = null;
      this._callHandler(handler, pending);
    }
    return () => {
      this._openedHandlers = this._openedHandlers.filter((h) => h !== handler);
    };
  }

  /** Starts the one listener for taps (tracking and handlers), if it is not running. */
  private _listenForTaps(): void {
    if (this._responseListening) return;
    this._responseListening = true;
    const adapter = this._displayAdapter;
    const unsub = adapter.onOpened
      ? adapter.onOpened(espressoTapsOnly((info) => this._handleTap(info)))
      : adapter.onResponse(espressoTapsOnly((info) => this._handleTap({ notificationId: info.notificationId, actionId: info.actionId })));
    this._trackingUnsubscribes.push(unsub);
  }

  /** Records `dismissed` for a push once, whichever listener reports it first (the dismissal listener or the response one). */
  private _trackDismissedOnce(notificationId: string | number): void {
    const key = String(notificationId);
    if (this._dismissedSeen.includes(key)) return;
    this._dismissedSeen.push(key);
    if (this._dismissedSeen.length > 50) this._dismissedSeen.shift();
    this.devices.trackDismissed(notificationId);
  }

  /**
   * One response. A dismissal records `dismissed` (never `opened`) and reaches no handler. A tap: the tracking of
   * `opened` starts first, exactly as it did before the callback existed, then the handlers.
   */
  private _handleTap(info: OpenedInfo): void {
    if (info.dismissed || _isDismissAction(info.actionId)) {
      if (this._autoTrack && info.notificationId) this._trackDismissedOnce(info.notificationId);
      return;
    }
    this._clearOnOpen();
    this._inApp.api.control.pushOpened(_openedCategory(info)); // the push_open trigger of the in-app messages (no effect until they start)
    if (this._autoTrack && info.notificationId) {
      // The body of the push is an `opened`; an action button is one `clicked` with the id of the button, never both.
      if (_isDefaultAction(info.actionId)) this.devices.trackOpen(info.notificationId);
      else this.devices.trackClick(info.notificationId, undefined, info.actionId);
    }
    const data = info.data ?? {};
    const rawUrl = data.url;
    const event: NotificationOpenedEvent = {
      notificationId: info.notificationId,
      data,
      url: typeof rawUrl === 'string' && rawUrl ? rawUrl : undefined,
      actionId: _isDefaultAction(info.actionId) ? undefined : info.actionId, ...(typeof info.replyText === 'string' && info.replyText !== '' ? { replyText: info.replyText } : {}),
    };
    if (this._openedHandlers.length === 0) {
      if (info.coldStart) this._pendingLaunchTap = event;
    } else {
      for (const handler of [...this._openedHandlers]) this._callHandler(handler, event);
    }
    if (this._handleDeepLinks && event.url && event.actionId === undefined) this._openLink(event.url);
  }

  /** `clearBadgeOnOpen` and `clearNotificationsOnOpen`: the app came to the foreground or a push was tapped. Never throws. */
  private _clearOnOpen(): void {
    if (this._clearBadgeOnOpen) void this.devices.clearBadge();
    if (this._clearNotificationsOnOpen) {
      try {
        const done = this._displayAdapter.dismissDelivered?.();
        if (done && typeof done.then === 'function') done.then(undefined, () => { /* best-effort */ });
      } catch { /* best-effort */ }
    }
  }

  /** Opens the link of a tap if the allow-list lets it; every failure ends here. */
  private _openLink(url: string): void {
    try {
      const verdict = _deepLinkVerdict(url, this._allowList);
      if (verdict !== 'ok') {
        if (!_deepLinkWarned.has(verdict)) {
          _deepLinkWarned.add(verdict);
          // Never the URL: it can carry a token. The scheme is enough to find the push.
          console.warn(
            verdict === 'refused'
              ? '[espresso-notify] handleDeepLinks: a notification link was not opened because its scheme is never opened ' +
                '(javascript, data, file, vbscript, blob, about, intent, content), or it is too long, has spaces or carries credentials.'
              : '[espresso-notify] handleDeepLinks: a notification link was not opened because its scheme or host is not in ' +
                'deepLinkAllowList. Add its scheme (for example "myapp://") or its HTTPS origin to the list.',
          );
        }
        return;
      }
      const opened = RNLinking?.openURL?.(url);
      if (opened && typeof opened.then === 'function') opened.then(undefined, () => { /* no app can open it */ });
    } catch { /* no app can open it */ }
  }

  /** Calls one handler; a throw or a rejection ends here. */
  private _callHandler(handler: NotificationOpenedHandler, event: NotificationOpenedEvent): void {
    try {
      const result = handler(event);
      if (result && typeof (result as Promise<void>).then === 'function') {
        (result as Promise<void>).then(undefined, () => { /* the app's error is the app's */ });
      }
    } catch { /* the app's error is the app's */ }
  }

  get pushToken(): string | undefined { return this._pushToken; }
  set pushToken(value: string | undefined) {
    this._pushToken = value;
    if (value) this._queue?.tokenSet();
  }

  get platform(): "ios" | "android" | undefined { return this._platform; }
  set platform(value: "ios" | "android" | undefined) { this._platform = value; }

  get provider(): 'expo' | 'fcm' | 'apns' | undefined { return this._provider; }
  set provider(value: 'expo' | 'fcm' | 'apns' | undefined) { this._provider = value; }

  /**
   * Registers listeners that automatically track open/received/dismissed events
   * and app_opened (influenced-open) events. Called automatically unless
   * `autoTrack: false`.
   *
   * Requires the notification payload to include `notificationId`:
   * ```json
   * { "notificationId": 42 }
   * ```
   */
  private _setupAutoTracking() {
    // Track notification taps / opens (the same listener feeds onNotificationOpened)
    this._listenForTaps();

    // Track foreground delivery (#811)
    const unsubReceived = this._displayAdapter.onReceived((info) => {
      if (!isEspressoNotificationId(info.notificationId)) return;
      this.devices.trackReceived(info.notificationId);
    });
    this._trackingUnsubscribes.push(unsubReceived);

    // Track notification dismissals (#811)
    const unsubDismissed = this._displayAdapter.onDismissed((info) => {
      if (!isEspressoNotificationId(info.notificationId)) return;
      this._trackDismissedOnce(info.notificationId);
    });
    this._trackingUnsubscribes.push(unsubDismissed);

    // Track app foregrounding — drives influenced_open correlation (#811), and retries the offline queue
    this._listenForForeground();
  }

  /**
   * One listener of the app state. On the way to the foreground it reports `app_opened` (with autoTrack) and gives
   * the offline queue a chance to send what waits. AppState is lazy-required from react-native; it may be absent in
   * a web or test environment.
   */
  private _listenForForeground(): void {
    try {
      const AppState = RNAppState;
      if (AppState?.addEventListener) {
        let prevState: string = AppState.currentState ?? 'unknown';
        const subscription = AppState.addEventListener('change', (nextState: string) => {
          if (nextState === 'active' && prevState !== 'active') {
            if (this._autoTrack) this.devices.trackAppOpened();
            if (this._queue) void this._queue.flush('foreground');
            this._clearOnOpen();
          } else if (nextState !== 'active' && prevState === 'active') {
            void this._batcher?.flush(); // the app is leaving: the reports that wait their delay go now
          }
          prevState = nextState;
        });
        // AppState.addEventListener returns a subscription object with .remove() in RN >= 0.65
        this._trackingUnsubscribes.push(() => subscription?.remove?.());
      }
    } catch { /* AppState unavailable — web/test env; best-effort */ }
  }

  /**
   * One listener of the app state for the time zone: on the way to the foreground the device sends the zone again when
   * it changed since the last registration. It stands apart from `_listenForForeground`, which only runs for the apps
   * that track, queue or clear on open, and it starts with the first registration (a device that never registered has
   * no zone to resend). One listener, whatever the number of registrations. Best effort where AppState is missing.
   */
  private _listenForTimeZone(): void {
    if (this._zoneListening) return;
    this._zoneListening = true;
    try {
      const AppState = RNAppState;
      if (!AppState?.addEventListener) return;
      let prevState: string = AppState.currentState ?? 'unknown';
      const subscription = AppState.addEventListener('change', (nextState: string) => {
        if (nextState === 'active' && prevState !== 'active') this.devices._checkTimeZone();
        prevState = nextState;
      });
      this._trackingUnsubscribes.push(() => subscription?.remove?.());
    } catch { /* AppState unavailable — web/test env; best-effort */ }
  }

  /**
   * Decides, push by push, how a visible push shows while the app is open. The hook receives
   * `{ notificationId, title, body, data }` and returns `{ banner, list, sound, badge }` (a flag left out stays on) or
   * `null` to show nothing; `createNotificationHandler` runs it before your own handler. One hook at a time: a new call
   * replaces the old one, and a hook that throws falls back to the default. Returns a function that removes the hook.
   */
  public onForegroundNotification(hook: ForegroundHook): () => void {
    return setForegroundHook(hook);
  }

  /**
   * Removes all auto-tracking listeners. Call this when unmounting your root
   * component if you need to clean up (e.g., during hot reload in development).
   */
  public destroy() {
    if (_liveClient === this) _liveClient = null;
    for (const unsub of this._trackingUnsubscribes) {
      try { unsub(); } catch { /* best-effort */ }
    }
    this._trackingUnsubscribes = [];
    this._openedHandlers = [];
    this._pendingLaunchTap = null;
    this._responseListening = false;
    this._inApp.api.control.destroy();
    if (this._batcher) { void this._batcher.handOff(); this._batcher.destroy(); } // what waits its delay goes to the queue
    this._queue?.destroy();
  }

  private validateProjectId(id: string) {
    if (!id) {
      throw new Error("❌ projectId is required");
    }

    if (id.startsWith("sk_")) {
      throw new Error(
        "❌ Security Alert: You are using a Secret Key (sk_...) in the client-side SDK.\n" +
          "This is a severe security risk! A secret key belongs on your server, never in an app.\n" +
          "Use the public key (pk_...) instead: copy it in the dashboard, under your project, API keys.",
      );
    }

    if (!id.startsWith("pk_")) {
      console.warn(
        "⚠️ Warning: projectId should typically start with 'pk_'. Ensure you are using the correct identifier.",
      );
    }
  }

  private warnMissingOptionalDeps() {
    warnMissingOptionalDepsOnce();
  }
}

/** React Native sets `__DEV__`: true in development, false in a production build; web and Node have none. */
declare const __DEV__: boolean | undefined;

/** True once the missing-optional-packages warning was logged: it shows once per app run. @internal */
let _optionalDepsWarned = false;

/**
 * Logs ONE warning per app run when `expo-localization`, `expo-application` or `expo-device`
 * is missing, naming the packages and the fields the device registers without. Development
 * only (`__DEV__` is true; a production build, or a place without `__DEV__`, never logs it).
 * Never throws, whatever `console.warn` does.
 * @internal
 */
function warnMissingOptionalDepsOnce(): void {
  try {
    if (_optionalDepsWarned) return;
    if (typeof __DEV__ === "undefined" || __DEV__ !== true) return;
    if (process.env.NODE_ENV === "test") return;

    // If none of the expo-* packages are available, this is likely a bare React
    // Native environment — skip the warning entirely so we don't print an Expo
    // CLI command that would be wrong/confusing for non-Expo projects.
    const noExpoAtAll = !Notifications && !Localization && !Application && !Device;
    if (noExpoAtAll) return;

    const missing: { pkg: string; provides: string }[] = [];
    if (!Localization) missing.push({ pkg: "expo-localization", provides: "locale, timezone" });
    if (!Application) missing.push({ pkg: "expo-application", provides: "app_version" });
    if (!Device)      missing.push({ pkg: "expo-device",      provides: "os_version" });
    if (missing.length === 0) return;

    _optionalDepsWarned = true;
    const pkgList   = missing.map((m) => m.pkg).join(", ");
    const fieldList = missing.map((m) => m.provides).join(", ");
    const timeZoneNote = Localization
      ? ""
      : `\nWithout expo-localization the time zone of the device is not sent, so best-hour sending and ` +
        `quiet hours by time zone do not apply to this app.`;
    console.warn(
      `[espresso-notify] Some device metadata fields will be missing (${fieldList}).\n` +
      `Install the following optional packages to enable automatic collection:\n` +
      `  npx expo install ${missing.map((m) => m.pkg).join(" ")}\n` +
      `Missing: ${pkgList}` +
      timeZoneNote +
      `\n(This warning shows once per app run, in development only.)`,
    );
  } catch { /* a warning must never break the app */ }
}

// ─── Certificate / Public-Key Pinning (#808) ──────────────────────────────────

/**
 * Extracts the hostname from a URL string.
 * Returns null if the URL is empty or unparseable, which is what the build placeholder is: a build that was not given
 * a URL has no host to pin. This function must not name the placeholder: the build step writes the URL into the
 * `API_URL` constant only, and fails when the placeholder is anywhere else (BUG-1).
 * @internal
 */
export function _extractHost(url: string): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname || null;
  } catch {
    return null;
  }
}

/**
 * Enables TLS public-key pinning for the given hostnames.
 *
 * With the native module of the SDK linked, the pins go to the module, which pins the requests it sends, and to
 * `react-native-ssl-public-key-pinning` too when that is installed. Without the module only the library is used:
 * it patches the global networking layer once, and all subsequent `fetch` calls (including those made by
 * FetchTransport) are pinned.
 *
 * @param options - Map of hostname → pinning config (publicKeyHashes + optional
 *   includeSubdomains). publicKeyHashes are base64 SHA-256 of the cert SPKI.
 * @returns `true` if pinning was enabled (with the module linked: if the module accepted the pins), `false` if the
 *   library is absent and there is no module, or the pins were refused or failed to start (never throws).
 *
 * @example
 * await enableCertificatePinning({
 *   'api.espressonotify.com': {
 *     includeSubdomains: true,
 *     publicKeyHashes: ['abc123...', 'def456...'],
 *   },
 * });
 */
export async function enableCertificatePinning(
  options: Record<string, { includeSubdomains?: boolean; publicKeyHashes: string[] }>,
): Promise<boolean> {
  const native = inspectNativeModule().module;
  if (native) return enableNativePins(native, options);

  // No usable native module: the library alone, as before.
  if (!SslPinning?.initializeSslPinning) {
    console.warn(
      '[espresso-notify] react-native-ssl-public-key-pinning is not installed; ' +
      'certificate pinning is disabled. Install it to enable pinning.',
    );
    return false;
  }
  try {
    await SslPinning.initializeSslPinning(options);
    _libraryPinsActive = true;
    return true;
  } catch {
    warnPinningInitFailed();
    return false;
  }
}

/** The one warning for every way pinning fails to start: a fixed message with a code, never the text of another package. @internal */
function warnPinningInitFailed(): void {
  console.warn('[espresso-notify] Certificate pinning initialization failed (PINNING_INIT_FAILED); pinning stays off.');
}

/**
 * The pin entries the native module takes, from the options of `enableCertificatePinning`; null when the options have no
 * host, or a host without a list of hashes made of non-empty strings. The module checks the hashes themselves.
 * @internal
 */
function nativePinEntries(options: unknown): NativePinEntry[] | null {
  if (options === null || typeof options !== 'object' || Array.isArray(options)) return null;
  const entries: NativePinEntry[] = [];
  for (const [host, config] of Object.entries(options as Record<string, unknown>)) {
    const hashes = (config as { publicKeyHashes?: unknown } | null)?.publicKeyHashes;
    if (!host || !Array.isArray(hashes) || hashes.length === 0 || !hashes.every((h) => typeof h === 'string' && h !== '')) return null;
    entries.push({ host, includeSubdomains: (config as { includeSubdomains?: unknown }).includeSubdomains === true, pins: [...hashes] });
  }
  return entries.length === 0 ? null : entries;
}

/**
 * Pins with the native module (it pins the calls it sends) and, when the library is installed, with the library too (it
 * pins the calls made through `fetch`). Resolves true only when the module accepted the pins; a library that fails
 * after that only warns. The module's `setPins` finishes before this resolves, so a call made after `await` is pinned.
 * @internal
 */
async function enableNativePins(
  native: NativeTransportModule,
  options: Record<string, { includeSubdomains?: boolean; publicKeyHashes: string[] }>,
): Promise<boolean> {
  const entries = nativePinEntries(options);
  let accepted = false;
  if (entries) {
    try {
      accepted = (await native.setPins(entries)) === true;
    } catch { /* the text of a native error is never logged; the closed answer is false */ }
  }
  if (!accepted) {
    warnPinningInitFailed();
    return false;
  }
  _nativePinsActive = true;
  if (SslPinning?.initializeSslPinning) {
    try {
      await SslPinning.initializeSslPinning(options);
      _libraryPinsActive = true;
    } catch {
      warnPinningInitFailed();
    }
  }
  return true;
}

/** True when the pins are active on the path the SDK takes by default: the native module's when it is usable, else the library's. @internal */
function _defaultPathPinned(): boolean {
  return inspectNativeModule().module ? _nativePinsActive : _libraryPinsActive;
}

/**
 * Convenience wrapper that pins the Espresso Notify API hostname derived from
 * the build-injected `API_URL`.
 *
 * Returns `false` (with a warning) if `API_URL` is still the build placeholder
 * or is otherwise unparseable — this is safe to call
 * before the URL is substituted; pinning simply won't be active.
 *
 * @param publicKeyHashes - Base64 SHA-256 hashes of the cert Subject Public Key Info.
 * @param includeSubdomains - Whether to pin subdomains too (default: `true`).
 * @returns `true` if pinning was enabled successfully, `false` otherwise.
 */
export async function enableEspressoPinning(
  publicKeyHashes: string[],
  includeSubdomains = true,
): Promise<boolean> {
  const host = _extractHost(API_URL);
  if (!host) {
    console.warn(
      '[espresso-notify] enableEspressoPinning: API_URL is a placeholder or unparseable; ' +
      'certificate pinning is disabled.',
    );
    return false;
  }
  return enableCertificatePinning({ [host]: { includeSubdomains, publicKeyHashes } });
}

/**
 * Disables TLS public-key pinning: clears the pins of the native module, when it is linked, and disables
 * `react-native-ssl-public-key-pinning` (if installed). No-op when neither is there.
 */
export async function disableCertificatePinning(): Promise<void> {
  const native = inspectNativeModule().module;
  if (native) {
    try {
      await native.clearPins();
    } catch { /* the text of a native error is never logged; the pins are reported off below */ }
  }
  _nativePinsActive = false;
  await SslPinning?.disableSslPinning?.();
  _libraryPinsActive = false;
}

/** The limits of POST /v1/preferences: items per call and bytes of a category identifier. @internal */
const MAX_PREFERENCE_ITEMS = 50;
const MAX_CATEGORY_IDENTIFIER_BYTES = 64;
/** The most bytes of serialized metadata the server accepts on register, identify and updateMetadata. @internal */
const MAX_METADATA_BYTES = 4096;
/** The server refuses a lifecycle value (`external_id`, the `from` and `to` of an identity change) over 255 bytes. */
const MAX_LIFECYCLE_VALUE_LENGTH = 255;
/** The shape of a business event name the server accepts (`customEventNamePattern`). @internal */
const CUSTOM_EVENT_NAME = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$/;
/** The names of the delivery lifecycle: they need a notification and are not business events. @internal */
const RESERVED_EVENT_NAMES = new Set(['opened', 'clicked', 'received', 'dismissed', 'converted', 'app_opened']);

/** How long a change of the device time zone waits before it is sent, so changes close together make one call. @internal */
const TIME_ZONE_RESEND_DELAY_MS = 5000;

/** A language tag as the server stores it: BCP-47 letters, digits and hyphens, at most 16 characters (`sanitizeDeviceField`). @internal */
const EXPLICIT_LANGUAGE = /^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/;

/**
 * The tag `setLanguage` keeps: `_` read as `-`, spaces trimmed. `null`, `undefined` and an empty text mean no choice
 * (undefined); anything that is not a language tag is a mistake of the app and throws.
 * @internal
 */
function explicitLanguage(value: unknown): string | undefined {
  if (value === null || value === undefined) return undefined;
  if (typeof value !== 'string') {
    throw new Error("❌ Validation Error: the language must be a BCP-47 text such as 'pt-BR', or null.");
  }
  const tag = value.trim().replace(/_/g, '-');
  if (tag === '') return undefined;
  if (tag.length > 16 || !EXPLICIT_LANGUAGE.test(tag)) {
    throw new Error(`❌ Validation Error: '${value}' is not a language tag (a BCP-47 text of at most 16 characters, such as 'pt-BR').`);
  }
  return tag;
}

export class Devices {
  constructor(
    private readonly _request: RequestFn,
    private readonly _getToken: TokenGetter,
    private readonly _getPlatform: PlatformGetter,
    private readonly _getProvider: ProviderGetter,
    private readonly _deviceInfo: DeviceInfoAdapter,
    private readonly _displayAdapter: DisplayAdapter,
    private readonly _signingSession: SigningSession | null = null,
    private readonly _attestationProvider: AttestationProvider | null = null,
    private readonly _queue: EventQueue | null = null,
    private readonly _batcher: TrackBatcher | null = null,
    private readonly _identityTokenProvider: IdentityTokenProvider | null = null,
    /** Where `espresso.deviceId` is kept: register reads (or creates) the install id there when the app passes none. */
    private readonly _idStore: KeyStore | null = null,
    /** What `forgetDevice` runs once the server no longer holds the device: the local wipe and the drop of the id, the key and the token. */
    private readonly _wipeLocal: (() => Promise<void>) | null = null,
    /** `requireConsent`: while it is closed the delivery events go to the queue, which holds them, not to the batcher. */
    private readonly _gate: { isOpen(): boolean } | null = null,
    /** The way a fire-and-forget report leaves (`trackAppOpened`, and the reports with no queue): in the tick of the call. */
    private readonly _requestFast: RequestFn | null = null,
  ) {}

  /**
   * The language the app chose with `setLanguage`, normalized, or undefined while it chose none. It is the only value the
   * top-level `language` of a registration ever carries: the language of the device goes in `metadata.locale`
   * (`i18n/sdk-locale-contract.json`). Kept in memory; a registration that carries none leaves the server to fill the
   * language from `metadata.locale`, which is the language of the device.
   */
  private _language: string | undefined;
  /**
   * The device fields of the last `register` of this client that the server accepted (token, platform, provider,
   * device id, versions, metadata): from then on `setLanguage` sends the new choice at once, as the same registration.
   * It never holds the user nor an identity token: the registration `setLanguage` sends carries the user the client
   * holds now (`_externalId`), with the token kept for that user. Emptied by `unregister`, `forgetDevice` and
   * `wipeLocalData`, so no registration follows a logout until the app calls `register` again.
   */
  private _lastRegister: Omit<PushUser, 'user'> | undefined;
  /** The name of the user the client holds now (`_externalId`), from the `register` or `identify` that set it. */
  private _userName: string | undefined;

  /**
   * The identity token of each user the app handed over or the provider renewed, by `externalId`. In memory only:
   * never written to a store, the offline queue or a log. Emptied by `unregister` and `forgetDevice`.
   */
  private readonly _identityTokens = new Map<string, string>();
  /** @internal The in-app messages, told about the identity, the registration and the events of the app. */
  _inApp: { identityChanged(externalId: string | null, incoming?: string): void; registered(answer: unknown): void; track(name: string): void } | null = null;
  /** @internal The token kept for the user of the last identify, or undefined. */
  _identityTokenOf(): string | undefined { return this._externalId ? this._identityTokens.get(this._externalId) : undefined; }
  /** @internal A new token for that user from the provider, or a rejection. */
  async _renewIdentityTokenForInApp(): Promise<string> {
    const fresh = this._externalId ? await this._renewIdentityToken(this._externalId) : null;
    if (!fresh) throw new Error('identity_token_unavailable');
    return fresh;
  }
  /** @internal */
  _currentExternalId(): string | undefined { return this._externalId; }
  /** @internal The id the device registers with (the signing one when request signing is on, else the install id). */
  async _inAppDeviceId(): Promise<string | undefined> {
    if (this._signingSession) {
      try {
        await this._signingSession.ensureInitialized();
        if (this._signingSession.deviceId) return this._signingSession.deviceId;
      } catch { /* the install id is used */ }
    }
    return this._installId();
  }
  /** The provider calls under way, by `externalId`: calls of one user that expire together share one. */
  private readonly _renewals = new Map<string, Promise<string | null>>();
  /** Changes at every logout, so a renewal that ends after it does not bring a token back. */
  private _identityEpoch = 0;
  /** Gives up the provider calls under way, at a logout: the calls waiting for them go on at once, with no new token. */
  private _abandonRenewals: Array<() => void> = [];

  /**
   * Runs a call that carries an identity token. The token is the one the app passed, else the one kept for
   * `externalId`. A 401 `identity_token_expired` with a provider asks it for a new token once and repeats the call
   * once; any other error, no provider, a provider that fails or a second failure rethrows the error of the call.
   */
  private async _withIdentityToken<T>(
    externalId: string | undefined,
    explicit: string | undefined,
    send: (identityToken: string | undefined) => Promise<T>,
  ): Promise<T> {
    let sent = explicit || undefined;
    if (sent && externalId) this._identityTokens.set(externalId, sent);
    else if (!sent && externalId) sent = this._identityTokens.get(externalId);
    try {
      return await send(sent);
    } catch (error) {
      if (!externalId || !this._identityTokenProvider || !_isExpiredIdentityToken(error)) throw error;
      // Another call of this user may have renewed the token while this one was on its way.
      const kept = this._identityTokens.get(externalId);
      const fresh = kept && kept !== sent ? kept : await this._renewIdentityToken(externalId);
      if (!fresh) throw error;
      return await send(fresh);
    }
  }

  /** One provider call per user at a time; null when it fails, returns no text, or a logout came meanwhile. */
  private _renewIdentityToken(externalId: string): Promise<string | null> {
    const running = this._renewals.get(externalId);
    if (running) return running;
    const provider = this._identityTokenProvider as IdentityTokenProvider;
    const epoch = this._identityEpoch;
    const provided = Promise.resolve()
      .then(() => provider(externalId))
      .then(
        (token) => {
          if (typeof token !== 'string' || token === '' || epoch !== this._identityEpoch) return null;
          this._identityTokens.set(externalId, token);
          return token;
        },
        () => null,
      );
    const abandoned = new Promise<null>((resolve) => { this._abandonRenewals.push(() => resolve(null)); });
    const renewal: Promise<string | null> = Promise.race([provided, abandoned]).finally(() => {
      if (this._renewals.get(externalId) === renewal) this._renewals.delete(externalId);
    });
    this._renewals.set(externalId, renewal);
    return renewal;
  }

  /** The user and the tokens the client holds, for `wipeLocalData`. @internal */
  _eraseIdentity(): void {
    this._externalId = undefined;
    this._userName = undefined;
    this._lastRegister = this._leftUser = undefined;
    this._inApp?.identityChanged(null);
    this._forgetIdentityTokens();
  }

  /** The logout: no token of any user stays in the client. */
  private _forgetIdentityTokens(): void {
    this._identityEpoch += 1;
    this._identityTokens.clear();
    this._renewals.clear();
    for (const abandon of this._abandonRenewals.splice(0)) abandon();
  }

  /**
   * Reports a delivery event (opened, clicked, received, dismissed). With the offline queue it goes through the batcher:
   * `opened` and `clicked` at once, `received` and `dismissed` after a random 0 to 30 s, many in one request (track-batch.ts).
   * Without it, one request now, as before. Never throws.
   */
  private async _reportDelivery(body: Record<string, unknown>): Promise<void> {
    if (!this._batcher || this._switching || (this._gate && !this._gate.isOpen())) return this._report("/v1/notifications/track", body);
    try {
      await this._batcher.add(body as unknown as TrackedEvent);
    } catch {
      // best-effort, silent
    }
  }

  /**
   * Reports an event to a route that takes a POST. With the offline queue, a failure that can pass keeps the event
   * for later; without it, the one attempt is made and the error is dropped. Never throws.
   * `withEventId`: the route deduplicates on an `event_id` (custom and lifecycle events), which the queue adds.
   */
  private async _report(path: string, body: Record<string, unknown>, withEventId = false): Promise<void> {
    if (!this._queue) {
      if (this._switching) await this._switching; // nothing reported during a switch of user leaves before it ends
      try {
        await (this._requestFast ?? this._request)(path, { method: 'POST', body: JSON.stringify(body) });
      } catch {
        // best-effort, silent
      }
      return;
    }
    try {
      await this._queue.send(path, body, withEventId);
    } catch {
      // best-effort, silent
    }
  }

  /** One-shot warn guard so attest() never spams logs on every boot. */
  private _attestWarned = false;

  /**
   * The `externalId` of the last user this client linked to the device with a
   * successful `identify` or `register`; forgotten by `unregister` and
   * `forgetDevice`. `getPreferences` and `setPreferences` use it when the app
   * does not pass one.
   */
  private _externalId: string | undefined; private _leftUser: string | undefined; // who an `unregister` signed out here while the server did not confirm it

  // ── The switch of user (NPA-57, NPA-58) ───────────────────────────────────

  /** @internal The linked user and the unlink mark; the client puts them in its `KeyStore`. */
  _userLinks = new UserLinks(null, RN_STORAGE_KEYS.unlinkPending, RN_STORAGE_KEYS.linkedUser, '');
  /** @internal Set by the client: why the SDK may not make a call now (consent, disabled), once the stored answers are read. */
  _gateRefusal: (() => Promise<Error | null>) | undefined;
  /** @internal Set by the client: forgets that an `identify` was remembered, so the next one runs. */
  _forgetIdentifyRecord: (() => Promise<void>) | undefined;
  /** The identity changes under way, the last one asked: they run one at a time. Null when there is none. */
  private _identityChange: Promise<unknown> | null = null;
  /** Resolves when the switch of user in flight ends; null when there is none. */
  private _switching: Promise<void> | null = null;
  /** The attempt of the unlink mark a client makes once, the first time it may send, is still to be made. */
  private _unlinkDue = false;

  /** Runs `change` after the identity changes asked before it; at once when there is none. */
  private _oneIdentityChange<T>(change: () => Promise<T>): Promise<T> {
    const run = this._identityChange ? this._identityChange.then(change) : change();
    const ended: Promise<void> = run.then(() => undefined, () => undefined);
    this._identityChange = ended;
    void ended.then(() => { if (this._identityChange === ended) this._identityChange = null; });
    return run;
  }

  /**
   * @internal What a new client does about the unlink mark: a user still kept while the mark names the token of the
   * client (or the client holds none) is forgotten, because the last run did not finish a switch; and, as soon as the
   * client may send, one unregister per marked token. An identity change asked meanwhile waits for it.
   */
  _startUnlink(): void {
    this._unlinkDue = true;
    void this._oneIdentityChange(async () => {
      const marked = await this._userLinks.marked();
      const held = this._getToken();
      if (marked.length > 0 && (!held || marked.includes(held))) await this._userLinks.forget();
      await this._attemptDueUnlink();
    });
  }

  /** @internal The consent and disabled gates opened: the attempt that could not be made is made now. */
  _unlinkWhenOpen(): Promise<void> {
    return this._oneIdentityChange(() => this._attemptDueUnlink());
  }

  private async _attemptDueUnlink(): Promise<void> {
    if (!this._unlinkDue || (await this._refusal())) return;
    this._unlinkDue = false;
    await this._releaseMarked();
  }

  private async _refusal(): Promise<Error | null> {
    return this._gateRefusal ? this._gateRefusal() : null;
  }

  /** One unregister per marked token, when the SDK may send. It sends nothing else. */
  private async _releaseMarked(): Promise<void> {
    const marked = await this._userLinks.marked();
    if (marked.length === 0 || (await this._refusal())) return;
    for (const token of marked) await this._release(token);
  }

  /** One unregister of `token`; true when the server released it, which ends its mark. Never throws. */
  private async _release(token: string): Promise<boolean> {
    try {
      await this._request('/v1/devices/unregister', { method: 'POST', body: JSON.stringify({ pushToken: token }) });
    } catch (error) {
      if (!_isUnknownToken(error)) {
        // A fixed text: no id, token or answer is ever in it.
        console.warn('[espresso-notify] unlink_not_confirmed: the server did not confirm that the device left the previous user; the SDK tries again at the next start or identify.');
        return false;
      }
    }
    await this._userLinks.unmark(token);
    return true;
  }

  /** Whether linking `externalId` moves the device from another user: the one held, else the one an earlier run kept. */
  private async _isSwitch(externalId: string): Promise<boolean> {
    if (this._externalId) return this._externalId !== externalId;
    const kept = await this._userLinks.linked();
    return kept !== null && kept !== this._userLinks.fingerprint(externalId);
  }

  /**
   * A switch of user, which fails closed. `link` is the request (identify, or register with the new user) and what the
   * client keeps when it works.
   *
   * 1. An older unlink mark gets its attempt.
   * 2. From here what the app reports is kept and not sent; the requests already asked get their answers; every pending
   *    event is recorded as the previous user's, and the in-app messages of that user go.
   * 3. One attempt sends those events while the token is still the previous user's; right after it every one still
   *    pending is deleted. A switch the consent or disabled gate refuses deletes them with no attempt.
   * 4. The unlink mark (`marked`) is written, before the request goes out and before anything of the user is cleared.
   * 5. `link`. When it fails, for any reason, the previous user is cleared like a logout, one unregister of `token` is
   *    sent (200 or 404 `token_not_found` ends its mark) and the error of the call reaches the app unchanged.
   */
  private async _switchUser<T>(
    operation: 'identify' | 'register',
    externalId: string,
    token: string | undefined,
    marked: Array<string | undefined>,
    link: () => Promise<T>,
  ): Promise<T> {
    const previous = this._externalId ?? this._leftUser;
    await this._releaseMarked();
    const refused = await this._refusal();
    let ended!: () => void;
    this._switching = new Promise<void>((resolve) => { ended = resolve; });
    /** The user the lifecycle entry names after `previous`: the new one, none (''), or no entry. */
    let after: string | null = null;
    try {
      const recorded = this._queue?.beginSwitch((take) => this._batcher?.handOver(take) ?? Promise.resolve());
      this._inApp?.identityChanged(null, externalId); // what the device keeps for the user coming in stays
      await recorded;
      if (!refused) await this._queue?.flushPrevious(token);
      await this._queue?.discardPrevious();
      await this._userLinks.mark(marked);
      if (refused) {
        await this._signOutForSwitch(externalId);
        this._unlinkDue = true; // the unregister waits for the gates to open
        throw _operationError(operation, refused);
      }
      try {
        const result = await link();
        after = externalId;
        return result;
      } catch (error) {
        if ((await this._failSwitch(token, externalId)) && previous) after = '';
        throw error;
      }
    } finally {
      this._queue?.endSwitch();
      this._switching = null;
      ended();
      if (after !== null) await this._recordIdentityChange(previous ?? '', after, token ?? '');
    }
  }

  /** The previous user leaves the client as at a logout, and the next identify of anyone runs. */
  private async _signOutForSwitch(incoming: string): Promise<void> {
    this._externalId = this._leftUser = undefined;
    this._userName = undefined;
    this._lastRegister = undefined;
    this._forgetIdentityTokens();
    this._inApp?.identityChanged(null, incoming);
    await this._userLinks.forget();
    try { await this._forgetIdentifyRecord?.(); } catch { /* the record is best effort */ }
  }

  /** What follows a switch whose request failed; true when the server released the token from the previous user. */
  private async _failSwitch(token: string | undefined, incoming: string): Promise<boolean> {
    await this._signOutForSwitch(incoming);
    if (!token) return false;
    if (await this._refusal()) {
      this._unlinkDue = true;
      return false;
    }
    return this._release(token);
  }

  /** The `espresso.deviceId` of the install, created once; undefined when the store cannot be read. Never throws. */
  private async _installId(): Promise<string | undefined> {
    if (!this._idStore) return undefined;
    try {
      return await _stableDeviceId(this._idStore);
    } catch {
      return undefined;
    }
  }

  /**
   * Registers a device token with the CMS.
   * Call this when your app starts or when the token changes.
   *
   * With a user other than the one the device is linked to, the call is a switch of user and follows the rules of
   * `identify`: when it fails, the previous user is signed out and the error of the register reaches you.
   */
  async register(data: Partial<PushUser>) {
    const externalId = data.user?.externalId;
    if (!externalId) return this._registerDevice(data, true);
    return this._oneIdentityChange(async () => {
      if (!(await this._isSwitch(externalId))) return this._registerDevice(data, true);
      const held = this._getToken();
      const token = data.pushToken || held;
      return this._switchUser('register', externalId, token, [token, held], () => this._registerDevice(data, true));
    });
  }

  private async _registerDevice(data: Partial<PushUser>, requireName: boolean) {
    const pushToken = data.pushToken || this._getToken();
    const platform = data.platform || this._getPlatform();

    if (!pushToken || !platform) {
      throw new Error(
        "❌ Validation Error: 'pushToken' and 'platform' are required either in the constructor or in the register method.",
      );
    }

    if (data.user && (!data.user.externalId || (requireName && !data.user.name))) {
      throw new Error("❌ Validation Error: Both 'name' and 'externalId' must be provided in the user object.");
    }

    // The register of this token ended refused by another device id: nothing more is sent for it in this process.
    const stopped = this._mismatchStopped.get(pushToken);
    if (stopped) throw stopped;

    // Auto-collect device metadata and merge with developer-provided values.
    // Developer-provided values take precedence (spread last).
    const {
      meta: deviceMeta,
      appVersion: autoAppVersion,
      osVersion: autoOsVersion,
      deviceBrand: autoDeviceBrand,
      deviceModel: autoDeviceModel,
    } = this._deviceInfo.collect();
    const finalMetadata = Object.keys(deviceMeta).length > 0 || data.metadata
      ? { ...deviceMeta, ...data.metadata }
      : undefined;

    const resolvedProvider = data.provider || this._getProvider()

    // The language of the device, with its region, goes in `metadata.locale` and nowhere else. The top-level `language`
    // is the explicit choice of the app (`setLanguage`): the language of the device never fills it.
    const metaLocale = finalMetadata?.locale;
    const deviceLocale = typeof metaLocale === 'string' && metaLocale ? metaLocale : readLocalization().locale;
    const registerMetadata = deviceLocale && !metaLocale ? { ...finalMetadata, locale: deviceLocale } : finalMetadata;

    const payload: Record<string, unknown> = {
      pushToken,
      platform,
      sdk: 'react-native',
      device_id: data.deviceId ?? (await this._installId()),
      app_version: data.appVersion ?? autoAppVersion,
      os_version: data.osVersion ?? autoOsVersion,
      device_brand: data.deviceBrand ?? autoDeviceBrand,
      device_model: data.deviceModel ?? autoDeviceModel,
      language: this._language,
      metadata: registerMetadata,
      user: data.user
        ? {
            name: data.user.name,
            external_id: data.user.externalId,
          }
        : undefined,
    };

    // Only include provider when it's a non-empty value (preserves backward compat
    // for backends that were registered before the field existed).
    if (resolvedProvider) {
      payload.provider = resolvedProvider;
    }

    // Include signing fields when signing is enabled (#813).
    // Initialise the session so the key is ready before the register POST goes out.
    if (this._signingSession) {
      try {
        await this._signingSession.ensureInitialized();
        const signingDeviceId = this._signingSession.deviceId;
        const signingPublicKey = this._signingSession.publicKey;
        if (signingDeviceId && signingPublicKey) {
          // device_id from signing overrides any caller-supplied value
          payload.device_id = signingDeviceId;
          payload.signing_public_key = signingPublicKey;
          payload.signing_key_type = 'ecdsa_p256';
        }
      } catch {
        // best-effort: if key generation fails, proceed without signing fields
      }
    }

    try {
      const result = await this._withIdentityToken(data.user?.externalId, data.user?.identityToken, (identityToken) =>
        this._request("/v1/devices/register", {
          method: "POST",
          // The proof that this identifier belongs to whoever is calling: only for a user, and only when the app has it.
          body: JSON.stringify(data.user && identityToken ? { ...payload, identity_token: identityToken } : payload),
        }),
      );
      if (data.user) {
        this._externalId = data.user.externalId; this._leftUser = undefined;
        this._userName = data.user.name;
        await this._userLinks.remember(data.user.externalId);
        await this._userLinks.unmark(pushToken); // the token is this user's now: nothing is left to release
      }
      // Only the device fields: the user and its identity token are never kept here (see `_lastRegister`).
      const { user: _user, ...device } = data;
      this._lastRegister = { ...device, pushToken, platform };
      this._sentTimeZone = typeof deviceMeta.timezone === 'string' && deviceMeta.timezone ? deviceMeta.timezone : undefined;
      this._onRegistered?.();
      this._inApp?.registered(result);
      if (data.user) this._inApp?.identityChanged(data.user.externalId);
      return result;
    } catch (error) {
      const failure = _operationError('register', error);
      if (failure instanceof EspressoNotifySignatureDeviceMismatchError) {
        return this._afterRegisterMismatch(data, requireName, pushToken, failure);
      }
      throw failure;
    }
  }

  /**
   * A register refused with 403 `signature_device_mismatch`: a row of another device id holds the push token (for example
   * a new install whose storage was lost while the push token survived). Recovery is checked, never assumed. The first
   * time, the app's provider is asked for another token (`PushProvider.renewToken`: it drops the token and reads it
   * again) and the register is sent once more, only when the token differs from the refused one. In every other case
   * (no renewal, the same token, an error, a second refusal, a mismatch after the renewal was spent) the client stops:
   * no further register of that token in this process, the typed error rejects, and one fixed-code error names the way
   * out. The server never moves the row and never replaces a key because of a public key and a push token.
   */
  private async _afterRegisterMismatch(
    data: Partial<PushUser>,
    requireName: boolean,
    refused: string,
    failure: EspressoNotifySignatureDeviceMismatchError,
  ): Promise<never> {
    const renewal = this._tokenRenewal;
    if (!renewal || this._mismatchRenewalSpent) return this._stopAfterMismatch(refused, failure);
    this._mismatchRenewalSpent = true;
    let fresh: PushProviderToken | null = null;
    try {
      fresh = await renewal.renew(refused);
    } catch {
      fresh = null;
    }
    if (!fresh || typeof fresh.token !== 'string' || !fresh.token || fresh.token === refused) {
      return this._stopAfterMismatch(refused, failure);
    }
    renewal.adopt(fresh);
    // A second refusal lands in this method again with the renewal spent, and stops there.
    return (await this._registerDevice({ ...data, pushToken: fresh.token, provider: fresh.provider }, requireName)) as never;
  }

  /** Remembers the refused token so nothing more is sent for it, logs the way out once and rejects with the typed error. */
  private _stopAfterMismatch(token: string, failure: EspressoNotifySignatureDeviceMismatchError): never {
    this._mismatchStopped.set(token, failure);
    if (!this._mismatchLogged) {
      this._mismatchLogged = true;
      console.error(
        '[espresso-notify] SIGNATURE_DEVICE_MISMATCH: the push token of this install is held by another device id, so the ' +
        'registration was refused and the SDK stops trying. Remove the old device in the dashboard, or erase it from the ' +
        'backend of your app with DELETE /v1/devices and the secret key, then start the app again.',
      );
    }
    throw failure;
  }

  /**
   * Sets the number on the app icon. `0` clears it. A negative or non-numeric count is ignored with one warning, and a
   * count with decimals is cut to the integer. Best effort: where the platform has no badge (or the permission is off)
   * nothing changes, and a failure never throws.
   *
   * @example
   * await push.devices.setBadgeCount(3)
   */
  async setBadgeCount(count: number): Promise<void> {
    if (typeof count !== 'number' || !Number.isFinite(count) || count < 0) {
      console.warn('[espresso-notify] setBadgeCount ignored: the count must be a number of 0 or more.');
      return;
    }
    try { await this._displayAdapter.setBadgeCount?.(Math.trunc(count)); } catch { /* best-effort */ }
  }

  /** Clears the badge of the app icon (the same as `setBadgeCount(0)`). */
  async clearBadge(): Promise<void> {
    return this.setBadgeCount(0);
  }

  /**
   * Opens the settings of your app in the system settings, where the user can turn notifications on again: after a
   * refusal the system does not show the permission prompt a second time. It sends nothing and never throws; where
   * React Native cannot open the settings it writes one warning.
   *
   * @example
   * await push.devices.openNotificationSettings()
   */
  async openNotificationSettings(): Promise<void> {
    try {
      if (typeof RNLinking?.openSettings === 'function') {
        await RNLinking.openSettings();
        return;
      }
    } catch { /* the same warning */ }
    console.warn('[espresso-notify] openNotificationSettings: the system settings could not be opened.');
  }

  /**
   * Sets the language the app lets the person choose, such as `pt-BR` or `es`, and sends it to the server as the
   * `language` of the device and of its user. It is the only way `language` is written: the SDK never fills it with the
   * language of the device, which travels apart in `metadata.locale`.
   *
   * A device this client already registered sends the new choice at once (a new registration with the same data); before
   * that, the choice goes with the next `register`. Passing `null` (or an empty text) forgets the choice in the SDK: later registrations carry no
   * `language`, and the server fills it from `metadata.locale`. The choice is kept in memory, so call it again after the
   * app starts, before `register`, when the app keeps the choice of the person.
   *
   * @param language A BCP-47 tag of at most 16 characters (letters, digits and `-`; `_` is read as `-`), or `null`.
   * @param pushToken The push token to register again; defaults to the one of the last registration of this client.
   *
   * @example
   * await push.devices.setLanguage('pt-BR')
   */
  async setLanguage(language: string | null, pushToken?: string): Promise<void> {
    const next = explicitLanguage(language);
    const changed = next !== this._language;
    this._language = next;
    if (!changed || !next || !this._lastRegister) return;
    await this._registerAgain(pushToken);
  }

  /**
   * The same registration again, with the identity the client holds now, never the one of the earlier register, and
   * without a name when there is none (`requireName` false); the token is the one `_withIdentityToken` keeps.
   */
  private _registerAgain(pushToken?: string): Promise<void> {
    // The user is read and sent as one identity change, so a switch cannot come between the two.
    return this._oneIdentityChange(async () => {
      if (!this._lastRegister) return;
      const user = this._externalId ? { externalId: this._externalId, name: this._userName as string } : undefined;
      await this._registerDevice({ ...this._lastRegister, ...(pushToken ? { pushToken } : {}), user }, false);
    });
  }

  /**
   * The time zone of the device as the last registration of this client sent it. The zone is never set by the app: it
   * follows the device, and `_checkTimeZone` sends it again when it changes.
   */
  private _sentTimeZone: string | undefined;
  /** Set by the client: runs after each registration, so the client starts watching the zone. @internal */
  _onRegistered: (() => void) | undefined;
  /**
   * Set by the client when the app gave a way to read a new push token: what a `register` refused with 403
   * `signature_device_mismatch` asks (`renew`) and how the client takes the new token (`adopt`). @internal
   */
  _tokenRenewal: { renew(refused: string): Promise<PushProviderToken | null>; adopt(fresh: PushProviderToken): void } | undefined;
  /** The one renewal of a refused register that this client makes is spent (it is never made twice). */
  private _mismatchRenewalSpent = false;
  /** The push tokens whose register ended refused with 403 `signature_device_mismatch`, with that error: no further register of them is sent. */
  private readonly _mismatchStopped = new Map<string, Error>();
  private _mismatchLogged = false;
  private _zoneTimer: ReturnType<typeof setTimeout> | undefined;

  private _deviceZone(): string | undefined {
    try {
      const zone = this._deviceInfo.collect().meta.timezone;
      return typeof zone === 'string' && zone ? zone : undefined;
    } catch {
      return undefined;
    }
  }

  /**
   * Called when the app comes to the foreground. When the time zone of the device is not the one the last registration
   * sent, the device registers again once, five seconds later (changes close together make one call), after the
   * consent and disabled checks. A device with no registration, no zone sent or a closed gate sends nothing; the next
   * foreground looks again. Never throws. @internal
   */
  _checkTimeZone(): void {
    if (this._zoneTimer || !this._lastRegister) return;
    const now = this._deviceZone();
    if (!now || !this._sentTimeZone || now === this._sentTimeZone) return;
    const timer = setTimeout(() => {
      this._zoneTimer = undefined;
      void this._resendTimeZone();
    }, TIME_ZONE_RESEND_DELAY_MS);
    (timer as { unref?: () => void }).unref?.();
    this._zoneTimer = timer;
  }

  private async _resendTimeZone(): Promise<void> {
    if (!this._lastRegister || (this._gate && !this._gate.isOpen())) return;
    const now = this._deviceZone();
    if (!now || now === this._sentTimeZone) return;
    try {
      await this._registerAgain();
    } catch { /* the zone stays unsent: the next foreground looks again */ }
  }

  /**
   * Identifies a user for the current device.
   * Call this after the user logs in.
   *
   * To switch users, call it with the new `externalId`: that one call moves the device, and `unregister` before it is
   * optional. Before the call the SDK sends the events still waiting on the device once, while the token is still the
   * previous user's, and deletes the ones it could not send: they are never credited to the new user.
   *
   * When the switch fails, for any reason (the server, the network, a refused argument, missing consent or a disabled
   * SDK), the previous user is signed out on the device as by `unregister`, the SDK asks the server to detach the
   * device from them, and this call rejects with its own error. If the server could not be reached for that, the SDK
   * asks again at the next start of the app or before the next identify. The same applies to a `register` that carries
   * another user.
   */
  async identify(
    user: {
      externalId: string;
      name?: string;
      metadata?: Record<string, unknown>;
      /** The proof of identity, as in `PushUser.user.identityToken`. Sent as `identity_token`. */
      identityToken?: string;
    },
    pushToken?: string,
  ) {
    const token = pushToken || this._getToken();
    return this._oneIdentityChange(async () => {
      // A switch of user reads the arguments inside it, so a refused one fails closed.
      if (await this._isSwitch(user.externalId)) {
        return this._switchUser('identify', user.externalId, token, [token], () => this._sendIdentify(user, this._checkIdentify(user, token)));
      }
      const checked = this._checkIdentify(user, token);
      await this._releaseMarked();
      const previous = this._externalId ?? this._leftUser;
      const result = await this._sendIdentify(user, checked);
      if (previous !== user.externalId) await this._recordIdentityChange(previous ?? '', user.externalId, checked);
      return result;
    });
  }

  /** The push token of an `identify`; throws for the arguments the call refuses before any request. */
  private _checkIdentify(user: { metadata?: Record<string, unknown> }, token: string | undefined): string {
    if (!token) {
      throw new Error(
        "❌ Validation Error: 'pushToken' is required either in the constructor or in the identify method.",
      );
    }

    // The server refuses user metadata over 4096 bytes (400 metadata_too_large); say so before the call.
    if (user.metadata !== undefined) {
      const size = _toUtf8Bytes(JSON.stringify(user.metadata) ?? '').length;
      if (size > MAX_METADATA_BYTES) {
        throw new EspressoNotifyError(
          'METADATA_TOO_LARGE',
          `[espresso-notify] identify: the user metadata is ${size} bytes serialized; the limit is ${MAX_METADATA_BYTES}. Nothing was sent.`,
        );
      }
    }
    return token;
  }

  /** The identify request and what the client keeps once the server accepted it. */
  private async _sendIdentify(
    user: { externalId: string; name?: string; metadata?: Record<string, unknown>; identityToken?: string },
    token: string,
  ): Promise<unknown> {
    const payload: Record<string, unknown> = {
      pushToken: token,
      user: {
        external_id: user.externalId,
        name: user.name,
        metadata: user.metadata,
      },
    };

    let result: unknown;
    try {
      result = await this._withIdentityToken(user.externalId, user.identityToken, (identityToken) =>
        this._request("/v1/devices/identify", {
          method: "POST",
          body: JSON.stringify(identityToken ? { ...payload, identity_token: identityToken } : payload),
        }),
      );
    } catch (error) {
      throw _operationError('identify', error);
    }
    const previous = this._externalId;
    this._externalId = user.externalId; this._leftUser = undefined;
    this._userName = user.name ?? (previous === user.externalId ? this._userName : undefined);
    await this._userLinks.remember(user.externalId);
    await this._userLinks.unmark(token); // the token is this user's now: nothing of an earlier link of it is left
    this._inApp?.identityChanged(user.externalId);
    return result;
  }

  /**
   * Tells the server who the device belongs to now (`user.identified`): one `identity` lifecycle event with the user
   * before and after, through the offline queue. A value over 255 bytes is refused by the server, so nothing
   * is sent for it. Silent — never throws.
   */
  private async _recordIdentityChange(from: string, to: string, pushToken: string): Promise<void> {
    if (_toUtf8Bytes(from).length > MAX_LIFECYCLE_VALUE_LENGTH || _toUtf8Bytes(to).length > MAX_LIFECYCLE_VALUE_LENGTH) return;
    await this.recordLifecycle('identity', from, to, to || undefined, pushToken);
  }

  /**
   * Moves the device to anonymous state (user_id = NULL).
   * Call this when the user logs out: what the device keeps for the user is erased first, also when the call then fails.
   *
   * The token is NOT deleted — the device continues receiving broadcast
   * notifications. Personalized sends (by user_id / external_id) are excluded
   * until `identify()` is called again on the next login.
   *
   * @example
   * // Logout
   * await push.devices.unregister();
   *
   * // Next login — no need to call register() again
   * await push.devices.identify({ externalId: user.id, name: user.name });
   */
  async unregister(pushToken?: string) {
    const token = pushToken || this._getToken();
    if (!token) {
      throw new Error(
        "❌ Validation Error: 'pushToken' is required either in the constructor or in the unregister method.",
      );
    }

    // The logout comes after the identity changes asked before it, so it has the last word. It never waits for the
    // identity token provider of one of them.
    if (this._identityChange) this._forgetIdentityTokens();
    return this._oneIdentityChange(async () => {
      // The device signs the user out before the request goes, so it erases whatever the answer is; who left is kept until the server confirms.
      const previous = (this._leftUser = this._externalId ?? this._leftUser);
      this._externalId = undefined; this._inApp?.identityChanged(null);
      try {
        const result = await this._request("/v1/devices/unregister", {
          method: "POST",
          body: JSON.stringify({ pushToken: token }),
        });
        await this._userLinks.unmark(token);
        this._leftUser = undefined; await this._userLinks.forget();
        if (previous) await this._recordIdentityChange(previous, '', token);
        return result;
      } catch (error) {
        if (_isUnknownToken(error)) await this._userLinks.unmark(token);
        throw _operationError('unregister', error);
      } finally {
        this._forgetIdentityTokens(); // the logout: the token of the user goes, whatever the answer was
        // and so does the record of the registration: no later `setLanguage` registers the device in the name of anyone.
        this._userName = undefined;
        this._lastRegister = undefined;
      }
    });
  }

  /**
   * Tracks when a user opens a push notification.
   * Call this inside your Expo `addNotificationResponseReceivedListener`.
   * Silent — never throws errors.
   *
   * @example
   * Notifications.addNotificationResponseReceivedListener(response => {
   *   const notifId = response.notification.request.content.data?.notificationId;
   *   if (notifId) push.devices.trackOpen(notifId);
   * });
   */
  async trackOpen(notificationId: string | number, pushToken?: string): Promise<void> {
    const token = pushToken || this._getToken();
    if (!token || !notificationId) return;
    await this._reportDelivery({
      notification_id: Number(notificationId),
      event: "opened",
      push_token: token,
    });
  }

  /**
   * Tracks when a notification is delivered/displayed while the app is in
   * the foreground. Silent — never throws errors. (#811)
   *
   * With the offline queue on, the report waits a random 0 to 30 s, so a crowd of devices does not report in the same
   * second, and goes in one request with the other waiting delivery reports (at most 20 each). The app leaving the
   * foreground, `flush()` and `destroy()` do not wait for it.
   */
  async trackReceived(notificationId: string | number, pushToken?: string): Promise<void> {
    const token = pushToken || this._getToken();
    if (!token || !notificationId) return;
    await this._reportDelivery({
      notification_id: Number(notificationId),
      event: "received",
      push_token: token,
    });
  }

  /**
   * Tracks when a user dismisses/swipes away a push notification.
   * Silent — never throws errors. (#811)
   *
   * Waits a random 0 to 30 s and is batched like `trackReceived`, with the offline queue on.
   */
  async trackDismissed(notificationId: string | number, pushToken?: string): Promise<void> {
    const token = pushToken || this._getToken();
    if (!token || !notificationId) return;
    await this._reportDelivery({
      notification_id: Number(notificationId),
      event: "dismissed",
      push_token: token,
    });
  }

  /**
   * Tracks when the app is brought to the foreground (app_opened event).
   * Used by the backend to correlate influenced opens — no notification_id
   * is required; the backend matches by push_token + recent sends.
   * Silent — never throws errors. (#811)
   */
  async trackAppOpened(pushToken?: string): Promise<void> {
    const token = pushToken || this._getToken();
    if (!token) return;
    if (this._switching) await this._switching;
    try {
      await (this._requestFast ?? this._request)("/v1/notifications/track", {
        method: "POST",
        body: JSON.stringify({
          notification_id: 0,
          event: "app_opened",
          push_token: token,
        }),
      });
    } catch {
      // best-effort, silent
    }
  }

  /**
   * Records a device lifecycle event (permission change, token rotation, identity change).
   * Silent — never throws errors. (#807)
   *
   * @param kind    - Event category: 'permission' | 'subscription' | 'identity'
   * @param from    - Previous state value
   * @param to      - New state value
   * @param externalId - User external ID (optional)
   * @param pushToken  - Override push token (optional; falls back to constructor token)
   */
  async recordLifecycle(
    kind: 'permission' | 'subscription' | 'identity',
    from: string,
    to: string,
    externalId?: string,
    pushToken?: string,
  ): Promise<void> {
    const token = pushToken || this._getToken()
    if (!token) return
    await this._report(
      '/v1/devices/lifecycle',
      { push_token: token, kind, from, to, external_id: externalId },
      true,
    )
  }

  /**
   * Tracks when a user clicks an action button in a push notification: one `clicked` event, with the id of the
   * button as `action_id` when you pass `actionId`. With `autoTrack` on, the SDK calls it for the button taps it
   * sees, so you call it yourself only when you handle the response on your own. An `actionId` the server would
   * refuse (empty, over 64 characters, a control or format character) is left out and the click still counts.
   * Silent — never throws errors.
   *
   * @example
   * Notifications.addNotificationResponseReceivedListener(response => {
   *   const notifId = response.notification.request.content.data?.notificationId;
   *   if (notifId && response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) {
   *     push.devices.trackClick(notifId, undefined, response.actionIdentifier);
   *   }
   * });
   */
  async trackClick(notificationId: string | number, pushToken?: string, actionId?: string): Promise<void> {
    const token = pushToken || this._getToken();
    if (!token || !notificationId) return;
    await this._reportDelivery({
      notification_id: Number(notificationId),
      event: "clicked",
      push_token: token,
      ...(_validActionId(actionId) ? { action_id: actionId } : {}),
    });
  }

  /**
   * Reports a business event of your app ("signed_up", "order.completed") to
   * Espresso Notify. It drives journeys (event triggers, waits and goals) and is
   * never counted on a notification. The name is 1 to 64 letters, digits, `_`,
   * `.`, `:` or `-`, starting with a letter or a digit; the six names of the
   * delivery lifecycle (opened, clicked, received, dismissed, converted,
   * app_opened) are refused. An invalid name sends nothing and logs a warning.
   * Silent — never throws errors, like the other track methods.
   *
   * @example
   * await push.devices.trackEvent('order.completed')
   */
  async trackEvent(name: string, pushToken?: string): Promise<void> {
    if (typeof name !== 'string' || !CUSTOM_EVENT_NAME.test(name) || RESERVED_EVENT_NAMES.has(name)) {
      console.warn(
        '[espresso-notify] trackEvent: the name passed is not a valid event name and was not sent. ' +
        'Use 1 to 64 letters, digits, "_", ".", ":" or "-", starting with a letter or a digit, ' +
        'and not one of opened, clicked, received, dismissed, converted or app_opened.',
      );
      return;
    }
    this._inApp?.track(name); // the same call feeds the in-app messages
    const token = pushToken || this._getToken();
    if (!token) return;
    await this._report("/v1/notifications/track", { event: name, push_token: token }, true);
  }

  /**
   * Reports that the user did what a notification was sent for (bought, signed
   * up): the `converted` event, which adds to the conversion count of that
   * notification. It carries no amount: revenue is reported from your server
   * with the secret key, on `POST /v1/conversions`, because a secret key never
   * goes into an app. A value that is no numeric notification id is not sent (warning). Silent — never throws.
   */
  async trackConversion(notificationId: string | number, pushToken?: string): Promise<void> {
    const token = pushToken || this._getToken(), id = conversionNotificationId(notificationId);
    if (!token || id === null) return;
    await this._report("/v1/notifications/track", {
      notification_id: id,
      event: "converted",
      push_token: token,
    });
  }

  /**
   * Erases this device and its data from Espresso Notify: the push token, the
   * events and delivery records of the device, its signing key, and the user
   * (external id and name) when no other device of the user is left. It is the
   * call behind a "delete my data" button (LGPD, GDPR). It cannot be undone.
   *
   * Sends the push token of the client (or `pushToken`), plus `deviceId` and
   * `identityToken` when you pass them. When the project asks for the proof of
   * identity, `identityToken` is the JWT your backend signed for the user of the
   * device; without it the client sends the token it kept for that user. The user
   * is `externalId`, else the last one the client identified (renewing an expired
   * token needs it, and an app that restarted since the login must pass it). Throws on any answer that is not 2xx
   * (`EspressoNotifyHttpError`, with `status` and `code`), including 404
   * `not_found` when nothing matched, and without a token or a `deviceId`.
   *
   * After it succeeds, and also after a 404 (the server no longer knows the device, and the call still throws), the
   * client wipes the local data the way `wipeLocalData` does, without a second erase request, and drops the install id,
   * the signing key and the push token it holds: the erase deleted the key the server held for that id. After any other
   * failure it keeps all of that, so the call can be repeated. The device is unknown to the server: stop calling the
   * client, or call `register` again, with a push token, for a new device.
   *
   * @example
   * await push.devices.forgetDevice({ identityToken: await myBackend.identityToken(userId), externalId: userId })
   */
  async forgetDevice(
    options: { pushToken?: string; deviceId?: string; identityToken?: string; externalId?: string } = {},
  ): Promise<void> {
    const token = options.pushToken || this._getToken();
    if (!token && !options.deviceId) {
      throw new Error(
        "❌ Validation Error: 'pushToken' (in the constructor or in the options) or 'deviceId' is required in forgetDevice.",
      );
    }
    const payload: Record<string, unknown> = {};
    if (token) payload.push_token = token;
    if (options.deviceId) payload.device_id = options.deviceId;

    try {
      await this._withIdentityToken(options.externalId || this._externalId, options.identityToken, (identityToken) =>
        this._request("/v1/devices", {
          method: "DELETE",
          body: JSON.stringify(identityToken ? { ...payload, identity_token: identityToken } : payload),
        }),
      );
    } catch (error) {
      // A 404 says the server no longer knows the device, so the local data goes too; the call still reports the 404.
      // Any other failure (403, 5xx, a network error) keeps everything on the device, so the call can be repeated.
      if (error instanceof EspressoNotifyHttpError && error.status === 404) await this._wipeLocal?.();
      throw _operationError('forgetDevice', error);
    }
    this._externalId = this._leftUser = undefined;
    this._userName = undefined;
    this._lastRegister = undefined;
    this._forgetIdentityTokens();
    await this._wipeLocal?.();
  }

  /**
   * Reads the notification preferences of the user of this device: for each
   * category the user opted out of (or back into), `{ categoryIdentifier, optedOut }`.
   * The server only answers for a device that is linked to that user, so the
   * device must have been identified (or registered with a user) first.
   *
   * `externalId` is optional: without it the call uses the one of the last
   * successful `identify` or `register` of this client. When the project asks
   * for the proof of identity, the call carries the `identityToken` of
   * `options`, else the token the client kept for that user. Throws when there
   * is no external id or no push token, and when the call fails.
   *
   * @example
   * const prefs = await push.devices.getPreferences()
   * const muted = prefs.filter((p) => p.optedOut).map((p) => p.categoryIdentifier)
   */
  async getPreferences(
    externalId?: string,
    pushToken?: string,
    options: { identityToken?: string } = {},
  ): Promise<NotificationPreference[]> {
    const { id, token } = this._preferencesTarget('getPreferences', externalId, pushToken);
    try {
      // A POST with the values in the body: they never go in a URL, which proxies and logs keep.
      const result = await this._withIdentityToken(id, options.identityToken, (identityToken) =>
        this._request('/v1/preferences/query', {
          method: 'POST',
          body: JSON.stringify({ external_id: id, push_token: token, ...(identityToken ? { identity_token: identityToken } : {}) }),
        }),
      );
      if (!Array.isArray(result)) return [];
      return result.map((p: any) => ({
        categoryIdentifier: String(p?.category_identifier ?? ''),
        optedOut: p?.opted_out === true,
      }));
    } catch (error) {
      throw _operationError('getPreferences', error);
    }
  }

  /**
   * Writes the notification preferences of the user of this device: a category
   * with `optedOut: true` stops receiving sends of that category, and `false`
   * puts the user back in it. Up to 50 preferences per call, each identifier 1 to
   * 64 bytes; anything else throws before the call. Resolves with `{ updated }`,
   * the number of preferences written.
   *
   * `externalId` and the identity token of `options` work as in `getPreferences`.
   *
   * @example
   * await push.devices.setPreferences([{ categoryIdentifier: 'promotions', optedOut: true }])
   */
  async setPreferences(
    preferences: NotificationPreference[],
    externalId?: string,
    pushToken?: string,
    options: { identityToken?: string } = {},
  ): Promise<{ updated: number }> {
    if (!Array.isArray(preferences) || preferences.length === 0 || preferences.length > MAX_PREFERENCE_ITEMS) {
      throw new Error(
        `❌ Validation Error: 'preferences' must have 1 to ${MAX_PREFERENCE_ITEMS} items.`,
      );
    }
    for (const p of preferences) {
      const identifier = typeof p?.categoryIdentifier === 'string' ? p.categoryIdentifier : '';
      if (
        identifier.trim() === '' ||
        _toUtf8Bytes(identifier).length > MAX_CATEGORY_IDENTIFIER_BYTES ||
        typeof p.optedOut !== 'boolean'
      ) {
        throw new Error(
          `❌ Validation Error: each preference needs a 'categoryIdentifier' of 1 to ${MAX_CATEGORY_IDENTIFIER_BYTES} bytes and a boolean 'optedOut'.`,
        );
      }
    }
    const { id, token } = this._preferencesTarget('setPreferences', externalId, pushToken);
    try {
      const result = (await this._withIdentityToken(id, options.identityToken, (identityToken) =>
        this._request('/v1/preferences', {
          method: 'POST',
          body: JSON.stringify({
            external_id: id,
            push_token: token,
            preferences: preferences.map((p) => ({
              category_identifier: p.categoryIdentifier,
              opted_out: p.optedOut,
            })),
            ...(identityToken ? { identity_token: identityToken } : {}),
          }),
        }),
      )) as { updated?: number };
      return { updated: typeof result?.updated === 'number' ? result.updated : preferences.length };
    } catch (error) {
      throw _operationError('setPreferences', error);
    }
  }

  /** The external id and the token a preferences call is for; throws when either is missing. @internal */
  private _preferencesTarget(operation: string, externalId?: string, pushToken?: string): { id: string; token: string } {
    const id = externalId || this._externalId;
    if (!id) {
      throw new Error(
        `❌ Validation Error: 'externalId' is required in ${operation}, or identify the device first so the client knows it.`,
      );
    }
    const token = pushToken || this._getToken();
    if (!token) {
      throw new Error(
        `❌ Validation Error: 'pushToken' is required either in the constructor or in the ${operation} method.`,
      );
    }
    return { id, token };
  }

  /**
   * Fetches notification categories from the CMS and registers them on the
   * device using the DisplayAdapter (Expo's setNotificationCategoryAsync by default).
   * Call this once during app initialization, after register().
   * Silent — never throws errors to avoid breaking app boot.
   *
   * @example
   * await push.devices.registerCategories();
   */
  async registerCategories(): Promise<void> {
    // Skip the network call entirely when the environment can't register
    // categories (no expo-notifications / bare RN without a display adapter).
    if (!this._displayAdapter.supportsCategories()) return;
    try {
      const categories = (await this._request("/v1/notifications/categories")) as CategoryDef[];
      await this._displayAdapter.setCategories(categories);
    } catch {
      // best-effort, silent — never breaks app boot
    }
  }

  /**
   * Run the device attestation flow (#814): challenge → native attest → verify.
   *
   * FLAGS the existing per-install signing key (#813) as attested on the backend
   * (register-first; it does NOT replace the signing key). On iOS this uses Apple
   * App Attest; on Android it uses Play Integrity via Firebase App Check.
   *
   * SILENT best-effort — mirrors `registerCategories()`: it NEVER throws, so it
   * is safe to call during app boot. Any failure (no signing session, no/absent
   * provider, unsupported device, native error, network error) resolves to
   * `{ attested: false }` and at most logs one warning per client instance.
   *
   * @returns `{ attested, environment? }` — `attested:false` on any failure.
   *
   * @example
   * // Requires `enableSigning: true` and `enableAttestation: true`.
   * await push.devices.register({ pushToken, platform });
   * await push.devices.attest();
   */
  async attest(): Promise<{ attested: boolean; environment?: string; reason?: string }> {
    // Guard 1: attestation needs the signing session's persisted device_id and a
    // supported provider. Warn at most once; never throw.
    const provider = this._attestationProvider;
    if (!this._signingSession || !provider) {
      return { attested: false, reason: 'attestation_disabled' };
    }
    let supported = false;
    try {
      supported = await provider.isSupported();
    } catch {
      supported = false;
    }
    if (!supported) {
      if (!this._attestWarned) {
        this._attestWarned = true;
        console.warn(
          '[espresso-notify] device attestation is not supported on this device/platform; ' +
          'skipping attest(). Ensure the native attestation module is installed.',
        );
      }
      return { attested: false, reason: 'unsupported' };
    }

    // Guard 2: resolve the persisted per-install device_id (bound by the backend).
    let deviceId: string | null = null;
    try {
      await this._signingSession.ensureInitialized();
      deviceId = this._signingSession.deviceId;
    } catch {
      deviceId = null;
    }
    if (!deviceId) {
      return { attested: false, reason: 'no_device_id' };
    }

    // challenge → native attest → verify. Any failure is swallowed.
    try {
      const challengeResp = (await this._request('/v1/attest/challenge', {
        method: 'POST',
        body: JSON.stringify({ device_id: deviceId }),
      })) as { challenge: string; expires_in_seconds?: number };
      const challenge = challengeResp?.challenge;
      if (!challenge) {
        return { attested: false, reason: 'no_challenge' };
      }

      // The proof covers the challenge, this device and its signing key, so it cannot be moved to another device id.
      const att = provider.attestBound
        ? await provider.attestBound(challenge, _attestClientData(challenge, deviceId, this._signingSession.publicKey))
        : await provider.attest(challenge);

      const verifyResp = (await this._request('/v1/attest/verify', {
        method: 'POST',
        body: JSON.stringify({
          device_id: deviceId,
          provider: att.provider,
          key_id: att.keyId,
          attestation: att.attestation,
          app_check_token: att.appCheckToken,
          challenge,
        }),
      })) as { attested?: boolean; environment?: string };

      return {
        attested: !!verifyResp?.attested,
        environment: verifyResp?.environment,
      };
    } catch {
      // A fixed message with a code: the text of the provider's or the request's error is never logged.
      console.warn('[espresso-notify] device attestation failed (ATTESTATION_FAILED); the device is reported as not attested.');
      return { attested: false, reason: 'error' };
    }
  }

  /**
   * Updates user metadata (tags, preferences, etc).
   */
  async updateMetadata(metadata: Record<string, unknown>, pushToken?: string) {
    const token = pushToken || this._getToken();
    if (!token) {
      throw new Error(
        "❌ Validation Error: 'pushToken' is required either in the constructor or in the updateMetadata method.",
      );
    }

    try {
      return await this._request("/v1/devices/metadata", {
        method: "PUT",
        body: JSON.stringify({
          push_token: token,
          metadata,
        }),
      });
    } catch (error) {
      throw _operationError('updateMetadata', error);
    }
  }
}

let _signingUnavailableWarned = false;
/** One warning per process when `enableSigning` is on and `react-native-secure-sign` is missing. */
function _warnSigningUnavailable(): void {
  if (_signingUnavailableWarned) return;
  _signingUnavailableWarned = true;
  console.warn(
    '[espresso-notify] enableSigning is on but react-native-secure-sign is not available; ' +
    'requests are sent unsigned. Install react-native-secure-sign to sign them.',
  );
}

/**
 * The error message for "no push provider": `resolvePushProvider()` found neither `expo-notifications`
 * nor `@react-native-firebase/messaging`.
 *
 * In Expo mode the app has `expo-constants` (or another Expo module the SDK reads) and no Firebase
 * messaging: `expo-notifications` is required there. It stays an optional peer so that React Native CLI
 * apps do not get Expo modules installed, so the requirement is checked here, when the hook runs.
 * @internal
 */
export function describeMissingPushProvider(): string {
  const expoMode = !!(ExpoConstants || Localization || Application || Device) && !FirebaseMessaging && firebaseLoadError === null;
  if (expoMode) {
    return (
      '[espresso-notify] `expo-notifications` is not installed, and it is required in an Expo app: ' +
      'it asks for the permission and returns the push token. Run `npx expo install expo-notifications` and rebuild the app.'
    );
  }
  return (
    '[espresso-notify] No push provider found. In an Expo app run `npx expo install expo-notifications`. ' +
    'In a React Native CLI app install `@react-native-firebase/messaging` (see the requirements page of the docs).' + _firebaseLoadHint()
  );
}

/**
 * The numeric id of the notification that `trackConversion` sends: a positive integer, or the digits of one in a string
 * (digits only: no space, sign, exponent or hexadecimal, which `Number` would read as another id).
 * Nothing at all (0, "", missing) answers null in silence, as before. Any other value answers null with a warning, because
 * `Number("abc")` would have sent `null` and the server refuses that with a 400 that nobody sees.
 * @internal
 */
function conversionNotificationId(value: unknown): number | null {
  if (!value && !Number.isNaN(value)) return null;
  const id = typeof value === "string" ? (/^\d+$/.test(value) ? Number(value) : NaN) : value;
  if (typeof id === "number" && Number.isSafeInteger(id) && id >= 1) return id;
  console.warn(
    '[espresso-notify] trackConversion: the value passed is not a notification id and was not sent. ' +
    'Pass the numeric id of the notification (a positive integer, or digits in a string).',
  );
  return null;
}

/**
 * The first line of the error when `@react-native-firebase/messaging` IS installed but its require threw (a dependency of
 * it is missing, or its own code failed); null when it simply is not installed, as in every Expo app. That app is not an
 * Expo app that lacks Firebase, so the "no push provider" message says so (G5 of the verification of expo-setup-simpler).
 * The wording of "not installed" differs between Node, Metro and bundlers, hence the three shapes.
 */
function _firebaseLoadError(err: any): string | null {
  const name = "@react-native-firebase/messaging";
  const message = String(err && err.message ? err.message : err);
  const says = (err && err.code === "MODULE_NOT_FOUND") || /cannot find module|unable to resolve|unknown module/i.test(message);
  if (says) {
    // a module named in the message that is not messaging means messaging is there and a dependency of it is not
    const quoted = message.match(/['"]([^'"]+)['"]/);
    const unresolved = message.match(/unable to resolve module\s+(\S+)/i);
    if (quoted ? quoted[1] === name : !unresolved || unresolved[1] === name) return null;
  }
  return message.split("\n")[0];
}

/** The sentence that tells an app why Firebase messaging, which it has installed, did not load; empty when it did, or is absent. */
function _firebaseLoadHint(): string {
  return firebaseLoadError === null ? '' : ` \`@react-native-firebase/messaging\` is installed but did not load: ${firebaseLoadError}`;
}

// ─── Push data of a tap: the shapes of the libraries (kept at the end of the file) ───────────────────────

/** True for a plain object (not null, not an array). @internal */
function _isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/** The object a value carries: the object itself, or the object a JSON string holds; undefined for anything else. @internal */
function _objectOf(value: unknown): Record<string, unknown> | undefined {
  if (_isPlainObject(value)) return value;
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  if (text.charAt(0) !== '{') return undefined;
  try {
    const parsed: unknown = JSON.parse(text);
    return _isPlainObject(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The data of a push as an object; `{}` when the library gave none. One place for the live taps and the tap that
 * launched the app. The Expo push service sends the data of the push as one JSON object in the `body` key (Android
 * extras, `dataString` of expo-notifications) or the APNs `body` key (iOS), and expo-notifications normally unwraps
 * it; when a copy still carries it (`data.body`, `data.dataString`, or the `dataString` of the content), its keys are
 * merged in. A key that is already at the top level wins. @internal
 */
function _unwrapPushData(raw: unknown, dataString?: unknown): Record<string, unknown> {
  const base = _isPlainObject(raw) ? raw : {};
  const wrapped = [_objectOf(base.body), _objectOf(base.dataString), _objectOf(dataString)];
  if (wrapped.every((w) => w === undefined)) return base;
  const out: Record<string, unknown> = { ...base };
  for (const inner of wrapped) {
    if (!inner) continue;
    for (const key of Object.keys(inner)) if (!(key in out)) out[key] = inner[key];
  }
  return out;
}

/** The push data of an expo-notifications content (`data`, with `dataString` as a fallback). @internal */
function _expoContentData(content: any): Record<string, unknown> {
  return _pushData(content?.data, content?.dataString);
}

/**
 * True for a response that no push produced: no request identifier and no notification id in the data. Android builds
 * a "response" from the extras of ANY launch intent (expo-notifications before SDK 57 does not check that the intent
 * came from FCM), so a launch from the icon on some devices gives `{ id: null, data: { start_reason: 3, ... } }`.
 * @internal
 */
function _isLauncherOnlyResponse(response: any): boolean {
  const id = response?.notification?.request?.identifier;
  const hasIdentifier = (typeof id === 'string' && id !== '') || typeof id === 'number';
  return !hasIdentifier && _idOfData(_expoContentData(response?.notification?.request?.content)) === undefined;
}

/**
 * The last response of expo-notifications. `getLastNotificationResponseAsync` is deprecated in later releases in
 * favour of the synchronous `getLastNotificationResponse`: ask for whichever the installed one has. @internal
 */
function _lastExpoResponse(): unknown {
  const read = Notifications?.getLastNotificationResponseAsync ?? Notifications?.getLastNotificationResponse;
  return typeof read === 'function' ? read.call(Notifications) : undefined;
}
// ─── Images in a push with the app open (kept at the end of the file: no cited line of this file moves) ─────────
import { setForegroundHook, subscribeImagePushTaps } from './image-push'
import type { ForegroundHook } from './image-push'
import { jitterRetryAfter } from './retry'
import { silentPushHub, isSilentNotification } from './silent-push'
import type { SilentPushEvent, SilentPushListener } from './silent-push'
export type { SilentPushEvent, SilentPushListener } from './silent-push'
import { RegistrationTracker } from './registration'
import { UserLinks } from './user-links'
import { TrackBatcher, type TrackedEvent } from './track-batch'
import { randomHex } from './random'

export { createNotificationHandler, handleImagePushBackgroundEvent, handleImagePushInitialNotification, getForeignInitialNotification } from './image-push'
export type { DefaultNotificationBehavior, ImagePushOptions, NotificationBehaviorLike, NotificationHandlerFn } from './image-push'
export type { InAppApi, BeforeDisplayHook, BeforeDisplayDecision, ExplainReason, InAppEventMap, MessageRef, CustomRenderer, CustomRenderControls, CustomRenderPayload } from './inapp'
import { espressoTapsOnly, isEspressoNotificationId } from './tap-origin'

// `client.inbox` (src/inbox.ts) is attached after the class, so no cited line of this file moves.
import { attachInbox, eraseStoredInbox } from './inbox'
import type { InboxApi } from './inbox'

export interface PushClient {
  readonly inbox: InboxApi
}

attachInbox(PushClient, { appState: () => RNAppState, asyncStorage: () => OptAsyncStorage?.default ?? OptAsyncStorage })
