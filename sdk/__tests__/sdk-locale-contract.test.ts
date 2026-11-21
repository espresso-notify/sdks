/**
 * @jest-environment node
 *
 * feature: metadata.language
 * feature: metadata.override-locale
 *
 * i18n-11-languages T48 (I18N-48, I18N-50): the React Native SDK follows the language contract of the SDKs
 * (`i18n/sdk-locale-contract.json`, read here). `locale` is the preferred language of the device, with the region, and
 * goes in `metadata.locale`; `language` is written only by the explicit choice of the app. The wire names, the shape of
 * the example and the status of the row are read from the contract, so a change of the contract fails this test until
 * the SDK follows it.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

type Row = { status: string; source?: string; closedBy?: string };
const contract = JSON.parse(readFileSync(join(__dirname, '..', '..', 'i18n', 'sdk-locale-contract.json'), 'utf8')) as {
  fields: { locale: { wire: string; example: string }; language: { wire: string; example: string }; ownText: { wire: null } };
  sdks: Record<string, { locale: Row; language: Row; ownText: Row }>;
};
const row = contract.sdks['sdk'];

const mockFetch = jest.fn();
const ABSENT = () => {
  throw new Error('not found');
};

/** A client whose device reports `tags` as its preferred languages, in order. */
function boot(tags: string[]) {
  jest.resetModules();
  jest.doMock('expo-notifications', () => ({}), { virtual: true });
  jest.doMock('expo-device', ABSENT, { virtual: true });
  jest.doMock('expo-application', ABSENT, { virtual: true });
  jest.doMock('expo-localization', () => ({ getLocales: () => tags.map((languageTag) => ({ languageTag })), getCalendars: () => [{ timeZone: 'UTC' }] }), { virtual: true });
  mockFetch.mockReset();
  mockFetch.mockResolvedValue({ ok: true, text: () => Promise.resolve(JSON.stringify({ success: true })) });
  (globalThis as any).fetch = mockFetch;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { PushClient } = require('../src/index');
  const map = new Map<string, string>();
  const store = { backing: map, async getItem(k: string) { return map.get(k) ?? null; }, async setItem(k: string, v: string) { map.set(k, v); } };
  return new PushClient({ projectId: 'pk_live_test-key', autoTrack: false, _queueStore: store });
}

const lastRegister = () => JSON.parse(mockFetch.mock.calls.filter(([u]: [string]) => u.includes('/v1/devices/register')).pop()![1].body);
const at = (body: any, wire: string) => wire.split('.').reduce((value, key) => value?.[key], body);

describe('the language contract of the SDKs, React Native row', () => {
  it('the contract has the row of this SDK, with the wire names this test reads', () => {
    expect(row).toBeDefined();
    expect(contract.fields.locale.wire).toBe('metadata.locale');
    expect(contract.fields.language.wire).toBe('language');
    expect(contract.fields.ownText.wire).toBeNull();
  });

  it('every row of this SDK is ok: the SDK follows the contract', () => {
    expect({ locale: row.locale.status, language: row.language.status, ownText: row.ownText.status }).toEqual({ locale: 'ok', language: 'ok', ownText: 'ok' });
  });

  it('locale: the first preferred language of the device, with its region, in the locale field and nowhere else', async () => {
    const client = boot([contract.fields.locale.example, 'en-US']);
    await client.devices.register({ pushToken: 'tok', platform: 'ios' });
    const body = lastRegister();
    expect(at(body, contract.fields.locale.wire)).toBe(contract.fields.locale.example);
    expect(at(body, contract.fields.language.wire)).toBeUndefined();
  });

  it('locale is the language of the device even when its region is another: a pt-BR phone set to the US sends pt-BR, never the region alone', async () => {
    const client = boot(['pt-BR', 'en-US']);
    await client.devices.register({ pushToken: 'tok', platform: 'ios' });
    expect(at(lastRegister(), contract.fields.locale.wire)).toBe('pt-BR');
    expect(JSON.stringify(lastRegister())).not.toMatch(/"(US|BR)"/);
  });

  it('language: written only by the setLanguage choice of the app, whatever the device language is', async () => {
    const client = boot(['de-DE']);
    await client.devices.register({ pushToken: 'tok', platform: 'ios' });
    expect(at(lastRegister(), contract.fields.language.wire)).toBeUndefined();

    await client.devices.setLanguage(contract.fields.language.example);
    expect(at(lastRegister(), contract.fields.language.wire)).toBe(contract.fields.language.example);
    expect(at(lastRegister(), contract.fields.locale.wire)).toBe('de-DE');
  });

  it('ownText: the SDK shows no text of its own, so its source declares no visible string', () => {
    expect(row.ownText.source).toMatch(/none/);
  });
});
