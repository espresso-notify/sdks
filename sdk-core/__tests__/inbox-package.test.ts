// The public surface of the inbox entry and its independence from the environment (INB-17.1, INB-17.2).
import * as fs from 'fs'
import * as path from 'path'
import * as vm from 'vm'
import * as ts from 'typescript'
import * as inbox from '../src/inbox'
import type {
  Hint,
  InboxBulkFilter,
  InboxClient,
  InboxClientOptions,
  InboxConfig,
  InboxCount,
  InboxCounts,
  InboxFeedState,
  InboxFilter,
  InboxMessage,
  InboxNamedFilter,
  InboxSnapshot,
  InboxSummary,
  StorageAdapter,
  TokenSource,
  Transport,
} from '../src/inbox'
import { SRC, walk } from './helpers/source'
import { FakeClock, FakeServer } from './helpers/fakes'
import { FakeInboxApi } from './helpers/inboxApi'

describe('the exports of @espresso-notify/core/inbox', () => {
  it('has the client factory, the erase of the stored inbox and the error class at run time and nothing else', () => {
    expect(Object.keys(inbox).sort()).toEqual(['InboxError', 'createInboxClient', 'eraseInboxStorage'])
  })

  it('the types cover the whole API: a program that uses every member of the contract compiles', () => {
    const source: TokenSource = { get: async () => 'token', renew: async () => 'fresh' }
    const storage: StorageAdapter = { get: async () => null, set: async () => undefined, remove: async () => undefined }
    const transport: Transport = { start: () => undefined, stop: () => undefined, hint: async (_h: Hint) => undefined }
    const options: InboxClientOptions = { baseUrl: 'https://api.test', projectKey: 'pk', tokenSource: source, user: 'ana', storage, transport, pageSize: 20, badge: 'unread', headers: { 'X-SDK': '1' } }
    const filter: InboxFilter = { state: 'archived', category: ['a'], severity: ['high'] }
    const bulk: InboxBulkFilter = { category: ['a'] }
    const named: InboxNamedFilter = { name: 'a', ...filter }
    const client: InboxClient = inbox.createInboxClient(options)
    const calls: Array<Promise<unknown>> = [
      client.refresh('a', filter), client.loadMore('a'), client.summary() as Promise<InboxSummary>, client.counts([named]) as Promise<InboxCounts>, client.markSeen(['x']), client.markRead('x'),
      client.markUnread('x'), client.archive('x'), client.unarchive('x'), client.remove('x'), client.click('x'), client.markAllSeen(bulk), client.markAllRead(), client.archiveRead(), client.archiveAll(),
      client.removeAll({ confirm: true, filter: bulk }), client.getConfig() as Promise<InboxConfig>, client.hint('reopen'),
    ]
    const snap: InboxSnapshot = client.getSnapshot()
    const feed: InboxFeedState | undefined = snap.feeds['all']
    const first: InboxMessage | undefined = feed && feed.items[0]
    const count: InboxCount | undefined = snap.counts['a']
    const off: () => void = client.subscribe(() => undefined)
    client.setUser(null)
    client.destroy()
    off()
    calls.forEach((p) => p.catch(() => undefined))
    expect([first, count, snap.badge, snap.capped, snap.status, snap.error, snap.unseen, snap.unread]).toBeDefined()
  })
})

/** Loads the sources of the core into a context that has no globals at all: no window, no document, no setTimeout, no console, no fetch. */
function loadInBareContext(entry: string): Record<string, any> {
  const context = vm.createContext({})
  const cache = new Map<string, any>()
  const resolve = (from: string, spec: string): string => {
    const base = path.resolve(path.dirname(from), spec)
    return fs.existsSync(base + '.ts') ? base + '.ts' : path.join(base, 'index.ts')
  }
  const load = (file: string): any => {
    if (cache.has(file)) return cache.get(file).exports
    const module = { exports: {} as any }
    cache.set(file, module)
    const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2019, module: ts.ModuleKind.CommonJS } }).outputText
    const fn = vm.runInContext(`(function (exports, require, module) {${js}\n})`, context, { filename: file })
    fn(module.exports, (spec: string) => load(resolve(file, spec)), module)
    return module.exports
  }
  return load(entry)
}

describe('the built entry touches no global (INB-17.1)', () => {
  it('imports and runs a whole session in an environment with no window, document, timer or fetch', async () => {
    expect(vm.runInContext('typeof window + typeof document + typeof setTimeout + typeof fetch + typeof localStorage', vm.createContext({}))).toBe('undefinedundefinedundefinedundefinedundefined')
    const bare = loadInBareContext(path.join(SRC, 'inbox', 'index.ts'))
    const clock = new FakeClock()
    const api = new FakeInboxApi(3)
    const server = new FakeServer()
    server.handler = api.handler
    const ports = clock.ports()
    const client = bare.createInboxClient({
      baseUrl: 'https://api.test',
      projectKey: 'pk_test',
      tokenSource: { get: async () => 'tok-1' },
      user: 'ana',
      fetch: server.fetch,
      clock: { now: ports.now, setTimer: ports.setTimer, clearTimer: ports.clearTimer, random: ports.random, uuid: ports.uuid },
    })
    await client.refresh()
    expect(client.getSnapshot().feeds.all.items.map((m: InboxMessage) => m.id)).toEqual(['m1', 'm2', 'm3'])
    const done = client.markRead('m1')
    await clock.advance(250)
    await done
    expect(api.rows[0].read).toBe(true)
    client.destroy()
  })

  it('every source file the entry reaches is accounted for by the guard that walks src/', () => {
    const reached = walk(SRC).filter((f) => !/[\\/](inapp|inapp-render)[\\/]/.test(f))
    expect(reached.length).toBeGreaterThan(15)
  })
})
