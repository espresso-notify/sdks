/**
 * @jest-environment node
 *
 * NPA-07: what the React Native SDK does with each field of a push, field by field. The system (through
 * expo-notifications) draws the subtitle, the sound, the badge and the thread; the SDK does not touch them. The one
 * case the SDK draws itself is a push with an image on Android with the app open, where it hands the title, the body,
 * the image and the channel to react-native-notify-kit and the whole push data stays as it came.
 * The native packages are virtual mocks; no device is involved.
 * feature: delivery.payload-rendering
 */

const URL_IMG = 'https://cdn.example.com/photo.jpg';

/** The data of a push that has every field of the payload-rendering table. */
const FULL_DATA = {
  notificationId: '42',
  subtitle: 'Order update',
  sound: 'ping.wav',
  badge: 3,
  thread_id: 'orders',
  collapse_key: 'order-42',
  channel_id: 'alerts',
  screen: 'orders',
};

const SHOWN = { shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: true };

function push(opts: { os?: 'android' | 'ios'; image?: string; data?: Record<string, unknown> } = {}): any {
  const { image, data = FULL_DATA } = opts;
  return {
    request: {
      identifier: 'req-1',
      content: {
        title: 'New order',
        body: 'Order #42 is ready',
        subtitle: 'Order update',
        sound: 'ping.wav',
        badge: 3,
        data,
      },
      trigger: {
        type: 'push',
        remoteMessage: { notification: { ...(image ? { imageUrl: image } : {}), channelId: 'alerts' } },
      },
    },
  };
}

function load(os: 'android' | 'ios', withKit = true) {
  const displayNotification = jest.fn(async () => 'nk-id');
  const nk = {
    default: {
      displayNotification,
      onForegroundEvent: jest.fn(() => () => undefined),
      onBackgroundEvent: jest.fn(),
      getInitialNotification: jest.fn(async () => null),
    },
    AndroidStyle: { BIGPICTURE: 0 },
    EventType: { PRESS: 1, ACTION_PRESS: 2, DISMISSED: 3, DELIVERED: 4 },
  };
  jest.resetModules();
  jest.doMock('react-native', () => ({ Platform: { OS: os } }), { virtual: true });
  jest.doMock(
    'react-native-notify-kit',
    () => {
      if (!withKit) throw new Error("Cannot find module 'react-native-notify-kit'");
      return nk;
    },
    { virtual: true },
  );
  const mod = require('../src/image-push') as typeof import('../src/image-push');
  return { ...mod, displayNotification };
}

describe('delivery.payload-rendering (React Native)', () => {
  it('PR-1 subtitle, sound, badge, thread and channel of a push without an image reach the system untouched', async () => {
    const { createNotificationHandler, displayNotification } = load('android');
    const notification = push();
    const before = JSON.parse(JSON.stringify(notification));

    const behavior = await createNotificationHandler(async () => SHOWN)(notification);

    expect(behavior).toEqual(SHOWN);
    expect(notification).toEqual(before);
    expect(displayNotification).not.toHaveBeenCalled();
  });

  it('PR-2 the sound and badge switches of the app come back as the app set them', async () => {
    const { createNotificationHandler } = load('ios');
    for (const sound of [true, false]) {
      for (const badge of [true, false]) {
        const mine = { shouldShowBanner: true, shouldShowList: true, shouldPlaySound: sound, shouldSetBadge: badge };
        await expect(createNotificationHandler(async () => mine)(push({ image: URL_IMG }))).resolves.toEqual(mine);
      }
    }
  });

  it('PR-3 an image push on iOS is left to the system with its fields untouched', async () => {
    const { createNotificationHandler, displayNotification } = load('ios');
    const notification = push({ image: URL_IMG });
    const before = JSON.parse(JSON.stringify(notification));

    const behavior = await createNotificationHandler(async () => SHOWN)(notification);

    expect(behavior).toEqual(SHOWN);
    expect(notification).toEqual(before);
    expect(displayNotification).not.toHaveBeenCalled();
  });

  it('PR-4 an image push on Android with the app open goes to notify-kit with title, body, image and channel', async () => {
    const { createNotificationHandler, displayNotification } = load('android');

    const behavior = (await createNotificationHandler(async () => SHOWN)(push({ image: URL_IMG }))) as any;

    expect(displayNotification).toHaveBeenCalledTimes(1);
    const arg = (displayNotification.mock.calls[0] as any[])[0];
    expect(arg.title).toBe('New order');
    expect(arg.body).toBe('Order #42 is ready');
    expect(arg.android.style).toEqual({ type: 0, picture: URL_IMG });
    expect(arg.android.channelId).toBe('alerts');
    // The system must not draw the same push a second time.
    expect(behavior.shouldShowBanner).toBe(false);
    expect(behavior.shouldShowList).toBe(false);
  });

  it('PR-5 the data of the push (subtitle, sound, badge, thread, collapse key, channel) is kept whole for the tap', async () => {
    const { createNotificationHandler, displayNotification, IMAGE_PUSH_DATA_KEY } = load('android');

    await createNotificationHandler(async () => SHOWN)(push({ image: URL_IMG }));

    const arg = (displayNotification.mock.calls[0] as any[])[0];
    expect(JSON.parse(arg.data[IMAGE_PUSH_DATA_KEY])).toEqual(FULL_DATA);
  });

  it('PR-6 without notify-kit the push stays with expo-notifications, thumbnail and all', async () => {
    const { createNotificationHandler } = load('android', false);

    await expect(createNotificationHandler(async () => SHOWN)(push({ image: URL_IMG }))).resolves.toEqual(SHOWN);
  });

  it('PR-7 the image is read from every shape the senders use, and only an https address counts', () => {
    const { pickPushImage } = load('android');
    const withData = (data: Record<string, unknown>) => ({ request: { content: { data } } });

    expect(pickPushImage(push({ image: URL_IMG }))).toBe(URL_IMG);
    expect(pickPushImage(withData({ image: URL_IMG }))).toBe(URL_IMG);
    expect(pickPushImage(withData({ fcm_options: { image: URL_IMG } }))).toBe(URL_IMG);
    expect(pickPushImage(withData({ _richContent: { image: URL_IMG } }))).toBe(URL_IMG);
    expect(pickPushImage(withData({ image: 'http://cdn.example.com/photo.jpg' }))).toBeUndefined();
    expect(pickPushImage(withData({ subtitle: 'Order update' }))).toBeUndefined();
  });
});
