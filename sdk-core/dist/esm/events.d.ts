/** A small typed emitter. A listener that throws is caught and the others still run (IAM-17.5). */
export interface Emitter<M extends object> {
    on<K extends keyof M>(name: K, listener: (payload: M[K]) => void): () => void;
    emit<K extends keyof M>(name: K, payload: M[K]): void;
}
export declare function createEmitter<M extends object>(onListenerError?: (name: keyof M, error: unknown) => void): Emitter<M>;
