export interface Insets {
  top: number
  bottom: number
  left: number
  right: number
}

export const NO_INSETS: Insets = { top: 0, bottom: 0, left: 0, right: 0 }

type InsetsHook = () => Insets | null | undefined
let found: InsetsHook | null | undefined

/** `useSafeAreaInsets` of `react-native-safe-area-context` when the app has it (an optional peer, never a hard import), else null. */
function findHook(): InsetsHook | null {
  if (found !== undefined) return found
  try {
    const mod = require('react-native-safe-area-context')
    found = mod && typeof mod.useSafeAreaInsets === 'function' ? (mod.useSafeAreaInsets as InsetsHook) : null
  } catch {
    found = null
  }
  return found
}

/**
 * The safe area the screens keep clear of. The app's own `safeAreaInsets` (provider prop) win; then the insets of `react-native-safe-area-context`
 * when it is installed and has a provider; otherwise zero, which is right for a screen that sits inside the app's own safe area.
 */
export function useInsets(own?: Insets): Insets {
  const hook = findHook()
  let fromLibrary: Insets | null | undefined
  if (hook) {
    try {
      fromLibrary = hook()
    } catch {
      fromLibrary = null
    }
  }
  return own || fromLibrary || NO_INSETS
}
