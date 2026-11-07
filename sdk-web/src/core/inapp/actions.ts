import type { StorageAdapter } from '../storage'
import { INAPP_ATTRIBUTE_KEYS_MAX } from './constants'
import { urlProblem } from './urlSafety'
import { buttonVisible } from './usability'
import type { ActionSpec, BundleKit, DeviceFacts, DismissReason, DocBlock, MessageRef, PermissionState, Platform } from './types'

/** The label a denied permission shows on React Native when the document does not set its own (IAM-16.2). */
const OPEN_SETTINGS: Record<string, string> = { en: 'Open settings', pt: 'Abrir ajustes', es: 'Abrir ajustes' }

/** The label of the button for this device: the document label is used (`undefined`) except for a denied permission on an app. */
export function buttonLabelOverride(button: DocBlock, device: DeviceFacts): string | undefined {
  if (button.action?.type !== 'request_push_permission' || device.permission !== 'denied' || device.platform === 'web') return undefined
  if (typeof button.label_denied === 'string' && button.label_denied !== '') return button.label_denied
  const language = (device.locale || 'en').toLowerCase().split(/[-_]/)[0]
  return OPEN_SETTINGS[language] || OPEN_SETTINGS.en
}

export interface ButtonPresentation {
  visible: boolean
  label?: string
}

export function presentButton(button: DocBlock, device: DeviceFacts, kit: BundleKit | undefined): ButtonPresentation {
  const visible = buttonVisible(button, device, kit)
  return { visible, label: visible ? buttonLabelOverride(button, device) : undefined }
}

/** What the host SDK does for the actions. The core decides; the SDK provides the system calls. */
export interface ActionPorts {
  platform: Platform
  getPermission(): PermissionState
  /** The system prompt (apps) or the browser permission request, called from the click (web). */
  requestPushPermission?(): Promise<unknown>
  /** The system settings of the app (React Native). */
  openAppSettings?(): Promise<void>
  openUrl(url: string): Promise<void>
  openStore?(url: string): Promise<void>
  /** The existing metadata call of the SDK. */
  setAttribute(key: string, value: string | number | boolean): Promise<void>
  onCustom(payload: { name: string; value: string | number | boolean | undefined; button_id: string; data: Record<string, unknown> | null }): void
}

/** The engine side: the scheduler implements it. */
export interface ActionHost {
  reportClick(buttonId: string, action: ActionSpec['type'], extra?: { name?: string; value?: string | number | boolean }): void
  dismiss(reason: DismissReason): void
  reportError(code: string): void
  current(): MessageRef | null
}

export interface ActionContext {
  kit: BundleKit | undefined
  /** `data` of the document, handed to the app with a custom action. */
  data: Record<string, unknown> | null
  /** Fills the variables of a text; the identity when the message has none. */
  resolve?(text: string): string
}

export interface ActionExecutor {
  /** Runs the action of a button: one `click`, the system call, then the dismissal unless `keep_open`. */
  run(button: DocBlock, ctx: ActionContext): Promise<void>
}

const ATTRIBUTE_KEYS = 'attribute_keys'

export function createActionExecutor(opts: { ports: ActionPorts; host: ActionHost; storage?: StorageAdapter }): ActionExecutor {
  const { ports, host } = opts
  let keys: string[] | null = null

  async function loadKeys(): Promise<string[]> {
    if (keys) return keys
    keys = []
    if (opts.storage) {
      try {
        const raw = await opts.storage.get(ATTRIBUTE_KEYS)
        if (raw) keys = JSON.parse(raw)
      } catch {
        keys = []
      }
    }
    return keys as string[]
  }

  async function perform(action: ActionSpec, button: DocBlock, ctx: ActionContext): Promise<string | null> {
    const resolve = ctx.resolve || ((t: string) => t)
    switch (action.type) {
      case 'dismiss':
        return null
      case 'open_url': {
        const url = resolve(action.url || '')
        if (urlProblem(url, { linkSchemes: ctx.kit?.link_schemes }, ports.platform === 'web') !== '') return 'url_not_allowed'
        try {
          await ports.openUrl(url)
          return null
        } catch {
          return 'open_url_failed'
        }
      }
      case 'request_push_permission': {
        const state = ports.getPermission()
        if (state === 'granted') return null
        if (state === 'denied') {
          if (ports.platform === 'web') return null // the page cannot ask again; the button is not drawn
          if (!ports.openAppSettings) return 'permission_unavailable'
          try {
            await ports.openAppSettings()
            return null
          } catch {
            return 'open_settings_failed'
          }
        }
        if (!ports.requestPushPermission) return 'permission_unavailable'
        try {
          await ports.requestPushPermission()
          return null
        } catch {
          return 'permission_failed'
        }
      }
      case 'custom':
        try {
          ports.onCustom({ name: action.name || '', value: action.value, button_id: button.id, data: ctx.data })
          return null
        } catch {
          return 'custom_failed'
        }
      case 'set_attribute': {
        const key = action.key || ''
        const known = await loadKeys()
        if (!known.includes(key) && known.length >= INAPP_ATTRIBUTE_KEYS_MAX) return 'attribute_limit'
        try {
          await ports.setAttribute(key, action.value as string | number | boolean)
        } catch {
          return 'set_attribute_failed'
        }
        if (!known.includes(key)) {
          known.push(key)
          if (opts.storage) {
            try {
              await opts.storage.set(ATTRIBUTE_KEYS, JSON.stringify(known))
            } catch {
              /* in memory */
            }
          }
        }
        return null
      }
      case 'open_store': {
        const url = ports.platform === 'ios' ? ctx.kit?.ios_store_url : ports.platform === 'android' ? ctx.kit?.android_store_url : undefined
        if (!url || !ports.openStore) return 'store_unavailable'
        if (urlProblem(url, {}, false) !== '') return 'url_not_allowed'
        try {
          await ports.openStore(url)
          return null
        } catch {
          return 'open_store_failed'
        }
      }
      default:
        return 'action_unknown'
    }
  }

  return {
    async run(button, ctx) {
      const action = button.action
      if (!action) return
      const extra = action.type === 'custom' ? { name: action.name, value: action.value } : undefined
      host.reportClick(button.id, action.type, extra)
      const failure = await perform(action, button, ctx)
      if (failure) host.reportError(failure)
      // Every action closes the message afterwards (IAM-16.1); a failed one closes it too (IAM-16.8), even with keep_open.
      if (failure || action.type === 'dismiss' || !action.keep_open) host.dismiss('action')
    },
  }
}
