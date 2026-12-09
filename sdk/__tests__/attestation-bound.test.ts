/**
 * @jest-environment jsdom
 *
 * SAR-07 (security-audit-fixes-run2-2026-11, T74): the App Attest proof is bound to the device and its signing key.
 * `Devices.attest()` hands the provider the challenge, the device id and the kid of the signing key, one per line,
 * and the provider gives Apple the base64 of the SHA-256 of that text as the client data hash. The kid is the
 * lowercase hex SHA-256 of the SPKI DER bytes of the key, empty when the device has no such key. The fixture is the
 * one the Go backend and the iOS SDK read, so the three compute the same hash.
 */

import { createHash } from 'crypto'

const fixture = require('./fixtures/attest_bound_nonce.json') as {
  challenge: string
  device_id: string
  signing_public_key: string
  cases: Array<{ name: string; kid: string; client_data_hash: string }>
}

// A fresh module per test, so the SDK reads Platform.OS === 'ios' at load, as in app-attest-static.test.ts.
function freshSdk() {
  jest.resetModules()
  jest.doMock('expo-notifications', () => ({}), { virtual: true })
  jest.doMock('react-native', () => ({ Platform: { OS: 'ios', Version: '27.0' } }), { virtual: true })
  jest.doMock('react-native-ios-appattest', () => { throw new Error('not installed') }, { virtual: true })
  return require('../src/index')
}

async function attestOnce(opts: { signingKey: string | 'none'; challenge?: string }) {
  const sdk = freshSdk()
  const native = {
    generateKeys: jest.fn().mockResolvedValue('KEY_ID'),
    attestKeys: jest.fn().mockResolvedValue('CBOR_ATTESTATION'),
  }
  const store = new sdk.MemoryKeyStore()
  await store.setItem('espresso.deviceId', fixture.device_id)
  const signer = {
    generate: opts.signingKey === 'none' ? jest.fn().mockRejectedValue(new Error('no key')) : jest.fn().mockResolvedValue(opts.signingKey),
    sign: jest.fn().mockResolvedValue('SIG'),
    getPublicKey: jest.fn().mockResolvedValue(opts.signingKey),
    isSupported: jest.fn().mockResolvedValue(true),
  }
  const challenge = opts.challenge ?? fixture.challenge
  const calls: Array<{ path: string; body: any }> = []
  const transport = {
    request: jest.fn(async (path: string, options: RequestInit = {}) => {
      calls.push({ path, body: options.body ? JSON.parse(options.body as string) : undefined })
      return path.startsWith('/v1/attest/challenge') ? { challenge, expires_in_seconds: 300 } : { attested: true, environment: 'production' }
    }),
  }
  const client = new sdk.PushClient({
    projectId: 'pk_live_test',
    transport,
    enableSigning: true,
    enableAttestation: true,
    platform: 'ios',
    _keyStore: store,
    _signer: signer,
    _attestationProvider: new sdk.ExpoAppAttestProvider({ nativeModule: native }),
  })
  const result = await client.devices.attest()
  return { result, native, calls }
}

const sha256Base64 = (text: string) => createHash('sha256').update(text, 'utf8').digest('base64')

describe('Devices.attest binds the App Attest proof to the device and its signing key', () => {
  it('gives App Attest the hash of the challenge, the device id and the kid of the key (the hash of the cross-SDK fixture)', async () => {
    const ecdsa = fixture.cases.find((c) => c.name === 'ecdsa_p256')!
    // the kid of the fixture is the definition, computed here from the DER bytes of the fixture key
    const kid = createHash('sha256').update(Buffer.from(fixture.signing_public_key, 'base64')).digest('hex')
    expect(kid).toBe(ecdsa.kid)

    const { result, native, calls } = await attestOnce({ signingKey: fixture.signing_public_key })

    expect(result).toEqual({ attested: true, environment: 'production' })
    expect(native.attestKeys).toHaveBeenCalledTimes(1)
    expect(native.attestKeys).toHaveBeenCalledWith('KEY_ID', ecdsa.client_data_hash)
    expect(native.attestKeys).toHaveBeenCalledWith('KEY_ID', sha256Base64(`${fixture.challenge}\n${fixture.device_id}\n${kid}`))
    // the body of verify still carries the challenge itself, not the bound text
    const verify = calls.find((c) => c.path === '/v1/attest/verify')!
    expect(verify.body.challenge).toBe(fixture.challenge)
    expect(verify.body.device_id).toBe(fixture.device_id)
    expect(verify.body.provider).toBe('apple-appattest')
  })

  it('leaves the kid empty when the device has no signing key to name (the hmac case of the fixture)', async () => {
    const hmac = fixture.cases.find((c) => c.name === 'hmac')!

    const { native } = await attestOnce({ signingKey: 'none' })

    expect(hmac.kid).toBe('')
    expect(native.attestKeys).toHaveBeenCalledWith('KEY_ID', hmac.client_data_hash)
    expect(native.attestKeys).toHaveBeenCalledWith('KEY_ID', sha256Base64(`${fixture.challenge}\n${fixture.device_id}\n`))
  })

  it('binds another challenge to the same device and key to another hash', async () => {
    const other = 'another-challenge-0123456789abcdefghijklmnopq'
    const a = await attestOnce({ signingKey: fixture.signing_public_key })
    const b = await attestOnce({ signingKey: fixture.signing_public_key, challenge: other })

    const hashA = a.native.attestKeys.mock.calls[0][1]
    const hashB = b.native.attestKeys.mock.calls[0][1]
    expect(hashB).toBe(sha256Base64(`${other}\n${fixture.device_id}\n${fixture.cases[0].kid}`))
    expect(hashB).not.toBe(hashA)
  })
})

// feature: security.attestation
