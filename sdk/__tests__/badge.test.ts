/**
 * @jest-environment node
 *
 * NPA-06 (Q3, D3): `devices.setBadgeCount` and `clearBadge`, `clearBadgeOnOpen` (default on) and
 * `clearNotificationsOnOpen` (default off). expo-notifications is a virtual mock; no device is involved.
 * feature: delivery.badge
 */
export {};

const flush = () => new Promise((resolve) => setImmediate(resolve));

function load(opts: { appState?: string } = {}) {
  jest.resetModules();
  const listeners: Array<(r: any) => void> = [];
  const appStateListeners: Array<(s: string) => void> = [];
  const delivered = [
    { request: { identifier: 'a', content: { data: { notificationId: '12' } } } },
    { request: { identifier: 'b', content: { data: { other: 1 } } } },
  ];
  const expo = {
    setBadgeCountAsync: jest.fn(async () => true),
    getPresentedNotificationsAsync: jest.fn(async () => delivered),
    dismissNotificationAsync: jest.fn(async () => undefined),
    addNotificationResponseReceivedListener: jest.fn((cb: any) => { listeners.push(cb); return { remove: jest.fn() }; }),
    addNotificationReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
    getLastNotificationResponseAsync: jest.fn(async () => null),
    DISMISS_ACTION_IDENTIFIER: 'dismiss',
    DEFAULT_ACTION_IDENTIFIER: 'default',
  };
  jest.doMock('expo-notifications', () => expo, { virtual: true });
  jest.doMock('@react-native-firebase/messaging', () => { throw new Error('x'); }, { virtual: true });
  jest.doMock('react-native-notify-kit', () => { throw new Error('x'); }, { virtual: true });
  jest.doMock('react-native', () => ({
    Platform: { OS: 'ios' },
    AppState: {
      currentState: opts.appState ?? 'background',
      addEventListener: jest.fn((_t: string, cb: (s: string) => void) => { appStateListeners.push(cb); return { remove: jest.fn() }; }),
    },
  }), { virtual: true });
  const mod = require('../src/index');
  const make = (extra: Record<string, unknown> = {}) =>
    new mod.PushClient({ projectId: 'pk_test_x', offlineQueue: { enabled: false }, ...extra });
  return { expo, make, listeners, appStateListeners };
}

describe('devices.setBadgeCount and clearBadge', () => {
  afterEach(() => jest.restoreAllMocks());

  it('sets the number', async () => {
    const { expo, make } = load();
    await make({ clearBadgeOnOpen: false }).devices.setBadgeCount(5);
    expect(expo.setBadgeCountAsync).toHaveBeenCalledWith(5);
  });

  it('clears with 0', async () => {
    const { expo, make } = load();
    await make({ clearBadgeOnOpen: false }).devices.clearBadge();
    expect(expo.setBadgeCountAsync).toHaveBeenCalledWith(0);
  });

  it('ignores a negative count with one warning', async () => {
    const { expo, make } = load();
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    await make({ clearBadgeOnOpen: false }).devices.setBadgeCount(-1);
    expect(expo.setBadgeCountAsync).not.toHaveBeenCalled();
    expect(warn.mock.calls.filter((c) => String(c[0]).includes('setBadgeCount'))).toHaveLength(1);
  });

  it('never throws when the platform refuses', async () => {
    const { expo, make } = load();
    expo.setBadgeCountAsync.mockRejectedValueOnce(new Error('no permission'));
    await expect(make({ clearBadgeOnOpen: false }).devices.setBadgeCount(2)).resolves.toBeUndefined();
  });
});

describe('clearBadgeOnOpen and clearNotificationsOnOpen', () => {
  afterEach(() => jest.restoreAllMocks());

  it('clears the badge when the app comes to the foreground, by default', async () => {
    const { expo, make, appStateListeners } = load();
    make();
    expect(expo.setBadgeCountAsync).not.toHaveBeenCalled();
    appStateListeners.forEach((cb) => cb('active'));
    await flush();
    expect(expo.setBadgeCountAsync).toHaveBeenCalledWith(0);
    expect(expo.dismissNotificationAsync).not.toHaveBeenCalled(); // clearNotificationsOnOpen is off
  });

  it('clears the badge when the app starts in the foreground', async () => {
    const { expo, make } = load({ appState: 'active' });
    make();
    await flush();
    expect(expo.setBadgeCountAsync).toHaveBeenCalledWith(0);
  });

  it('clears the badge when a notification of Espresso Notify is tapped', async () => {
    const { expo, make, listeners } = load();
    make();
    listeners.forEach((cb) => cb({ actionIdentifier: 'default', notification: { request: { identifier: 'a', content: { data: { notificationId: '12' } } } } }));
    await flush();
    expect(expo.setBadgeCountAsync).toHaveBeenCalledWith(0);
  });

  it('keeps the badge with clearBadgeOnOpen: false', async () => {
    const { expo, make, appStateListeners, listeners } = load({ appState: 'active' });
    make({ clearBadgeOnOpen: false });
    appStateListeners.forEach((cb) => cb('active'));
    listeners.forEach((cb) => cb({ actionIdentifier: 'default', notification: { request: { identifier: 'a', content: { data: { notificationId: '12' } } } } }));
    await flush();
    expect(expo.setBadgeCountAsync).not.toHaveBeenCalled();
  });

  it('with clearNotificationsOnOpen removes only the notifications the SDK created', async () => {
    const { expo, make, appStateListeners } = load();
    make({ clearNotificationsOnOpen: true });
    appStateListeners.forEach((cb) => cb('active'));
    await flush();
    expect(expo.dismissNotificationAsync).toHaveBeenCalledTimes(1);
    expect(expo.dismissNotificationAsync).toHaveBeenCalledWith('a');
  });
});
