import type { Session } from './session'

/** The person the core works for, or null. A change tells every listener the new and the previous user (INB-19.4). */
export interface UserBinding {
  current(): string | null
  /** Returns false (and tells nobody) when `next` is the user already bound. */
  set(next: string | null): boolean
  onChange(listener: (next: string | null, previous: string | null) => void): () => void
}

export function createUserBinding(initial: string | null = null): UserBinding {
  let user = initial
  const listeners: Array<(next: string | null, previous: string | null) => void> = []
  return {
    current: () => user,
    set(next) {
      if (next === user) return false
      const previous = user
      user = next
      for (const listener of listeners.slice()) listener(next, previous)
      return true
    },
    onChange(listener) {
      listeners.push(listener)
      return () => void listeners.splice(listeners.indexOf(listener) >>> 0, 1)
    },
  }
}

/**
 * Runs the lifecycle hooks of the host only while a person is bound: another user gets a fresh session, and no user (logout) stops every hook
 * (INB-18.6).
 */
export function bindSessionToUser(binding: UserBinding, session: Session): () => void {
  if (binding.current() !== null) session.start()
  return binding.onChange((next) => {
    session.stop()
    if (next !== null) session.start()
  })
}
