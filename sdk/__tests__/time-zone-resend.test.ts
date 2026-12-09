/**
 * @jest-environment node
 *
 * feature: metadata.override-locale
 *
 * native-parity-2026-12 T65 (NPA-16, NPA-49, decision Q11): the app never sets the time zone; the SDK reads it from the
 * device and, when the device reports a new one as the app comes to the foreground, registers the device again once
 * (debounced 5 s, after the consent and disabled checks). `setLanguage(tag)` is sent as `language` and
 * `setLanguage(null)` returns to the language of the device.
 *
 *   TZR-1  setLanguage sends the tag as `language`; null sends none and the device locale stays in metadata.locale
 *   TZR-2  a zone change at foreground registers once, with the new zone, the same token and the user of now
 *   TZR-3  the same zone, or a second foreground inside the delay, sends nothing more
 *   TZR-4  closed consent gate or disableSDK: nothing is sent, and the next foreground sends once the gate opens
 *   TZR-5  a device that never registered, or that logged out, sends nothing
 */

export {};

const mockFetch = jest.fn();
let zone = 'America/Sao_Paulo';
let appStateListeners: Array<(state: string) => void> = [];

function boot(config: Record<string, unknown> = {}) {
  jest.resetModules();
  appStateListeners = [];
  jest.doMock('react-native', () => ({
    Platform: { OS: 'ios', Version: 17 },
    AppState: {
      currentState: 'background',
      addEventListener: jest.fn((_type: string, cb: (state: string) => void) => {
        appStateListeners.push(cb);
        return { remove: jest.fn() };
      }),
    },
  }), { virtual: true });
  jest.doMock('expo-notifications', () => ({}), { virtual: true });
  jest.doMock('expo-device', () => { throw new Error('not found'); }, { virtual: true });
  jest.doMock('expo-application', () => { throw new Error('not found'); }, { virtual: true });
  jest.doMock('expo-localization', () => ({
    getLocales: () => [{ languageTag: 'de-DE' }],
    getCalendars: () => [{ timeZone: zone }],
  }), { virtual: true });
  mockFetch.mockReset();
  mockFetch.mockResolvedValue({ ok: true, text: () => Promise.resolve(JSON.stringify({ success: true })) });
  (globalThis as any).fetch = mockFetch;
  const map = new Map<string, string>();
  const store = {
    async getItem(k: string) { return map.get(k) ?? null; },
    async setItem(k: string, v: string) { map.set(k, v); },
  };
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { PushClient } = require('../src/index');
  return new PushClient({ projectId: 'pk_live_test-key', autoTrack: false, _queueStore: store, ...config });
}

const registers = () =>
  mockFetch.mock.calls
    .filter(([u]: [string]) => u.includes('/v1/devices/register'))
    .map(([, o]: [string, any]) => JSON.parse(String(o.body)));
const foreground = () => appStateListeners.forEach((cb) => { cb('background'); cb('active'); });
const flush = async (ms = 5000) => { await jest.advanceTimersByTimeAsync(ms); };

beforeEach(() => {
  jest.useFakeTimers();
  zone = 'America/Sao_Paulo';
});
afterEach(() => jest.useRealTimers());

describe('setLanguage and the time zone follow the device', () => {
  it('TZR-1 setLanguage sends the tag as language and null returns to the device language', async () => {
    const client = boot();
    await client.devices.register({ pushToken: 'tok', platform: 'ios' });
    await client.devices.setLanguage('pt-BR');
    expect(registers().at(-1).language).toBe('pt-BR');
    expect(registers().at(-1).metadata.locale).toBe('de-DE');
    await client.devices.setLanguage(null);
    await client.devices.register({ pushToken: 'tok', platform: 'ios' });
    expect(registers().at(-1)).not.toHaveProperty('language');
    expect(registers().at(-1).metadata.locale).toBe('de-DE');
  });

  it('TZR-2 a zone change at foreground registers once, with the new zone, the token and the user of now', async () => {
    const client = boot();
    await client.devices.register({ pushToken: 'tok', platform: 'ios', user: { name: 'Alice', externalId: 'user-a' } });
    const before = registers().length;
    zone = 'Europe/Lisbon';
    foreground();
    expect(registers()).toHaveLength(before); // debounced
    await flush();
    const sent = registers().slice(before);
    expect(sent).toHaveLength(1);
    expect(sent[0].metadata.timezone).toBe('Europe/Lisbon');
    expect(sent[0].pushToken).toBe('tok');
    expect(sent[0].user.external_id).toBe('user-a');
  });

  it('TZR-3 the same zone, or foregrounds inside the delay, send once', async () => {
    const client = boot();
    await client.devices.register({ pushToken: 'tok', platform: 'ios' });
    const before = registers().length;
    foreground();
    await flush();
    expect(registers()).toHaveLength(before); // the zone did not change
    zone = 'Asia/Tokyo';
    foreground();
    foreground();
    await flush(2000);
    foreground();
    await flush(5000);
    expect(registers().slice(before)).toHaveLength(1);
    foreground();
    await flush();
    expect(registers().slice(before)).toHaveLength(1); // already sent: nothing more
  });

  it('TZR-4 consent missing or the SDK disabled sends nothing, and the next foreground sends after the gate opens', async () => {
    const client = boot({ requireConsent: true });
    client.setConsent(true);
    await client.devices.register({ pushToken: 'tok', platform: 'ios' });
    const before = registers().length;
    client.setConsent(false);
    zone = 'Asia/Tokyo';
    foreground();
    await flush();
    expect(registers()).toHaveLength(before);
    client.setConsent(true);
    foreground();
    await flush();
    expect(registers().slice(before)).toHaveLength(1);
    expect(registers().at(-1).metadata.timezone).toBe('Asia/Tokyo');

    const off = boot();
    await off.devices.register({ pushToken: 'tok', platform: 'ios' });
    const mark = registers().length;
    await off.disableSDK();
    zone = 'Europe/Paris';
    foreground();
    await flush();
    expect(registers()).toHaveLength(mark);
  });

  it('TZR-5 a device that never registered, or logged out, sends nothing', async () => {
    const fresh = boot();
    zone = 'Asia/Tokyo';
    foreground();
    await flush();
    expect(registers()).toHaveLength(0);
    expect(fresh).toBeTruthy();

    zone = 'America/Sao_Paulo';
    const client = boot();
    await client.devices.register({ pushToken: 'tok', platform: 'ios' });
    await client.devices.unregister('tok');
    const mark = registers().length;
    zone = 'Asia/Tokyo';
    foreground();
    await flush();
    expect(registers()).toHaveLength(mark);
  });
});
