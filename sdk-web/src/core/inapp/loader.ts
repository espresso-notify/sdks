import type { ResourceLoader } from './store'

/**
 * A resource loader over a function that fetches bytes. The SDK gives the function (`fetch` plus `arrayBuffer()` on the web and in React Native);
 * the core does the rest with no global of its own: the text is decoded here and an image becomes the `data:` address the sandbox allows.
 */
export interface BinaryResponse {
  status: number
  contentType: string | null
  bytes: Uint8Array
}

export type FetchBinary = (url: string) => Promise<BinaryResponse>

const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

export function base64Encode(bytes: Uint8Array): string {
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0
    out += BASE64[a >> 2] + BASE64[((a & 3) << 4) | (b >> 4)]
    out += i + 1 < bytes.length ? BASE64[((b & 15) << 2) | (c >> 6)] : '='
    out += i + 2 < bytes.length ? BASE64[c & 63] : '='
  }
  return out
}

/** The bytes of a base64 text, or null when it is not valid base64 (the inverse of `base64Encode`). */
export function base64Decode(text: string): Uint8Array | null {
  if (text.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(text)) return null
  const pad = text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0
  const out = new Uint8Array((text.length / 4) * 3 - pad)
  let o = 0
  for (let i = 0; i < text.length; i += 4) {
    const a = BASE64.indexOf(text[i])
    const b = BASE64.indexOf(text[i + 1])
    const c = text[i + 2] === '=' ? 0 : BASE64.indexOf(text[i + 2])
    const d = text[i + 3] === '=' ? 0 : BASE64.indexOf(text[i + 3])
    const n = (a << 18) | (b << 12) | (c << 6) | d
    if (o < out.length) out[o++] = (n >> 16) & 255
    if (o < out.length) out[o++] = (n >> 8) & 255
    if (o < out.length) out[o++] = n & 255
  }
  return out
}

/** The bytes inside a `data:<type>;base64,<payload>` address, or null for anything else. */
export function dataUriBytes(data: string): Uint8Array | null {
  const m = /^data:[^,;]*(?:;[^,;=]*=[^,;]*)*;base64,([\s\S]*)$/.exec(data)
  return m ? base64Decode(m[1]) : null
}

export function utf8Decode(bytes: Uint8Array): string {
  let out = ''
  let i = 0
  while (i < bytes.length) {
    const b = bytes[i++]
    let cp: number
    if (b < 0x80) cp = b
    else if (b >= 0xc0 && b < 0xe0 && i < bytes.length) cp = ((b & 0x1f) << 6) | (bytes[i++] & 0x3f)
    else if (b >= 0xe0 && b < 0xf0 && i + 1 < bytes.length) cp = ((b & 0x0f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f)
    else if (b >= 0xf0 && i + 2 < bytes.length) cp = ((b & 0x07) << 18) | ((bytes[i++] & 0x3f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f)
    else cp = 0xfffd
    out += String.fromCodePoint(cp)
  }
  return out
}

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']

export function createResourceLoader(get: FetchBinary): ResourceLoader {
  return {
    async loadText(url) {
      const res = await get(url)
      if (res.status !== 200) throw new Error('http_' + res.status)
      return { text: utf8Decode(res.bytes), bytes: res.bytes.length }
    },
    async loadImage(url) {
      const res = await get(url)
      if (res.status !== 200) throw new Error('http_' + res.status)
      const type = (res.contentType || '').split(';')[0].trim().toLowerCase()
      if (IMAGE_TYPES.indexOf(type) < 0) throw new Error('image_type')
      return { data: 'data:' + type + ';base64,' + base64Encode(res.bytes), bytes: res.bytes.length }
    },
  }
}
