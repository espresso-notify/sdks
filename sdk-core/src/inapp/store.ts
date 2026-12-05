import type { Ports } from '../ports'
import { sha256Hex, sha256HexOfBytes } from '../sha256'
import { StorageAdapter, createMemoryStorage, resilientStorage } from '../storage'
import { INAPP_PREFETCH_BUDGET_BYTES, INAPP_PREFETCH_CONCURRENCY } from './constants'
import { dataUriBytes } from './loader'
import type { Bundle, BundleItem, GrantItem, InAppDocument, Priority } from './types'

/**
 * How the host fetches the resources of a message. The web SDK reads them with `fetch` (and keeps images as `data:` URIs, the only form the
 * sandbox allows); React Native does the same. The core never touches the network for a resource by itself.
 */
export interface ResourceLoader {
  loadText(url: string): Promise<{ text: string; bytes: number }>
  /** The image as a `data:` URI. The core hashes those bytes itself and compares them with the hash in the file name; nothing the loader reports about the hash is read. */
  loadImage(url: string): Promise<{ data: string; bytes: number }>
}

export const ANON_PARTITION = 'anon'

export interface CachedBundle {
  etag: string | null
  bundle: Bundle
  savedAt: number
}

export interface PrefetchReport {
  /** Resources stored by this sync. */
  downloaded: number
  /** Bytes stored by this sync (never above the budget). */
  bytes: number
  /** Campaign ids whose resources are not all ready after this sync, with the cause. */
  incomplete: Array<{ id: string; reason: 'download_failed' | 'hash_mismatch' | 'hash_missing' | 'budget' }>
}

export interface InAppStoreOptions {
  ports: Ports
  loader: ResourceLoader
  /** The public key of the project; it only names the cache (hashed), so two projects never share a cache. */
  projectKey: string
  storage?: StorageAdapter
  concurrency?: number
  budgetBytes?: number
}

export interface InAppStore {
  /** Reads the index of the cache. Call once before anything else. */
  init(): Promise<void>
  /** The partition of a person: `anon` for none. The id is hashed, so no external id sits in a storage key. */
  partitionOf(externalId: string | null): string
  /** A storage adapter whose keys belong to `partition` and are erased with it (queued events, local state of the person). */
  scoped(partition: string): StorageAdapter
  /** The cached bundle of a partition with the documents whose hash does not match already discarded (IAM-12.4). */
  restore(partition: string): Promise<CachedBundle | null>
  /** Keeps the bundle, then drops every resource that no listed campaign or grant needs any more (IAM-12.4). */
  saveBundle(partition: string, etag: string | null, bundle: Bundle): Promise<void>
  /** Downloads the resources of `items` (already ordered by priority) within the limits. */
  prefetch(items: BundleItem[]): Promise<PrefetchReport>
  /** The document of an item when its text is cached and its hash matches `content_hash`; null otherwise. */
  getDocument(item: BundleItem): Promise<InAppDocument | null>
  getImage(url: string): Promise<string | null>
  /** Document and every image are in the cache (a control assignment has none and is always ready). */
  isReady(item: BundleItem): Promise<boolean>
  /** logout and identify(null): erases the bundle, the state, the grants and the queued events of that person; the anonymous cache stays. */
  eraseUser(externalId: string): Promise<void>
  /**
   * A change of project key or a switch of person: erases every person's partition but the one of `keepExternalId`, keeps the anonymous one.
   * It also finds what an earlier page or run left in the storage.
   */
  eraseUsers(keepExternalId?: string): Promise<void>
  /** Erases the whole cache of the project (forget the device). */
  eraseAll(): Promise<void>
}

const PRIORITY_RANK: Record<Priority, number> = { critical: 0, high: 1, normal: 2, low: 3 }

/** Orders items by priority, then by the newest published version first. */
export function sortByPriority<T extends { priority: Priority; version: number }>(items: T[]): T[] {
  return items.slice().sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || b.version - a.version)
}

export function bundleItems(bundle: Bundle): Array<BundleItem | GrantItem> {
  return [...bundle.campaigns, ...bundle.grants]
}

function resourceUrls(item: BundleItem): string[] {
  if (item.control) return []
  const urls: string[] = []
  if (item.content_url) urls.push(item.content_url)
  for (const url of item.asset_urls) if (url && !urls.includes(url)) urls.push(url)
  return urls
}

/** The sha256 a content-addressed URL carries in its file name (64 hex characters), or null: an image without one is never shown. */
function hashInUrl(url: string): string | null {
  const m = /\/([0-9a-f]{64})(?:\.[A-Za-z0-9]+)?(?:[?#].*)?$/.exec(url)
  return m ? m[1] : null
}

export function createInAppStore(opts: InAppStoreOptions): InAppStore {
  const storage = resilientStorage(opts.storage || createMemoryStorage())
  const ns = 'esp.inapp.' + sha256Hex(opts.projectKey).slice(0, 12)
  const indexKey = ns + '.index'
  const concurrency = opts.concurrency ?? INAPP_PREFETCH_CONCURRENCY
  const budget = opts.budgetBytes ?? INAPP_PREFETCH_BUDGET_BYTES

  interface Index {
    partitions: Record<string, string[]>
    resources: string[]
  }
  let index: Index = { partitions: {}, resources: [] }
  const memory = new Map<string, string>()
  const verified = new Map<string, { hash: string; doc: InAppDocument }>()
  // The images whose bytes were hashed against the name of their URL in this run: a cache read hashes once, not at every show.
  const verifiedImages = new Set<string>()

  const resourceKey = (url: string): string => ns + '.res.' + sha256Hex(url).slice(0, 24)
  const partitionKey = (partition: string, name: string): string => ns + '.p.' + partition + '.' + name

  async function saveIndex(): Promise<void> {
    await storage.set(indexKey, JSON.stringify(index))
  }

  async function read(key: string): Promise<string | null> {
    if (memory.has(key)) return memory.get(key) as string
    const value = await storage.get(key)
    if (value !== null) memory.set(key, value)
    return value
  }

  async function dropResource(url: string): Promise<void> {
    const key = resourceKey(url)
    memory.delete(key)
    verified.delete(url)
    verifiedImages.delete(url)
    await storage.remove(key)
    index.resources = index.resources.filter((k) => k !== key)
  }

  async function dropPartition(partition: string): Promise<void> {
    for (const key of index.partitions[partition] || []) {
      memory.delete(key)
      await storage.remove(key)
    }
    delete index.partitions[partition]
    await saveIndex()
  }

  async function putResource(url: string, value: string): Promise<void> {
    const key = resourceKey(url)
    memory.set(key, value)
    await storage.set(key, value)
    if (!index.resources.includes(key)) index.resources.push(key)
    await saveIndex()
  }

  const hasResource = (url: string): boolean => index.resources.includes(resourceKey(url))

  /** Whether the `data:` address holds exactly the bytes whose sha256 the file name of `url` carries. No name hash means no. */
  function imageMatchesName(url: string, data: string): 'ok' | 'hash_missing' | 'hash_mismatch' {
    const expected = hashInUrl(url)
    if (!expected) return 'hash_missing'
    const bytes = dataUriBytes(data)
    return bytes && sha256HexOfBytes(bytes) === expected ? 'ok' : 'hash_mismatch'
  }

  /** The cached image after its bytes were hashed again (IAM-12.4, like a document); a wrong one is evicted and null comes back. */
  async function verifiedImage(url: string): Promise<string | null> {
    if (!hasResource(url)) return null
    const data = await read(resourceKey(url))
    if (data === null) return null
    if (verifiedImages.has(url)) return data
    if (imageMatchesName(url, data) === 'ok') {
      verifiedImages.add(url)
      return data
    }
    await dropResource(url)
    await saveIndex()
    return null
  }

  async function getDocument(item: BundleItem): Promise<InAppDocument | null> {
    if (item.control || !item.content_url) return null
    const cached = verified.get(item.content_url)
    if (cached && cached.hash === item.content_hash) return cached.doc
    if (!hasResource(item.content_url)) return null
    const text = await read(resourceKey(item.content_url))
    if (text === null) return null
    if (sha256Hex(text) !== item.content_hash) {
      await dropResource(item.content_url)
      await saveIndex()
      return null
    }
    try {
      const doc = JSON.parse(text) as InAppDocument
      verified.set(item.content_url, { hash: item.content_hash, doc })
      return doc
    } catch {
      await dropResource(item.content_url)
      await saveIndex()
      return null
    }
  }

  async function isReady(item: BundleItem): Promise<boolean> {
    if (item.control) return true
    if (!item.content_url) return false
    if ((await getDocument(item)) === null) return false
    for (const url of item.asset_urls) if (url && (await verifiedImage(url)) === null) return false
    return true
  }

  const store: InAppStore = {
    async init() {
      const raw = await storage.get(indexKey)
      if (!raw) return
      try {
        // Added to what this run already holds: another page may have written since, and an erase must find everything.
        const parsed = JSON.parse(raw) as Partial<Index>
        for (const [partition, keys] of Object.entries(parsed.partitions || {})) index.partitions[partition] = Array.from(new Set([...(index.partitions[partition] || []), ...keys]))
        index.resources = Array.from(new Set([...index.resources, ...(parsed.resources || [])]))
      } catch {
        /* a damaged index names nothing */
      }
    },
    partitionOf: (externalId) => (externalId ? 'u' + sha256Hex(externalId).slice(0, 16) : ANON_PARTITION),
    scoped(partition) {
      const register = async (key: string): Promise<void> => {
        const list = index.partitions[partition] || (index.partitions[partition] = [])
        if (!list.includes(key)) {
          list.push(key)
          await saveIndex()
        }
      }
      return {
        async get(name) {
          return read(partitionKey(partition, name))
        },
        async set(name, value) {
          const key = partitionKey(partition, name)
          memory.set(key, value)
          await storage.set(key, value)
          await register(key)
        },
        async remove(name) {
          const key = partitionKey(partition, name)
          memory.delete(key)
          await storage.remove(key)
        },
      }
    },
    async restore(partition) {
      const raw = await read(partitionKey(partition, 'bundle'))
      if (!raw) return null
      let cached: CachedBundle
      try {
        cached = JSON.parse(raw) as CachedBundle
      } catch {
        return null
      }
      if (!cached || !cached.bundle || !Array.isArray(cached.bundle.campaigns)) return null
      for (const item of bundleItems(cached.bundle)) {
        if (item.control || !item.content_url || !hasResource(item.content_url)) continue
        await getDocument(item)
      }
      return cached
    },
    async saveBundle(partition, etag, bundle) {
      const scope = store.scoped(partition)
      const value: CachedBundle = { etag, bundle, savedAt: opts.ports.now() }
      await scope.set('bundle', JSON.stringify(value))
      // Resources are shared by every partition of the project: keep what any cached bundle still names.
      const wanted = new Set<string>()
      for (const item of bundleItems(bundle)) for (const url of resourceUrls(item)) wanted.add(resourceKey(url))
      for (const other of Object.keys(index.partitions)) {
        if (other === partition) continue
        const rawOther = await read(partitionKey(other, 'bundle'))
        if (!rawOther) continue
        try {
          const parsed = JSON.parse(rawOther) as CachedBundle
          for (const item of bundleItems(parsed.bundle)) for (const url of resourceUrls(item)) wanted.add(resourceKey(url))
        } catch {
          /* a damaged record names nothing */
        }
      }
      const before = index.resources.length
      for (const key of index.resources.slice()) {
        if (wanted.has(key)) continue
        memory.delete(key)
        await storage.remove(key)
        index.resources = index.resources.filter((k) => k !== key)
      }
      verified.clear()
      verifiedImages.clear()
      if (index.resources.length !== before) await saveIndex()
    },
    async prefetch(items) {
      interface Task {
        url: string
        kind: 'doc' | 'img'
        item: BundleItem
      }
      const tasks: Task[] = []
      const seen = new Set<string>()
      for (const item of items) {
        if (item.control) continue
        for (const url of resourceUrls(item)) {
          if (hasResource(url) || seen.has(url)) continue
          seen.add(url)
          tasks.push({ url, kind: url === item.content_url ? 'doc' : 'img', item })
        }
      }
      const report: PrefetchReport = { downloaded: 0, bytes: 0, incomplete: [] }
      const problems = new Map<string, 'download_failed' | 'hash_mismatch' | 'hash_missing' | 'budget'>()
      let cursor = 0
      async function worker(): Promise<void> {
        for (;;) {
          if (report.bytes >= budget) {
            // Nothing more starts; the rest waits for the next sync.
            while (cursor < tasks.length) problems.set(tasks[cursor++].item.id, 'budget')
            return
          }
          const task = tasks[cursor++]
          if (!task) return
          try {
            if (task.kind === 'doc') {
              const loaded = await opts.loader.loadText(task.url)
              if (sha256Hex(loaded.text) !== task.item.content_hash) {
                problems.set(task.item.id, 'hash_mismatch')
                continue
              }
              if (report.bytes + loaded.bytes > budget) {
                problems.set(task.item.id, 'budget')
                continue
              }
              report.bytes += loaded.bytes
              await putResource(task.url, loaded.text)
            } else {
              const loaded = await opts.loader.loadImage(task.url)
              const check = imageMatchesName(task.url, loaded.data)
              if (check !== 'ok') {
                problems.set(task.item.id, check)
                continue
              }
              if (report.bytes + loaded.bytes > budget) {
                problems.set(task.item.id, 'budget')
                continue
              }
              report.bytes += loaded.bytes
              await putResource(task.url, loaded.data)
              verifiedImages.add(task.url)
            }
            report.downloaded += 1
          } catch {
            problems.set(task.item.id, 'download_failed')
          }
        }
      }
      const workers: Array<Promise<void>> = []
      for (let i = 0; i < Math.min(concurrency, tasks.length); i++) workers.push(worker())
      await Promise.all(workers)
      for (const item of items) {
        if (problems.has(item.id) && !(await isReady(item))) report.incomplete.push({ id: item.id, reason: problems.get(item.id) as PrefetchReport['incomplete'][number]['reason'] })
      }
      return report
    },
    getDocument,
    async getImage(url) {
      if (!hasResource(url)) return null
      const cached = await verifiedImage(url)
      if (cached !== null) return cached
      // The cached bytes were not the ones the name promises: they are gone, and the image is fetched once more. A second wrong answer is refused.
      try {
        const loaded = await opts.loader.loadImage(url)
        if (imageMatchesName(url, loaded.data) !== 'ok') return null
        await putResource(url, loaded.data)
        verifiedImages.add(url)
        return loaded.data
      } catch {
        return null
      }
    },
    isReady,
    async eraseUser(externalId) {
      await dropPartition(store.partitionOf(externalId))
    },
    async eraseUsers(keepExternalId) {
      await store.init()
      const keep = keepExternalId ? store.partitionOf(keepExternalId) : ANON_PARTITION
      for (const partition of Object.keys(index.partitions)) if (partition !== ANON_PARTITION && partition !== keep) await dropPartition(partition)
    },
    async eraseAll() {
      for (const partition of Object.keys(index.partitions)) await dropPartition(partition)
      for (const key of index.resources.slice()) {
        memory.delete(key)
        await storage.remove(key)
      }
      index.resources = []
      verified.clear()
      verifiedImages.clear()
      // The index goes too: a wipe leaves no key of the cache behind, not even an empty list.
      await storage.remove(indexKey)
    },
  }
  return store
}
