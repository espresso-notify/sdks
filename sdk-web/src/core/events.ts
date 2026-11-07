/** A small typed emitter. A listener that throws is caught and the others still run (IAM-17.5). */
export interface Emitter<M extends object> {
  on<K extends keyof M>(name: K, listener: (payload: M[K]) => void): () => void
  emit<K extends keyof M>(name: K, payload: M[K]): void
}

export function createEmitter<M extends object>(onListenerError?: (name: keyof M, error: unknown) => void): Emitter<M> {
  const listeners = new Map<keyof M, Array<(payload: any) => void>>()
  return {
    on(name, listener) {
      const list = listeners.get(name) || []
      list.push(listener)
      listeners.set(name, list)
      return () => {
        const current = listeners.get(name) || []
        const at = current.indexOf(listener)
        if (at >= 0) current.splice(at, 1)
      }
    },
    emit(name, payload) {
      for (const listener of (listeners.get(name) || []).slice()) {
        try {
          listener(payload)
        } catch (error) {
          if (onListenerError) {
            try {
              onListenerError(name, error)
            } catch {
              /* a reporter that throws is ignored too */
            }
          }
        }
      }
    },
  }
}
