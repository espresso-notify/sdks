/**
 * @jest-environment node
 */
// feature: inapp.bundle-sync
//
// Image integrity in React Native (security review 2026-11-04): the resource loader of the SDK and the store of the core, over the global `fetch`. The
// hash is computed by the core from the bytes it downloaded, with no `crypto.subtle`, so the same code checks the image on a phone and on the web. The
// wrong, the unnamed and the tampered image never become ready.
import { createHash } from 'crypto'
import { createResourceLoader } from '../src/core/inapp/loader'
import { createInAppStore } from '../src/core/inapp/store'
import { sha256HexOfBytes } from '../src/core/sha256'
import { resourceFetch } from '../src/inapp/network'

export {}

const GOOD = new Uint8Array([137, 80, 78, 71, 1, 2, 3, 4])
const TAMPERED = new Uint8Array([137, 80, 78, 71, 9, 9, 9, 9])
const sha = (text: string) => createHash('sha256').update(text).digest('hex')
const NAMED = `https://cdn.example.test/${sha256HexOfBytes(GOOD)}.png`
const DOC_TEXT = JSON.stringify({ schema: 1, format: 'modal', dismiss: { mode: 'dismissible', backdrop: true }, blocks: [{ id: 't', type: 'title', text: 'Hello' }], data: {} })
const HASH = sha(DOC_TEXT)

const item = (image: string) => ({ id: 'a', version: 1, content_hash: HASH, content_url: `https://cdn.example.test/${HASH}.json`, asset_urls: [image], assets: { '7': image }, kit: {}, triggers: [], targeting: {}, controls: {}, priority: 'normal' as const, variant: '', control: false, state: null, conversion: null })

function serve(bytes: Uint8Array) {
  const seen: string[] = []
  ;(globalThis as { fetch?: unknown }).fetch = async (url: string) => {
    seen.push(String(url))
    const body = String(url).endsWith('.json') ? new TextEncoder().encode(DOC_TEXT) : bytes
    return { ok: true, status: 200, headers: { get: (name: string) => (name.toLowerCase() === 'content-type' ? (String(url).endsWith('.json') ? 'application/json' : 'image/png') : null) }, arrayBuffer: async () => body.slice().buffer, text: async () => '' }
  }
  return seen
}

function makeStore() {
  const map = new Map<string, string>()
  const storage = { get: async (k: string) => (map.has(k) ? (map.get(k) as string) : null), set: async (k: string, v: string) => void map.set(k, v), remove: async (k: string) => void map.delete(k) }
  const ports = { now: () => 1_000, fetch: async () => { throw new Error('unused') } } as never
  const make = () => createInAppStore({ ports, loader: createResourceLoader(resourceFetch()), projectKey: 'pk_live_rn', storage })
  return { map, make }
}

describe('the React Native SDK checks the bytes of an image against its name', () => {
  it('makes a campaign ready when the downloaded bytes hash to the name', async () => {
    serve(GOOD)
    const store = makeStore().make()
    await store.init()
    const it1 = item(NAMED)
    expect((await store.prefetch([it1])).incomplete).toEqual([])
    expect(await store.isReady(it1)).toBe(true)
    expect(await store.getImage(NAMED)).toBe('data:image/png;base64,iVBORwECAwQ=')
  })

  it('rejects wrong bytes (hash_mismatch) and an address without a sha256 (hash_missing)', async () => {
    serve(TAMPERED)
    const wrong = makeStore().make()
    await wrong.init()
    const bad = item(NAMED)
    expect((await wrong.prefetch([bad])).incomplete).toEqual([{ id: 'a', reason: 'hash_mismatch' }])
    expect(await wrong.isReady(bad)).toBe(false)

    serve(GOOD)
    const unnamed = makeStore().make()
    await unnamed.init()
    const noHash = item('https://cdn.example.test/logo.png')
    expect((await unnamed.prefetch([noHash])).incomplete).toEqual([{ id: 'a', reason: 'hash_missing' }])
    expect(await unnamed.getImage('https://cdn.example.test/logo.png')).toBeNull()
  })

  it('evicts a tampered cache entry, fetches the image once more, and refuses it when the second answer is wrong too', async () => {
    const seen = serve(GOOD)
    const { map, make } = makeStore()
    const store = make()
    await store.init()
    const it1 = item(NAMED)
    await store.prefetch([it1])
    for (const [key, value] of map) if (value.startsWith('data:image')) map.set(key, 'data:image/png;base64,AAAA')

    const restarted = make()
    await restarted.init()
    const before = seen.length
    expect(await restarted.getImage(NAMED)).toBe('data:image/png;base64,iVBORwECAwQ=')
    expect(seen.length).toBe(before + 1)

    for (const [key, value] of map) if (value.startsWith('data:image')) map.set(key, 'data:image/png;base64,AAAA')
    serve(TAMPERED)
    const again = make()
    await again.init()
    expect(await again.getImage(NAMED)).toBeNull()
    expect(await again.isReady(it1)).toBe(false)
  })
})
