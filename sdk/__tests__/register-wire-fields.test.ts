/**
 * @jest-environment node
 *
 * feature: registration.sdk-marker
 * feature: registration.device-id
 * feature: metadata.language
 * feature: metadata.override-locale
 *
 * sdk-parity T62 (PAR-78, PAR-80): the register body of the React Native SDK always names the SDK (`sdk`), carries a
 * `device_id` (the install id kept as `espresso.deviceId`, unless the app passes its own) and the device language as
 * `metadata.locale`, with request signing on and off. i18n-11-languages T48 (I18N-50): the top-level `language` is the
 * explicit choice of the app (`setLanguage`) and never the language of the device; the contract test is in
 * sdk-locale-contract.test.ts.
 */

// A module, not a script: two test files that declare the same names in the global scope collide (TS2451).
export {};

const ABSENT = () => {
  throw new Error('not found');
};

const mockFetch = jest.fn();

/** One storage behind every wrapper, as production has (`backing` names it). */
function storage() {
  const map = new Map<string, string>();
  return {
    map,
    store: {
      backing: map,
      async getItem(k: string) { return map.get(k) ?? null; },
      async setItem(k: string, v: string) { map.set(k, v); },
    },
  };
}

const signer = () => ({
  generate: jest.fn().mockResolvedValue('SPKI=='),
  sign: jest.fn().mockResolvedValue('SIG=='),
  getPublicKey: jest.fn().mockResolvedValue('SPKI=='),
  isSupported: jest.fn().mockResolvedValue(true),
});

function boot(opts: { localization?: unknown; signing?: boolean }) {
  jest.resetModules();
  jest.doMock('expo-notifications', () => ({}), { virtual: true });
  jest.doMock('expo-device', ABSENT, { virtual: true });
  jest.doMock('expo-application', ABSENT, { virtual: true });
  jest.doMock('expo-localization', opts.localization === undefined ? ABSENT : () => opts.localization, { virtual: true });
  mockFetch.mockReset();
  mockFetch.mockResolvedValue({ ok: true, text: () => Promise.resolve(JSON.stringify({ success: true })) });
  (globalThis as any).fetch = mockFetch;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { PushClient } = require('../src/index');
  const kv = storage();
  const client = new PushClient({
    projectId: 'pk_live_test-key',
    autoTrack: false,
    _queueStore: kv.store,
    ...(opts.signing ? { enableSigning: true, _keyStore: kv.store, _signer: signer() } : {}),
  });
  return { client, kv };
}

const registerCall = () => mockFetch.mock.calls.find(([u]: [string]) => u.includes('/v1/devices/register'))!;
const registerBody = () => JSON.parse(registerCall()[1].body);
const PT = { getLocales: () => [{ languageTag: 'pt-BR' }, { languageTag: 'en-US' }], getCalendars: () => [{ timeZone: 'America/Sao_Paulo' }] };

describe('register wire fields (PAR-78, PAR-80)', () => {
  it('without an app deviceId and without signing: sdk marker, the stored install id and the device language as metadata.locale only', async () => {
    const { client, kv } = boot({ localization: PT });
    await client.devices.register({ pushToken: 'tok', platform: 'ios' });
    const body = registerBody();
    const stored = kv.map.get('espresso.deviceId');
    expect(stored).toMatch(/^[0-9a-f]{32}$/);
    expect(body.sdk).toBe('react-native');
    expect(body.device_id).toBe(stored);
    expect(body).not.toHaveProperty('language');
    expect(body.metadata.locale).toBe('pt-BR');
  });

  it('a second register sends the same install id (it is created once)', async () => {
    const { client } = boot({ localization: PT });
    await client.devices.register({ pushToken: 'tok', platform: 'ios' });
    await client.devices.register({ pushToken: 'tok', platform: 'ios' });
    const ids = mockFetch.mock.calls.filter(([u]: [string]) => u.includes('/v1/devices/register')).map(([, o]: any) => JSON.parse(o.body).device_id);
    expect(ids).toHaveLength(2);
    expect(ids[0]).toBe(ids[1]);
  });

  it('with an app deviceId and without signing: the app value is sent, the marker and the device language still are', async () => {
    const { client } = boot({ localization: PT });
    await client.devices.register({ pushToken: 'tok', platform: 'android', deviceId: 'app-chosen-id' });
    const body = registerBody();
    expect(body.device_id).toBe('app-chosen-id');
    expect(body.sdk).toBe('react-native');
    expect(body).not.toHaveProperty('language');
    expect(body.metadata.locale).toBe('pt-BR');
  });

  it('with signing on: the install id is the signing id and the marker and the device language are sent', async () => {
    const { client, kv } = boot({ localization: PT, signing: true });
    await client.devices.register({ pushToken: 'tok', platform: 'ios' });
    const [, init] = registerCall();
    const body = JSON.parse(init.body);
    const stored = kv.map.get('espresso.deviceId');
    expect(body.device_id).toBe(stored);
    expect(init.headers['X-KM-Device-Id']).toBe(stored);
    expect(body.sdk).toBe('react-native');
    expect(body).not.toHaveProperty('language');
    expect(body.metadata.locale).toBe('pt-BR');
  });

  it('with signing on and an app deviceId: the signing id wins, as before', async () => {
    const { client, kv } = boot({ localization: PT, signing: true });
    await client.devices.register({ pushToken: 'tok', platform: 'ios', deviceId: 'app-chosen-id' });
    expect(registerBody().device_id).toBe(kv.map.get('espresso.deviceId'));
  });

  it('a device without a readable language sends neither language nor metadata.locale', async () => {
    const { client } = boot({});
    await client.devices.register({ pushToken: 'tok', platform: 'ios' });
    const body = registerBody();
    expect(body).not.toHaveProperty('language');
    expect(body.metadata?.locale).toBeUndefined();
  });

  it('a metadata.locale the app sets travels as it is and is not the explicit language', async () => {
    const { client } = boot({ localization: PT });
    await client.devices.register({ pushToken: 'tok', platform: 'ios', metadata: { locale: 'es-MX' } });
    const body = registerBody();
    expect(body).not.toHaveProperty('language');
    expect(body.metadata.locale).toBe('es-MX');
  });
});

describe('setLanguage: the explicit language of the app (I18N-50)', () => {
  const registers = () => mockFetch.mock.calls.filter(([u]: [string]) => u.includes('/v1/devices/register')).map(([, o]: any) => JSON.parse(o.body));

  it('a choice made before the register goes in the top-level language, and the device language stays in metadata.locale', async () => {
    const { client } = boot({ localization: PT });
    await client.devices.setLanguage('es-MX');
    await client.devices.register({ pushToken: 'tok', platform: 'ios' });
    const body = registerBody();
    expect(body.language).toBe('es-MX');
    expect(body.metadata.locale).toBe('pt-BR');
  });

  it('before any register it makes no request: the choice waits for the register', async () => {
    const { client } = boot({ localization: PT });
    await client.devices.setLanguage('es');
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('after a register it sends the new choice at once, and only when the choice changes', async () => {
    const { client } = boot({ localization: PT });
    await client.devices.register({ pushToken: 'tok', platform: 'ios' });
    expect(registers()).toHaveLength(1);
    expect(registers()[0]).not.toHaveProperty('language');

    await client.devices.setLanguage('en');
    expect(registers()).toHaveLength(2);
    expect(registers()[1].language).toBe('en');
    expect(registers()[1].pushToken).toBe('tok');
    expect(registers()[1].metadata.locale).toBe('pt-BR');

    await client.devices.setLanguage('en');
    expect(registers()).toHaveLength(2);
  });

  it('keeps sending the choice on the next registers, and forgets it with null', async () => {
    const { client } = boot({ localization: PT });
    await client.devices.setLanguage('fr');
    await client.devices.register({ pushToken: 'tok', platform: 'ios' });
    await client.devices.register({ pushToken: 'tok', platform: 'ios' });
    expect(registers().map((b: any) => b.language)).toEqual(['fr', 'fr']);

    await client.devices.setLanguage(null);
    expect(registers()).toHaveLength(2);
    await client.devices.register({ pushToken: 'tok', platform: 'ios' });
    expect(registers()[2]).not.toHaveProperty('language');
  });

  it('writes the tag in its BCP-47 form and refuses what is not a language tag', async () => {
    const { client } = boot({ localization: PT });
    await client.devices.setLanguage(' pt_BR ');
    await client.devices.register({ pushToken: 'tok', platform: 'ios' });
    expect(registerBody().language).toBe('pt-BR');
    for (const bad of ['pt BR', '1234', 'português', 'a'.repeat(17), 'pt-', 42 as unknown as string]) {
      await expect(client.devices.setLanguage(bad)).rejects.toThrow(/Validation Error/);
    }
  });

  it('an app metadata.locale never becomes the explicit language', async () => {
    const { client } = boot({ localization: PT });
    await client.devices.setLanguage('en');
    await client.devices.register({ pushToken: 'tok', platform: 'ios', metadata: { locale: 'es-MX' } });
    const body = registerBody();
    expect(body.language).toBe('en');
    expect(body.metadata.locale).toBe('es-MX');
  });
});
