/**
 * @jest-environment node
 *
 * NPA-13: `devices.openNotificationSettings()` opens the settings of the app through `Linking.openSettings`, sends
 * nothing and never throws. react-native is a virtual mock; no device is involved.
 * feature: registration.open-settings
 */
export {};

const WARNING = '[espresso-notify] openNotificationSettings: the system settings could not be opened.';

const fetchMock = jest.fn();
let warn: jest.SpyInstance;

function load(linking: unknown, os = 'ios') {
  jest.resetModules();
  jest.doMock('expo-notifications', () => { throw new Error('x'); }, { virtual: true });
  jest.doMock('@react-native-firebase/messaging', () => { throw new Error('x'); }, { virtual: true });
  jest.doMock('react-native-notify-kit', () => { throw new Error('x'); }, { virtual: true });
  jest.doMock('react-native', () => ({ Platform: { OS: os }, AppState: null, Linking: linking }), { virtual: true });
  const sdk = require('../src/index');
  return (extra: Record<string, unknown> = {}) =>
    new sdk.PushClient({ projectId: 'pk_test_x', offlineQueue: { enabled: false }, ...extra });
}

beforeEach(() => {
  fetchMock.mockReset();
  (globalThis as any).fetch = fetchMock;
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

const settingsWarnings = () => warn.mock.calls.filter((c) => String(c[0]).includes('openNotificationSettings'));

describe('devices.openNotificationSettings', () => {
  it.each(['ios', 'android'])('opens the settings of the app once on %s and sends nothing', async (os) => {
    const openSettings = jest.fn(async () => undefined);
    const openURL = jest.fn(async () => undefined);
    const client = load({ openSettings, openURL }, os)();
    await expect(client.devices.openNotificationSettings()).resolves.toBeUndefined();
    expect(openSettings).toHaveBeenCalledTimes(1);
    expect(openURL).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(settingsWarnings()).toEqual([]);
  });

  it('works before the user agreed, since it sends nothing', async () => {
    const openSettings = jest.fn(async () => undefined);
    const client = load({ openSettings })({ requireConsent: true });
    await client.devices.openNotificationSettings();
    expect(openSettings).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('waits for the system before it resolves', async () => {
    let finish: () => void = () => {};
    const client = load({ openSettings: () => new Promise<void>((resolve) => { finish = resolve; }) })();
    let done = false;
    const call = client.devices.openNotificationSettings().then(() => { done = true; });
    await new Promise((resolve) => setImmediate(resolve));
    expect(done).toBe(false);
    finish();
    await call;
    expect(done).toBe(true);
  });

  it.each([
    ['rejects', { openSettings: () => Promise.reject(new Error('secret-detail')) }],
    ['throws', { openSettings: () => { throw new Error('secret-detail'); } }],
    ['has no openSettings', {}],
    ['has no Linking', null],
  ])('never throws and warns once with a fixed text when React Native %s', async (_name, linking) => {
    const client = load(linking)();
    await expect(client.devices.openNotificationSettings()).resolves.toBeUndefined();
    expect(settingsWarnings()).toEqual([[WARNING]]);
  });
});
