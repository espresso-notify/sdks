/**
 * @jest-environment node
 */
// feature: inbox.api
//
// The public surface of the `./hooks` entry (INB-20.1): it exports `useInbox`. Removing the export fails here.
jest.mock('../src/index', () => ({ PushClient: jest.fn(), resolvePushProvider: jest.fn(), describeMissingPushProvider: jest.fn() }))
jest.mock('expo-notifications', () => ({}), { virtual: true })
jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }), { virtual: true })

import { readFileSync } from 'fs'
import { join } from 'path'

it('exports useInbox from the hooks entry', () => {
  const hooks = require('../src/hooks')
  expect(typeof hooks.useInbox).toBe('function')
  expect(typeof hooks.usePushNotifications).toBe('function')
  expect(typeof hooks.useInApp).toBe('function')
})

it('the package maps ./hooks to the file that exports it', () => {
  const manifest = JSON.parse(readFileSync(join(__dirname, '..', 'package.json'), 'utf8'))
  expect(manifest.exports['./hooks']).toEqual({ types: './dist/hooks.d.ts', default: './dist/hooks.js' })
  expect(readFileSync(join(__dirname, '..', 'src', 'hooks.ts'), 'utf8')).toMatch(/export \{ useInbox \} from '\.\/inbox-hook'/)
})
