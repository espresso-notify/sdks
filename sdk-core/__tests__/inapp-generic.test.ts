// feature: inapp.messages
import { createHash } from 'crypto'
import { DropBatch, createBatchQueue } from '../src/batch-queue'
import { createEmitter } from '../src/events'
import { backoffDelayMs } from '../src/backoff'
import { createSession, SessionEvents } from '../src/session'
import { sha256Hex } from '../src/sha256'
import { createMemoryStorage, createStorageAdapter, resilientStorage } from '../src/storage'
import { FakeClock, flushPromises } from './helpers/fakes'

describe('sha256Hex (the content hash of a document)', () => {
  it.each(['', 'abc', '{"a":1}', 'ação ✓ 😀', 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64), 'x'.repeat(1000)])('matches the platform digest for %j', (text) => {
    expect(sha256Hex(text)).toBe(createHash('sha256').update(text, 'utf8').digest('hex'))
  })
})

describe('backoff', () => {
  it('doubles from 2 s to the 5 minute cap and takes off at most 25%', () => {
    const zero = { random: () => 0 }
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 40].map((n) => backoffDelayMs(n, zero))).toEqual([2000, 4000, 8000, 16000, 32000, 64000, 128000, 256000, 300000, 300000, 300000])
    expect(backoffDelayMs(9, { random: () => 0.999 })).toBeGreaterThanOrEqual(225_000)
    expect(backoffDelayMs(9, { random: () => 0.999 })).toBeLessThan(300_000)
  })
})

describe('storage by injection (INB-19.5, INB-19.6)', () => {
  it('works over a sync Storage-like and an async one', async () => {
    const map = new Map<string, string>()
    const sync = createStorageAdapter({ getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k) })
    await sync.set('a', '1')
    expect(await sync.get('a')).toBe('1')
    await sync.remove('a')
    expect(await sync.get('a')).toBeNull()
    const asyncMap = new Map<string, string>()
    const asy = createStorageAdapter({ getItem: async (k) => asyncMap.get(k) ?? null, setItem: async (k, v) => void asyncMap.set(k, v), removeItem: async (k) => void asyncMap.delete(k) })
    await asy.set('b', '2')
    expect(await asy.get('b')).toBe('2')
  })

  it('keeps working in memory when the storage throws and never throws to the app', async () => {
    const broken = resilientStorage({
      get: async () => {
        throw new Error('quota')
      },
      set: async () => {
        throw new Error('quota')
      },
      remove: async () => {
        throw new Error('quota')
      },
    })
    await expect(broken.set('k', 'v')).resolves.toBeUndefined()
    expect(await broken.get('k')).toBe('v')
    await expect(broken.remove('k')).resolves.toBeUndefined()
    expect(await broken.get('k')).toBeNull()
  })
})

describe('emitter (IAM-17.5)', () => {
  it('catches a listener that throws and runs the others', () => {
    const errors: unknown[] = []
    const e = createEmitter<{ a: number }>((_n, err) => errors.push(err))
    const seen: number[] = []
    e.on('a', () => {
      throw new Error('boom')
    })
    const off = e.on('a', (n) => seen.push(n))
    e.emit('a', 1)
    off()
    e.emit('a', 2)
    expect(seen).toEqual([1])
    expect(errors).toHaveLength(2)
  })
})

describe('batch queue (IAM-11, IAM-12.3, INB-19.2)', () => {
  type Item = { id: string }
  const item = (n: number): Item => ({ id: `id-${n}` })
  function make(clock: FakeClock, send: (items: Item[]) => Promise<void>, storage = createMemoryStorage()) {
    return createBatchQueue<Item>({ ports: clock.ports(), storage, storageKey: 'q', maxBatch: 100, flushSize: 20, flushMs: 30_000, maxQueue: 500, send })
  }

  it('sends at 20 items, or after 30 s, and never twice the same id', async () => {
    const clock = new FakeClock()
    const batches: Item[][] = []
    const q = make(clock, async (b) => void batches.push(b))
    for (let i = 0; i < 19; i++) await q.add(item(i))
    await q.add(item(3))
    expect(batches).toHaveLength(0)
    expect(q.size()).toBe(19)
    await clock.advance(30_000)
    expect(batches).toHaveLength(1)
    expect(batches[0]).toHaveLength(19)
    expect(q.size()).toBe(0)
    for (let i = 100; i < 120; i++) await q.add(item(i))
    await flushPromises()
    expect(batches).toHaveLength(2)
  })

  it('cuts a batch at 100 and the 101st opens another (IAM-12.3)', async () => {
    const clock = new FakeClock()
    const batches: Item[][] = []
    let fail = true
    const q = make(clock, async (b) => {
      if (fail) throw new Error('offline')
      batches.push(b)
    })
    for (let i = 0; i < 101; i++) await q.add(item(i))
    await flushPromises()
    fail = false
    await q.nudge()
    expect(batches.map((b) => b.length)).toEqual([100, 1])
    expect(q.size()).toBe(0)
  })

  it('retries with the same ids and backoff after a failure', async () => {
    const clock = new FakeClock()
    const seen: string[][] = []
    let fail = 2
    const q = make(clock, async (b) => {
      seen.push(b.map((x) => x.id))
      if (fail-- > 0) throw new Error('503')
    })
    for (let i = 0; i < 20; i++) await q.add(item(i))
    await flushPromises()
    expect(seen).toHaveLength(1)
    await clock.advance(2_000)
    expect(seen).toHaveLength(2)
    await clock.advance(4_000)
    expect(seen).toHaveLength(3)
    expect(seen[0]).toEqual(seen[1])
    expect(seen[1]).toEqual(seen[2])
    expect(q.size()).toBe(0)
  })

  it('drops a batch the server refused for good and keeps sending the rest', async () => {
    const clock = new FakeClock()
    const dropped: string[][] = []
    const sent: string[][] = []
    const q = createBatchQueue<Item>({
      ports: clock.ports(),
      storageKey: 'q',
      maxBatch: 2,
      flushSize: 4,
      flushMs: 30_000,
      maxQueue: 500,
      send: async (b) => {
        if (b[0].id === 'id-0') throw new DropBatch()
        sent.push(b.map((x) => x.id))
      },
      onDropped: (b) => dropped.push(b.map((x) => x.id)),
    })
    for (let i = 0; i < 4; i++) await q.add(item(i))
    await flushPromises()
    expect(dropped).toEqual([['id-0', 'id-1']])
    expect(sent).toEqual([['id-2', 'id-3']])
    expect(q.size()).toBe(0)
  })

  it('survives a restart through the storage adapter', async () => {
    const clock = new FakeClock()
    const storage = createMemoryStorage()
    const q1 = make(clock, async () => {
      throw new Error('offline')
    }, storage)
    await q1.add(item(1))
    await q1.add(item(2))
    q1.stop()
    const sent: string[][] = []
    const q2 = make(clock, async (b) => void sent.push(b.map((x) => x.id)), storage)
    await q2.load()
    expect(q2.pending().map((x) => x.id)).toEqual(['id-1', 'id-2'])
    await q2.flush()
    expect(sent).toEqual([['id-1', 'id-2']])
    expect(await storage.get('q')).toBe('[]')
  })

  it('keeps at most maxQueue items, dropping the oldest', async () => {
    const clock = new FakeClock()
    const over: string[][] = []
    const q = createBatchQueue<Item>({ ports: clock.ports(), storageKey: 'q', maxBatch: 100, flushSize: 1000, flushMs: 30_000, maxQueue: 3, send: async () => { throw new Error('x') }, onDropped: (b, why) => over.push([why, ...b.map((x) => x.id)]) })
    for (let i = 0; i < 5; i++) await q.add(item(i))
    expect(q.pending().map((x) => x.id)).toEqual(['id-2', 'id-3', 'id-4'])
    expect(over).toEqual([['overflow', 'id-0'], ['overflow', 'id-1']])
  })

  it('clear empties memory and storage', async () => {
    const clock = new FakeClock()
    const storage = createMemoryStorage()
    const q = make(clock, async () => { throw new Error('x') }, storage)
    await q.add(item(1))
    await q.clear()
    expect(q.size()).toBe(0)
    expect(await storage.get('q')).toBeNull()
  })
})

describe('session (IAM-06.6)', () => {
  function setup(rule: Parameters<typeof createSession>[0]['rule']) {
    const clock = new FakeClock()
    let handlers!: { foreground(): void; background(): void; online(): void }
    const log: string[] = []
    const session = createSession({ ports: clock.ports(), rule, lifecycle: (h) => { handlers = h; return () => undefined } })
    const types: Array<keyof SessionEvents> = ['sessionStart', 'sessionEnd', 'foreground', 'background', 'online']
    for (const t of types) session.events.on(t, () => log.push(t))
    session.start()
    return { clock, session, handlers: () => handlers, log }
  }

  it('app: a new session after 30 s out of focus, the same one before', async () => {
    const { clock, session, handlers, log } = setup({ kind: 'app', outOfFocusMs: 30_000 })
    const first = session.id()
    handlers().background()
    await clock.advance(29_999)
    handlers().foreground()
    expect(session.id()).toBe(first)
    handlers().background()
    await clock.advance(30_000)
    handlers().foreground()
    expect(session.id()).not.toBe(first)
    expect(log.filter((l) => l === 'sessionStart')).toHaveLength(2)
    expect(log.filter((l) => l === 'sessionEnd')).toHaveLength(1)
  })

  it('web: a new session after 30 minutes without activity', async () => {
    const { clock, session } = setup({ kind: 'web', inactivityMs: 30 * 60_000 })
    const first = session.id()
    await clock.advance(29 * 60_000)
    session.activity()
    await clock.advance(29 * 60_000)
    session.activity()
    expect(session.id()).toBe(first)
    await clock.advance(30 * 60_000)
    session.activity()
    expect(session.id()).not.toBe(first)
  })

  it('tells foreground, background and online to the listeners and restarts on demand', () => {
    const { session, handlers, log } = setup({ kind: 'app', outOfFocusMs: 30_000 })
    handlers().background()
    handlers().foreground()
    handlers().online()
    expect(log).toEqual(expect.arrayContaining(['background', 'foreground', 'online']))
    const before = session.id()
    session.restart()
    expect(session.id()).not.toBe(before)
    expect(session.isForeground()).toBe(true)
  })
})
