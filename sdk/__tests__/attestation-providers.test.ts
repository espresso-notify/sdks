/**
 * native-parity-2026-12 T71 (NPA-19): the provider name the SDK sends on the attestation verify route is one the server
 * accepts, read from the shared list `attestation.providers` (the copy of sdk-parity/constants.json in this tree).
 *
 *  AP-1  The shared list is not empty and has no repeated name
 *  AP-2  ExpoAppAttestProvider answers with a name from the list
 *  AP-3  FirebaseAppCheckProvider answers with a name from the list
 */

jest.mock('expo-notifications', () => ({}), { virtual: true })

import { ExpoAppAttestProvider, FirebaseAppCheckProvider } from '../src/index'
import { strings } from './helpers/parityConstants'

const providers = strings('attestation.providers')

describe('attestation provider names are the shared list', () => {
  it('AP-1 the list has names and no repeats', () => {
    expect(providers.length).toBeGreaterThan(0)
    expect(new Set(providers).size).toBe(providers.length)
  })

  it('AP-2 ExpoAppAttestProvider sends a listed name', async () => {
    const p = new ExpoAppAttestProvider({
      nativeModule: { generateKeys: jest.fn().mockResolvedValue('KEY'), attestKeys: jest.fn().mockResolvedValue('ATT') },
    })
    const result = await p.attest('chal')
    expect(providers).toContain(result.provider)
  })

  it('AP-3 FirebaseAppCheckProvider sends a listed name', async () => {
    jest.resetModules()
    jest.doMock('react-native', () => ({ Platform: { OS: 'android', Version: 35 } }), { virtual: true })
    jest.doMock('@react-native-firebase/app-check', () => ({
      __esModule: true,
      default: () => ({ getToken: jest.fn().mockResolvedValue({ token: 'T' }) }),
    }), { virtual: true })
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Provider = require('../src/index').FirebaseAppCheckProvider as typeof FirebaseAppCheckProvider
    const result = await new Provider().attest('chal')
    expect(providers).toContain(result.provider)
  })
})
// feature: security.attestation
