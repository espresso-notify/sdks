/**
 * @jest-environment node
 *
 * feature: metadata.override-locale
 * feature: identity.logout
 *
 * setLanguage registers the device again with the identity the client holds now, never with the one of an earlier
 * register: after a logout (`unregister`), `forgetDevice` or `wipeLocalData` no request carries the previous user or
 * its identity token, and after `identify` as another user the new registration carries that user only. The record of
 * the last registration keeps no identity token.
 */

// A module, not a script: two test files that declare the same names in the global scope collide (TS2451).
export {};

const ABSENT = () => {
  throw new Error('not found');
};

const mockFetch = jest.fn();

function boot() {
  jest.resetModules();
  jest.doMock('expo-notifications', () => ({}), { virtual: true });
  jest.doMock('expo-device', ABSENT, { virtual: true });
  jest.doMock('expo-application', ABSENT, { virtual: true });
  jest.doMock('expo-localization', ABSENT, { virtual: true });
  mockFetch.mockReset();
  mockFetch.mockResolvedValue({ ok: true, text: () => Promise.resolve(JSON.stringify({ success: true })) });
  (globalThis as any).fetch = mockFetch;
  const map = new Map<string, string>();
  const store = {
    backing: map,
    async getItem(k: string) { return map.get(k) ?? null; },
    async setItem(k: string, v: string) { map.set(k, v); },
  };
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { PushClient } = require('../src/index');
  return new PushClient({ projectId: 'pk_live_test-key', autoTrack: false, _queueStore: store });
}

const USER_A = { name: 'Alice', externalId: 'user-a', identityToken: 'jwt-of-a' };
const bodies = () => mockFetch.mock.calls.map(([u, o]: [string, any]) => ({ url: u, raw: String(o?.body ?? '') }));
const registers = () => bodies().filter((b) => b.url.includes('/v1/devices/register')).map((b) => JSON.parse(b.raw));
const after = (n: number) => bodies().slice(n);

describe('setLanguage after a change of identity', () => {
  it('after unregister (logout) it sends nothing that carries the previous user', async () => {
    const client = boot();
    await client.devices.register({ pushToken: 'tok', platform: 'ios', user: USER_A });
    await client.devices.unregister('tok');
    const mark = mockFetch.mock.calls.length;
    await client.devices.setLanguage('pt-BR');
    for (const b of after(mark)) {
      expect(b.raw).not.toContain('user-a');
      expect(b.raw).not.toContain('jwt-of-a');
      expect(b.raw).not.toContain('Alice');
    }
    expect(after(mark).filter((b) => b.url.includes('/v1/devices/register'))).toHaveLength(0);
  });

  it('after forgetDevice it sends nothing that carries the previous user', async () => {
    const client = boot();
    await client.devices.register({ pushToken: 'tok', platform: 'ios', user: USER_A });
    await client.devices.forgetDevice({ pushToken: 'tok' });
    const mark = mockFetch.mock.calls.length;
    await client.devices.setLanguage('es');
    for (const b of after(mark)) {
      expect(b.raw).not.toContain('user-a');
      expect(b.raw).not.toContain('jwt-of-a');
    }
    expect(after(mark).filter((b) => b.url.includes('/v1/devices/register'))).toHaveLength(0);
  });

  it('after wipeLocalData it sends nothing that carries the previous user', async () => {
    const client = boot();
    await client.devices.register({ pushToken: 'tok', platform: 'ios', user: USER_A });
    await client.wipeLocalData();
    const mark = mockFetch.mock.calls.length;
    await client.devices.setLanguage('en');
    for (const b of after(mark)) {
      expect(b.raw).not.toContain('user-a');
      expect(b.raw).not.toContain('jwt-of-a');
    }
  });

  it('after identify as another user it registers that user only, with that user token', async () => {
    const client = boot();
    await client.devices.register({ pushToken: 'tok', platform: 'ios', user: USER_A });
    await client.devices.identify({ externalId: 'user-b', name: 'Bruno', identityToken: 'jwt-of-b' }, 'tok');
    const before = registers().length;
    await client.devices.setLanguage('pt-BR');
    const sent = registers().slice(before);
    expect(sent).toHaveLength(1);
    expect(sent[0].user).toEqual({ external_id: 'user-b', name: 'Bruno' });
    expect(sent[0].identity_token).toBe('jwt-of-b');
    expect(sent[0].language).toBe('pt-BR');
    expect(JSON.stringify(sent[0])).not.toContain('user-a');
    expect(JSON.stringify(sent[0])).not.toContain('jwt-of-a');
    expect(JSON.stringify(sent[0])).not.toContain('Alice');
  });

  it('with the same user it registers again with the token the client keeps for that user', async () => {
    const client = boot();
    await client.devices.register({ pushToken: 'tok', platform: 'ios', user: USER_A });
    await client.devices.setLanguage('es');
    const last = registers().at(-1);
    expect(last.user).toEqual({ external_id: 'user-a', name: 'Alice' });
    expect(last.identity_token).toBe('jwt-of-a');
  });

  it('after identify without a name for the same user it keeps the name and registers again', async () => {
    const client = boot();
    await client.devices.register({ pushToken: 'tok', platform: 'ios', user: USER_A });
    await client.devices.identify({ externalId: 'user-a' }, 'tok');
    const before = registers().length;
    await client.devices.setLanguage('es');
    const sent = registers().slice(before);
    expect(sent).toHaveLength(1);
    expect(sent[0].user).toEqual({ external_id: 'user-a', name: 'Alice' });
    expect(sent[0].language).toBe('es');
  });

  it('after identify without a name as another user it registers that user without a name, never the old one', async () => {
    const client = boot();
    await client.devices.register({ pushToken: 'tok', platform: 'ios', user: USER_A });
    await client.devices.identify({ externalId: 'user-b' }, 'tok');
    const before = registers().length;
    await client.devices.setLanguage('pt-BR');
    const sent = registers().slice(before);
    expect(sent).toHaveLength(1);
    expect(sent[0].user).toEqual({ external_id: 'user-b' });
    expect(sent[0].language).toBe('pt-BR');
    expect(JSON.stringify(sent[0])).not.toContain('Alice');
    expect(JSON.stringify(sent[0])).not.toContain('user-a');
  });

  it('register still refuses a user without a name', async () => {
    const client = boot();
    await expect(
      client.devices.register({ pushToken: 'tok', platform: 'ios', user: { externalId: 'user-a' } as any }),
    ).rejects.toThrow(/Both 'name' and 'externalId'/);
    expect(registers()).toHaveLength(0);
  });

  it('the record of the last registration keeps no identity and no identity token', async () => {
    const client = boot();
    await client.devices.register({ pushToken: 'tok', platform: 'ios', user: USER_A, metadata: { plan: 'x' } });
    const kept = (client.devices as any)._lastRegister;
    expect(kept).toBeDefined();
    expect(JSON.stringify(kept)).not.toContain('jwt-of-a');
    expect(kept).not.toHaveProperty('user');
  });
});
