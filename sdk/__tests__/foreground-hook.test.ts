/**
 * @jest-environment node
 *
 * NPA-10, NPA-44 (Q4, D4): the shared foreground default and the per-message hook `onForegroundNotification`,
 * applied inside the handler made by `createNotificationHandler`. No device is involved.
 * feature: delivery.foreground-presentation
 */

function push(opts: { title?: string; body?: string; data?: Record<string, unknown> } = {}): any {
  const { title = 'New order', body = 'Order #7 is ready', data = { notificationId: '7', screen: 'orders' } } = opts;
  return { request: { identifier: 'req-1', content: { title, body, data }, trigger: { type: 'push' } } };
}

function load() {
  jest.resetModules();
  jest.doMock('react-native', () => ({ Platform: { OS: 'ios' } }), { virtual: true });
  jest.doMock('react-native-notify-kit', () => { throw new Error("Cannot find module 'react-native-notify-kit'"); }, { virtual: true });
  return require('../src/image-push') as typeof import('../src/image-push');
}

const ALL_ON = { shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: true };

describe('foreground presentation default and hook', () => {
  it('defaults to banner, list, sound and badge on when the app has no handler and no hook', async () => {
    const { createNotificationHandler } = load();
    expect(await createNotificationHandler()(push())).toEqual(ALL_ON);
  });

  it('keeps an override from the handler of the app', async () => {
    const { createNotificationHandler } = load();
    const own = { shouldShowBanner: true, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false };
    expect(await createNotificationHandler(async () => own)(push())).toEqual(own);
  });

  it('gives the hook the id, title, body and data, and applies what it returns', async () => {
    const { createNotificationHandler, setForegroundHook } = load();
    const hook = jest.fn(() => ({ banner: true, list: false, sound: false, badge: false }));
    setForegroundHook(hook);
    const behavior = await createNotificationHandler()(push());
    expect(hook).toHaveBeenCalledWith({
      notificationId: '7', title: 'New order', body: 'Order #7 is ready', data: { notificationId: '7', screen: 'orders' },
    });
    expect(behavior).toMatchObject({ shouldShowBanner: true, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false });
  });

  it('lets a flag the hook leaves out stay on, and the hook win over the handler of the app', async () => {
    const { createNotificationHandler, setForegroundHook } = load();
    setForegroundHook(() => ({ sound: false }));
    const behavior = await createNotificationHandler(async () => ({ shouldShowBanner: false, shouldShowList: false, shouldPlaySound: true, shouldSetBadge: false, custom: 1 }))(push());
    expect(behavior).toMatchObject({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: true, custom: 1 });
  });

  it('shows nothing when the hook returns null, without asking the handler of the app', async () => {
    const { createNotificationHandler, setForegroundHook } = load();
    setForegroundHook(() => null);
    const own = jest.fn(async () => ALL_ON);
    const behavior = await createNotificationHandler(own)(push());
    expect(behavior).toMatchObject({ shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false });
    expect(own).not.toHaveBeenCalled();
  });

  it('falls back to the default when the hook throws, and logs it once', async () => {
    const { createNotificationHandler, setForegroundHook } = load();
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    setForegroundHook(() => { throw new Error('boom'); });
    const handler = createNotificationHandler();
    expect(await handler(push())).toEqual(ALL_ON);
    expect(await handler(push())).toEqual(ALL_ON);
    expect(warn.mock.calls.filter((c) => String(c[0]).includes('foreground_hook_error'))).toHaveLength(1);
    warn.mockRestore();
  });

  it('removes the hook with the function it returns', async () => {
    const { createNotificationHandler, setForegroundHook } = load();
    const off = setForegroundHook(() => null);
    off();
    expect(await createNotificationHandler()(push())).toEqual(ALL_ON);
  });
});

describe('client.onForegroundNotification', () => {
  it('sets the hook that the notification handler uses and returns the function that removes it', async () => {
    jest.resetModules();
    jest.doMock('react-native', () => ({ Platform: { OS: 'ios' } }), { virtual: true });
    jest.doMock('react-native-notify-kit', () => { throw new Error("Cannot find module 'react-native-notify-kit'"); }, { virtual: true });
    const { PushClient } = require('../src/index') as typeof import('../src/index');
    const { createNotificationHandler } = require('../src/image-push') as typeof import('../src/image-push');
    const hook = jest.fn(() => null);
    const off = PushClient.prototype.onForegroundNotification.call({}, hook);
    expect(await createNotificationHandler()(push())).toMatchObject({ shouldShowBanner: false, shouldPlaySound: false });
    expect(hook).toHaveBeenCalledTimes(1);
    off();
    expect(await createNotificationHandler()(push())).toEqual(ALL_ON);
  });
});
