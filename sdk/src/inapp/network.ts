import { CoreError } from '../core/http'
import type { FetchLike, FetchResponse } from '../core/ports'
import { defaultPorts } from '../core/ports'
import type { FetchBinary } from '../core/inapp/loader'
import { EspressoNotifyHttpError } from '../errors'
import { takeEtag } from './etag'

/**
 * The two ways the in-app messages reach the network, kept in this file so the guard that counts them sees both.
 *
 * `apiFetch` sends the calls to the Espresso Notify API through the transport of the SDK, like every other call: the key, the SDK header, the consent gate,
 * request signing and the native module all apply. The transport answers with the parsed body or throws the HTTP error; this turns both back into the
 * answer the core reads, with the `ETag` the `fetch` transport noted and the `Retry-After` of the error.
 *
 * `resourceFetch` reads the documents and images of the messages from their public, content-addressed addresses. They are on another host and carry no key,
 * so they cannot go through the transport (which adds the key to every call); this is the only place that uses the global.
 * @internal
 */
export interface ApiTransport {
  request(path: string, options?: { method?: string; headers?: Record<string, string>; body?: string }): Promise<unknown>
}

export function apiFetch(transport: ApiTransport, baseUrl: string): FetchLike {
  return async (url, init) => {
    const path = url.indexOf(baseUrl) === 0 ? url.slice(baseUrl.length) : url
    try {
      const body = await transport.request(path, { method: init && init.method, headers: init && init.headers, body: init && init.body })
      const etag = takeEtag(body)
      const response: FetchResponse = {
        status: 200,
        headers: { get: (name) => (name.toLowerCase() === 'etag' ? etag : null) },
        text: async () => (body === null || body === undefined ? '' : JSON.stringify(body)),
      }
      return response
    } catch (error) {
      if (error instanceof EspressoNotifyHttpError) {
        const failure: FetchResponse = {
          status: error.status,
          headers: { get: (name) => (name.toLowerCase() === 'retry-after' && error.retryAfter !== undefined ? String(error.retryAfter) : null) },
          text: async () => JSON.stringify(error.code ? { code: error.code } : {}),
        }
        return failure
      }
      // No answer, a closed consent gate, a transport that cannot send: the core counts it as the network being down.
      throw new CoreError('network_error', 0)
    }
  }
}

export function resourceFetch(): FetchBinary {
  const fetchResource = defaultPorts().fetch
  return async (url) => {
    const res = (await fetchResource(url, {})) as FetchResponse & { arrayBuffer?: () => Promise<ArrayBuffer> }
    const bytes = new Uint8Array(typeof res.arrayBuffer === 'function' ? await res.arrayBuffer() : new ArrayBuffer(0))
    return { status: res.status, contentType: res.headers.get('Content-Type'), bytes }
  }
}
