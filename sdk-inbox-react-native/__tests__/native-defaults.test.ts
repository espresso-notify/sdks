// feature: inbox.ui
// Where the cache lives and what wakes the inbox: AsyncStorage when the app has it, memory when not, AppState for the foreground (INB-22.1).
import { AppState } from 'react-native'
import { asyncStorageAdapter, findAsyncStorage, nativeDefaults } from '../src'

describe('the cache storage', () => {
  afterEach(() => jest.resetModules())

  it('without AsyncStorage installed the package finds none and gives no storage, so the cache stays in memory', () => {
    expect(findAsyncStorage()).toBeNull()
    expect(nativeDefaults().storage).toBeUndefined()
  })

  it('with AsyncStorage installed the defaults carry an adapter over it', async () => {
    const data = new Map<string, string>()
    jest.doMock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: { getItem: async (k: string) => data.get(k) ?? null, setItem: async (k: string, v: string) => void data.set(k, v), removeItem: async (k: string) => void data.delete(k) } }), { virtual: true })
    const mod = require('../src/nativeDefaults') as typeof import('../src/nativeDefaults')
    const storage = mod.nativeDefaults().storage
    expect(storage).toBeDefined()
    await storage!.set('k', 'v')
    expect(data.get('k')).toBe('v')
    expect(await storage!.get('k')).toBe('v')
    await storage!.remove('k')
    expect(await storage!.get('k')).toBeNull()
  })

  it('a storage that throws never reaches the app: the adapter keeps working in memory', async () => {
    const broken = {
      getItem: async (): Promise<string | null> => {
        throw new Error('disk full')
      },
      setItem: async (): Promise<void> => {
        throw new Error('disk full')
      },
      removeItem: async (): Promise<void> => {
        throw new Error('disk full')
      },
    }
    const storage = asyncStorageAdapter(broken)
    await expect(storage.set('k', 'v')).resolves.toBeUndefined()
    await expect(storage.get('k')).resolves.toBe('v')
  })
})

describe('the foreground hints', () => {
  it('maps AppState to foreground and background and removes the listener on cleanup', () => {
    const remove = jest.fn()
    let listener: (state: string) => void = () => undefined
    const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, fn: (state: string) => void) => {
      listener = fn
      return { remove }
    }) as never)
    const seen: string[] = []
    const stop = nativeDefaults().lifecycle!({ foreground: () => seen.push('foreground'), background: () => seen.push('background'), online: () => seen.push('online') })
    listener('background')
    listener('active')
    listener('inactive')
    expect(seen).toEqual(['background', 'foreground', 'background'])
    stop()
    expect(remove).toHaveBeenCalledTimes(1)
    spy.mockRestore()
  })
})
