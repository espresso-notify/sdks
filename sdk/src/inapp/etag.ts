/**
 * The `ETag` of an answer, for the transport that can read it. The transports of the SDK return the parsed body only, so the one that reads headers
 * (the `fetch` one) notes the validator against the body object it returns, and the in-app bundle client takes it from there to send `If-None-Match`
 * on its next call. A transport that cannot read headers (the native module) notes nothing: every sync then answers 200 with the whole set.
 * @internal
 */
const etags = new WeakMap<object, string>()

export function noteEtag<T>(body: T, etag: string | null | undefined): T {
  if (body !== null && typeof body === 'object' && typeof etag === 'string' && etag) etags.set(body as unknown as object, etag)
  return body
}

export function takeEtag(body: unknown): string | null {
  return body !== null && typeof body === 'object' ? etags.get(body as object) ?? null : null
}
