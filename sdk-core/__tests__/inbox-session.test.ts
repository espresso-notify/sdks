// The session bound to the user and the generic queue the inbox shares with the in-app engine (INB-17.11, INB-18.6, INB-19.2).
import * as fs from 'fs'
import * as path from 'path'
import { createSession, LifecycleHandlers } from '../src/session'
import { bindSessionToUser, createUserBinding } from '../src/session-user'
import { SRC, withoutComments } from './helpers/source'
import { FakeClock } from './helpers/fakes'

function host() {
  const clock = new FakeClock()
  let handlers: LifecycleHandlers | null = null
  let subscriptions = 0
  let unsubscriptions = 0
  const lifecycle = (h: LifecycleHandlers) => {
    handlers = h
    subscriptions += 1
    return () => {
      handlers = null
      unsubscriptions += 1
    }
  }
  const session = createSession({ ports: clock.ports(), rule: { kind: 'web', inactivityMs: 30 * 60_000 }, lifecycle })
  const binding = createUserBinding()
  const log: string[] = []
  session.events.on('foreground', () => log.push('foreground'))
  session.events.on('background', () => log.push('background'))
  session.events.on('online', () => log.push('online'))
  bindSessionToUser(binding, session)
  return { clock, session, binding, log, fire: () => handlers, counts: () => ({ subscriptions, unsubscriptions }) }
}

describe('the binding to the user (INB-19.4)', () => {
  it('tells the new and the previous user on a change and nobody on the same user', () => {
    const binding = createUserBinding()
    const seen: Array<[string | null, string | null]> = []
    binding.onChange((next, previous) => seen.push([next, previous]))
    expect(binding.set('ana')).toBe(true)
    expect(binding.set('ana')).toBe(false)
    expect(binding.set('bia')).toBe(true)
    expect(binding.set(null)).toBe(true)
    expect(seen).toEqual([['ana', null], ['bia', 'ana'], [null, 'bia']])
    expect(binding.current()).toBeNull()
  })

  it('a listener that was removed hears nothing', () => {
    const binding = createUserBinding()
    const seen: string[] = []
    const off = binding.onChange((next) => void seen.push(String(next)))
    off()
    binding.set('ana')
    expect(seen).toEqual([])
  })
})

describe('the session follows the hooks of the host and stops with the user (INB-18.6)', () => {
  it('runs no hook before a user is bound', () => {
    const { counts, fire, session } = host()
    expect(counts().subscriptions).toBe(0)
    expect(fire()).toBeNull()
    expect(session.id()).toBeNull()
  })

  it('passes foreground, background and network from the injected hooks to the listeners', () => {
    const { binding, fire, log, session } = host()
    binding.set('ana')
    expect(session.id()).not.toBeNull()
    fire()!.background()
    expect(session.isForeground()).toBe(false)
    fire()!.online()
    fire()!.foreground()
    expect(session.isForeground()).toBe(true)
    expect(log).toEqual(['background', 'online', 'foreground'])
  })

  it('setUser(null) removes every hook and ends the session', () => {
    const { binding, counts, fire, session } = host()
    binding.set('ana')
    binding.set(null)
    expect(counts()).toEqual({ subscriptions: 1, unsubscriptions: 1 })
    expect(fire()).toBeNull()
    expect(session.id()).toBeNull()
  })

  it('another user gets the hooks of a fresh session, with the old ones removed first', () => {
    const { binding, counts, session } = host()
    binding.set('ana')
    const first = session.id()
    binding.set('bia')
    expect(counts()).toEqual({ subscriptions: 2, unsubscriptions: 1 })
    expect(session.id()).not.toBe(first)
    expect(session.id()).not.toBeNull()
  })
})

describe('the generic modules carry no type of the inbox (INB-17.9)', () => {
  it.each(['batch-queue.ts', 'session.ts'])('%s names nothing of the inbox in its code', (file) => {
    expect(withoutComments(fs.readFileSync(path.join(SRC, file), 'utf8'))).not.toMatch(/inbox/i)
  })
})
