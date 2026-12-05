// feature: inapp.messages
// feature: inapp.bundle-sync
import { ANON_PARTITION, ResourceLoader, createInAppStore, sortByPriority } from '../src/inapp/store'
import { createMemoryStorage } from "../src/storage"
import { sha256Hex, sha256HexOfBytes } from '../src/sha256'
import { base64Encode, dataUriBytes } from '../src/inapp/loader'
import { FakeClock, flushPromises } from './helpers/fakes'
import { bundle, doc, item } from './helpers/inapp'

const MB = 1024 * 1024

class FakeLoader implements ResourceLoader {
  texts = new Map<string, string>()
  images = new Map<string, { data: string; bytes: number; hash?: string }>()
  bytesOf = new Map<string, number>()
  failing = new Set<string>()
  started: string[] = []
  active = 0
  maxActive = 0
  gate: Promise<void> | null = null
  private async track<T>(url: string, produce: () => T): Promise<T> {
    this.started.push(url)
    this.active += 1
    this.maxActive = Math.max(this.maxActive, this.active)
    try {
      if (this.gate) await this.gate
      await flushPromises(3)
      if (this.failing.has(url)) throw new Error('down')
      return produce()
    } finally {
      this.active -= 1
    }
  }
  loadText(url: string) {
    return this.track(url, () => {
      const text = this.texts.get(url)
      if (text === undefined) throw new Error('404')
      return { text, bytes: this.bytesOf.get(url) ?? text.length }
    })
  }
  loadImage(url: string) {
    return this.track(url, () => {
      const img = this.images.get(url)
      if (!img) throw new Error('404')
      return img
    })
  }
}

function spyStorage() {
  const map = new Map<string, string>()
  const adapter = {
    async get(k: string) {
      return map.has(k) ? (map.get(k) as string) : null
    },
    async set(k: string, v: string) {
      map.set(k, v)
    },
    async remove(k: string) {
      map.delete(k)
    },
  }
  return { adapter, map }
}

function setup(over: { concurrency?: number; budgetBytes?: number } = {}) {
  const clock = new FakeClock()
  const loader = new FakeLoader()
  const spy = spyStorage()
  const storage = spy.adapter
  const raw = spy.map
  const make = () => createInAppStore({ ports: clock.ports(), loader, projectKey: 'pk_test_1', storage, ...over })
  return { clock, loader, storage, raw, store: make(), make }
}

// An image is named by the sha256 of its bytes, as the server names an upload: the store hashes what it downloads and compares.
const imageBytes = (n: number): Uint8Array => new Uint8Array([137, 80, 78, 71, n, n + 1, n + 2])
const pngData = (n: number): string => 'data:image/png;base64,' + base64Encode(imageBytes(n))
function imageUrl(n: number, hash = sha256HexOfBytes(imageBytes(n))) {
  return `https://cdn.example.test/${hash}.png`
}

describe('InAppStore resources (IAM-12.2)', () => {
  it('does not mark a campaign ready while a resource is missing, and marks it ready with the document and every image', async () => {
    const { store, loader } = setup()
    await store.init()
    const a = item('a', { asset_urls: [imageUrl(1), imageUrl(2)] })
    loader.texts.set(a.item.content_url, a.text)
    loader.images.set(imageUrl(1), { data: pngData(1), bytes: 100 })
    loader.failing.add(imageUrl(2))
    loader.images.set(imageUrl(2), { data: pngData(2), bytes: 100 })

    const report = await store.prefetch([a.item])
    expect(await store.isReady(a.item)).toBe(false)
    expect(report.incomplete).toEqual([{ id: 'a', reason: 'download_failed' }])
    expect(await store.getDocument(a.item)).not.toBeNull()

    loader.failing.clear()
    const again = await store.prefetch([a.item])
    expect(again.downloaded).toBe(1)
    expect(again.incomplete).toEqual([])
    expect(await store.isReady(a.item)).toBe(true)
    expect((await store.getDocument(a.item))?.blocks[0].id).toBe('b1')
    expect(await store.getImage(imageUrl(1))).toBe(pngData(1))
  })

  it('treats a control assignment as ready with nothing to download', async () => {
    const { store, loader } = setup()
    await store.init()
    const c = item('c', { control: true, content_url: '', content_hash: '' })
    expect(await store.isReady(c.item)).toBe(true)
    await store.prefetch([c.item])
    expect(loader.started).toEqual([])
  })

  it('never has more than 3 downloads at once', async () => {
    const { store, loader } = setup()
    await store.init()
    const items = Array.from({ length: 10 }, (_, i) => item('c' + i, {}, doc({ data: { n: i } })))
    for (const b of items) loader.texts.set(b.item.content_url, b.text)
    await store.prefetch(items.map((b) => b.item))
    expect(loader.started).toHaveLength(10)
    expect(loader.maxActive).toBe(3)
  })

  it('stops at 3 MB per sync, most important campaign first (IAM-12.2)', async () => {
    const { store, loader } = setup()
    await store.init()
    const low = item('low', { priority: 'low', version: 9 }, doc({ data: { n: 1 } }))
    const crit = item('crit', { priority: 'critical', version: 1 }, doc({ data: { n: 2 } }))
    const high = item('high', { priority: 'high', version: 1 }, doc({ data: { n: 3 } }))
    const normalNew = item('normalNew', { priority: 'normal', version: 5 }, doc({ data: { n: 4 } }))
    const normalOld = item('normalOld', { priority: 'normal', version: 2 }, doc({ data: { n: 5 } }))
    const all = [low, crit, high, normalNew, normalOld]
    for (const b of all) {
      loader.texts.set(b.item.content_url, b.text)
      loader.bytesOf.set(b.item.content_url, 1.5 * MB)
    }
    const ordered = sortByPriority(all.map((b) => b.item))
    expect(ordered.map((i) => i.id)).toEqual(['crit', 'high', 'normalNew', 'normalOld', 'low'])

    const report = await store.prefetch(ordered)
    expect(report.bytes).toBe(3 * MB)
    expect(report.downloaded).toBe(2)
    expect(await store.isReady(crit.item)).toBe(true)
    expect(await store.isReady(high.item)).toBe(true)
    expect(await store.isReady(normalNew.item)).toBe(false)
    expect(report.incomplete.map((x) => x.id).sort()).toEqual(['low', 'normalNew', 'normalOld'])
    expect(report.incomplete.every((x) => x.reason === 'budget')).toBe(true)
    expect(loader.started.slice(0, 2)).toEqual([crit.item.content_url, high.item.content_url])

    // the next sync continues with what is left
    const next = await store.prefetch(ordered)
    expect(next.bytes).toBe(3 * MB)
    expect(await store.isReady(normalNew.item)).toBe(true)
    expect(await store.isReady(normalOld.item)).toBe(true)
  })

  it('discards a downloaded document whose hash does not match content_hash (IAM-12.4)', async () => {
    const { store, loader } = setup()
    await store.init()
    const a = item('a')
    loader.texts.set(a.item.content_url, JSON.stringify(doc({ data: { tampered: true } })))
    const report = await store.prefetch([a.item])
    expect(report.incomplete).toEqual([{ id: 'a', reason: 'hash_mismatch' }])
    expect(await store.isReady(a.item)).toBe(false)
    expect(await store.getDocument(a.item)).toBeNull()
  })

  it('discards an image whose hash differs from the one in its file name', async () => {
    const { store, loader } = setup()
    await store.init()
    const url = imageUrl(1)
    const a = item('a', { asset_urls: [url] })
    loader.texts.set(a.item.content_url, a.text)
    loader.images.set(url, { data: pngData(9), bytes: 10, hash: sha256Hex('other') })
    const report = await store.prefetch([a.item])
    expect(report.incomplete).toEqual([{ id: 'a', reason: 'hash_mismatch' }])
    expect(await store.getImage(url)).toBeNull()
  })

  it('discards a cached document whose bytes changed in the storage when the cache is read (IAM-12.4)', async () => {
    const { store, loader, storage, make } = setup()
    await store.init()
    const a = item('a')
    loader.texts.set(a.item.content_url, a.text)
    await store.prefetch([a.item])
    await store.saveBundle(ANON_PARTITION, 'W/"1"', bundle([a.item]))

    // tamper the stored resource text behind the store's back
    const raw = (await storage.get('esp.inapp.' + sha256Hex('pk_test_1').slice(0, 12) + '.index')) as string
    const resourceKey = JSON.parse(raw).resources[0]
    await storage.set(resourceKey, JSON.stringify(doc({ data: { evil: 1 } })))

    const restarted = make()
    await restarted.init()
    const restored = await restarted.restore(ANON_PARTITION)
    expect(restored?.etag).toBe('W/"1"')
    expect(restored?.bundle.campaigns).toHaveLength(1)
    expect(await restarted.isReady(a.item)).toBe(false)
    expect(await restarted.getDocument(a.item)).toBeNull()
  })

  it('drops a campaign the new bundle no longer lists, with its resources (IAM-12.4)', async () => {
    const { store, loader } = setup()
    await store.init()
    const a = item('a', { asset_urls: [imageUrl(1)] }, doc({ data: { n: 1 } }))
    const b = item('b', {}, doc({ data: { n: 2 } }))
    loader.texts.set(a.item.content_url, a.text)
    loader.texts.set(b.item.content_url, b.text)
    loader.images.set(imageUrl(1), { data: pngData(1), bytes: 10 })
    await store.prefetch([a.item, b.item])
    await store.saveBundle(ANON_PARTITION, 'e1', bundle([a.item, b.item]))
    expect(await store.isReady(a.item)).toBe(true)

    await store.saveBundle(ANON_PARTITION, 'e2', bundle([b.item]))
    expect(await store.isReady(a.item)).toBe(false)
    expect(await store.getImage(imageUrl(1))).toBeNull()
    expect(await store.isReady(b.item)).toBe(true)
  })
})

describe('InAppStore partitions (IAM-12.5)', () => {
  async function filled() {
    const s = setup()
    await s.store.init()
    const a = item('a')
    s.loader.texts.set(a.item.content_url, a.text)
    await s.store.prefetch([a.item])
    const userA = s.store.partitionOf('user-a')
    const userB = s.store.partitionOf('user-b')
    for (const p of [ANON_PARTITION, userA, userB]) {
      await s.store.saveBundle(p, 'e-' + p, bundle([a.item]))
      await s.store.scoped(p).set('events', '["queued"]')
      await s.store.scoped(p).set('state', '{"shown":1}')
    }
    return { ...s, userA, userB, a }
  }

  it('names the partition of a person without the external id', async () => {
    const { store } = setup()
    expect(store.partitionOf(null)).toBe(ANON_PARTITION)
    expect(store.partitionOf('ana@example.test')).not.toContain('ana')
    expect(store.partitionOf('x')).toBe(store.partitionOf('x'))
    expect(store.partitionOf('x')).not.toBe(store.partitionOf('y'))
  })

  it('erases the bundle, state, grants and queued events of one person and keeps the anonymous cache and the other person', async () => {
    const { store, userA, userB, raw } = await filled()
    await store.eraseUser('user-a')
    expect(await store.restore(userA)).toBeNull()
    expect(await store.scoped(userA).get('events')).toBeNull()
    expect(await store.scoped(userA).get('state')).toBeNull()
    expect((await store.restore(ANON_PARTITION))?.etag).toBe('e-anon')
    expect(await store.scoped(ANON_PARTITION).get('events')).toBe('["queued"]')
    expect((await store.restore(userB))?.etag).toBe('e-' + userB)
    // the erased person left nothing behind in the storage, and no key ever held the external id
    const left = Array.from(raw.keys()).filter((k) => k.includes('.p.' + userA + '.'))
    expect(left.filter((k) => raw.get(k) !== undefined && raw.get(k) !== '')).toEqual([])
    expect(Array.from(raw.keys()).some((k) => k.includes('user-a') || k.includes('user-b'))).toBe(false)
  })

  it('a change of project key erases every person and keeps the anonymous cache', async () => {
    const { store, userA, userB } = await filled()
    await store.eraseUsers()
    expect(await store.restore(userA)).toBeNull()
    expect(await store.restore(userB)).toBeNull()
    expect(await store.scoped(userB).get('events')).toBeNull()
    expect((await store.restore(ANON_PARTITION))?.etag).toBe('e-anon')
  })

  it('a switch of person erases every other person, also from a store that has not read the cache yet', async () => {
    const { make, userA, userB, raw, a } = await filled()
    const reloaded = make()
    await reloaded.eraseUsers('user-b')
    expect(Array.from(raw.keys()).filter((k) => k.includes('.p.' + userA + '.'))).toEqual([])
    expect((await reloaded.restore(userB))?.etag).toBe('e-' + userB)
    expect((await reloaded.restore(ANON_PARTITION))?.etag).toBe('e-anon')
    // the index it wrote back still names the resources the others use
    const next = make()
    await next.init()
    expect(await next.isReady(a.item)).toBe(true)
  })

  it('erase-all clears the anonymous partition and the resources too', async () => {
    const { store, a } = await filled()
    await store.eraseAll()
    expect(await store.restore(ANON_PARTITION)).toBeNull()
    expect(await store.isReady(a.item)).toBe(false)
  })

  it('keeps the resources while another partition still lists the campaign', async () => {
    const { store, userA, a } = await filled()
    await store.saveBundle(userA, 'e2', bundle([]))
    expect(await store.isReady(a.item)).toBe(true)
  })

  it('two projects never share a cache', async () => {
    const clock = new FakeClock()
    const loader = new FakeLoader()
    const storage = createMemoryStorage()
    const one = createInAppStore({ ports: clock.ports(), loader, projectKey: 'pk_one', storage })
    const two = createInAppStore({ ports: clock.ports(), loader, projectKey: 'pk_two', storage })
    await one.init()
    await two.init()
    await one.saveBundle(ANON_PARTITION, 'e', bundle([]))
    expect(await two.restore(ANON_PARTITION)).toBeNull()
  })
})

// Security review 2026-11-04: image integrity fails closed. The core hashes the bytes itself and compares them with the sha256 in the name of the URL.
describe('InAppStore image integrity (fails closed)', () => {
  async function withImage(over: { name?: string; data?: string } = {}) {
    const ctx = setup()
    await ctx.store.init()
    const url = over.name ?? imageUrl(1)
    const a = item('a', { asset_urls: [url] })
    ctx.loader.texts.set(a.item.content_url, a.text)
    ctx.loader.images.set(url, { data: over.data ?? pngData(1), bytes: 10 })
    return { ...ctx, url, a }
  }

  it('shows an image whose bytes hash to the name of its URL', async () => {
    const { store, a, url } = await withImage()
    const report = await store.prefetch([a.item])
    expect(report.incomplete).toEqual([])
    expect(await store.isReady(a.item)).toBe(true)
    expect(await store.getImage(url)).toBe(pngData(1))
  })

  it('rejects an image whose URL carries no sha256, and never caches or renders it', async () => {
    for (const name of ['https://cdn.example.test/logo.png', 'https://cdn.example.test/abc123.png', `https://cdn.example.test/${'a'.repeat(63)}.png`]) {
      const { store, loader, a } = await withImage({ name })
      const report = await store.prefetch([a.item])
      expect(report.incomplete).toEqual([{ id: 'a', reason: 'hash_missing' }])
      expect(loader.started).toContain(name)
      expect(await store.isReady(a.item)).toBe(false)
      expect(await store.getImage(name)).toBeNull()
    }
  })

  it('rejects wrong bytes even when the loader reports the right hash (the transport is never trusted)', async () => {
    const url = imageUrl(1)
    const { store, loader, a } = await withImage({ data: pngData(7) })
    loader.images.set(url, { data: pngData(7), bytes: 10, hash: sha256HexOfBytes(imageBytes(1)) } as { data: string; bytes: number })
    const report = await store.prefetch([a.item])
    expect(report.incomplete).toEqual([{ id: 'a', reason: 'hash_mismatch' }])
    expect(await store.getImage(url)).toBeNull()
  })

  it('rejects an answer that is not a base64 data address', async () => {
    for (const data of ['', 'https://evil.example.test/a.png', 'data:image/png;base64,@@@@', 'data:image/png,raw']) {
      const { store, a } = await withImage({ data })
      expect((await store.prefetch([a.item])).incomplete).toEqual([{ id: 'a', reason: 'hash_mismatch' }])
    }
  })

  it('evicts a cached image whose bytes changed in the storage, fetches it once more and shows the right one', async () => {
    const { store, loader, storage, make, a, url } = await withImage()
    await store.prefetch([a.item])
    await store.saveBundle(ANON_PARTITION, 'e1', bundle([a.item]))
    const index = JSON.parse((await storage.get('esp.inapp.' + sha256Hex('pk_test_1').slice(0, 12) + '.index')) as string)
    for (const k of index.resources) if ((await storage.get(k))?.startsWith('data:image')) await storage.set(k, pngData(99))

    const restarted = make()
    await restarted.init()
    const before = loader.started.length
    expect(await restarted.getImage(url)).toBe(pngData(1))
    expect(loader.started.length).toBe(before + 1)
    expect(await restarted.getImage(url)).toBe(pngData(1))
    expect(loader.started.length).toBe(before + 1)
  })

  it('refuses the image when the second fetch is wrong too, and caches nothing', async () => {
    const { store, loader, storage, make, a, url } = await withImage()
    await store.prefetch([a.item])
    const index = JSON.parse((await storage.get('esp.inapp.' + sha256Hex('pk_test_1').slice(0, 12) + '.index')) as string)
    for (const k of index.resources) if ((await storage.get(k))?.startsWith('data:image')) await storage.set(k, pngData(99))
    loader.images.set(url, { data: pngData(98), bytes: 10 })

    const restarted = make()
    await restarted.init()
    const before = loader.started.length
    expect(await restarted.getImage(url)).toBeNull()
    expect(loader.started.length).toBe(before + 1)
    expect(await restarted.isReady(a.item)).toBe(false)
  })

  it('says a campaign with a tampered cached image is not ready, without any request', async () => {
    const { store, loader, storage, make, a } = await withImage()
    await store.prefetch([a.item])
    const index = JSON.parse((await storage.get('esp.inapp.' + sha256Hex('pk_test_1').slice(0, 12) + '.index')) as string)
    for (const k of index.resources) if ((await storage.get(k))?.startsWith('data:image')) await storage.set(k, pngData(99))
    const restarted = make()
    await restarted.init()
    const before = loader.started.length
    expect(await restarted.isReady(a.item)).toBe(false)
    expect(loader.started.length).toBe(before)
  })
})

describe('sha256 of bytes and the data address', () => {
  it('hashes raw bytes like the standard vectors', () => {
    expect(sha256HexOfBytes([])).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')
    expect(sha256HexOfBytes([97, 98, 99])).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
    expect(sha256HexOfBytes(new Uint8Array(1000).fill(255))).toBe(sha256HexOfBytes(Array.from({ length: 1000 }, () => 255)))
    expect(sha256Hex('é')).toBe(sha256HexOfBytes([0xc3, 0xa9]))
  })

  it('decodes what base64Encode writes, and nothing else', () => {
    for (const bytes of [[], [1], [1, 2], [1, 2, 3], [255, 254, 253, 0]]) {
      expect(Array.from(dataUriBytes('data:image/png;base64,' + base64Encode(new Uint8Array(bytes))) as Uint8Array)).toEqual(bytes)
    }
    expect(dataUriBytes('data:image/png;base64,AA')).toBeNull()
    expect(dataUriBytes('data:image/png;base64,$$$$')).toBeNull()
    expect(dataUriBytes('data:text/plain,hi')).toBeNull()
    expect(dataUriBytes('https://x/a.png')).toBeNull()
  })
})
