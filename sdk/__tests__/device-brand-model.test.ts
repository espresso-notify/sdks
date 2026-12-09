/**
 * @jest-environment node
 *
 * device-model-2026-11 (COLL-01, COLL-02, COLL-06): the React Native SDK tells the server which phone the user
 * has. With `expo-device` installed the brand and the model come from it (`brand`, and `manufacturer` when there is
 * no brand; `modelName`); without it they come from the platform constants of React Native, and on iOS — which
 * exposes no model there — the model stays empty rather than invented. The personal name the person gave the device
 * is never read.
 */

// A module, not a script: two test files that declare the same names in the global scope collide (TS2451).
export {};

const ABSENT = () => {
  throw new Error('not found');
};

const mockFetch = jest.fn();

/** The body of the register the SDK sent, with the native modules the test sets. */
async function registerBody(opts: {
  /** The `expo-device` module, or null when the app has none. */
  device: unknown;
  /** The `Platform` of React Native. */
  platform: { OS: string; Version?: number | string; Model?: string; Manufacturer?: string; Brand?: string };
}): Promise<Record<string, any>> {
  jest.resetModules();
  jest.doMock('expo-notifications', () => ({}), { virtual: true });
  jest.doMock('expo-device', opts.device === null ? ABSENT : () => opts.device, { virtual: true });
  jest.doMock('expo-application', () => ({ nativeApplicationVersion: '1.4.0' }), { virtual: true });
  jest.doMock('expo-localization', ABSENT, { virtual: true });
  jest.doMock('react-native', () => ({ Platform: opts.platform }), { virtual: true });
  mockFetch.mockReset();
  mockFetch.mockResolvedValue({ ok: true, text: () => Promise.resolve(JSON.stringify({ success: true })) });
  (globalThis as any).fetch = mockFetch;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { PushClient } = require('../src/index');
  const client = new PushClient({ projectId: 'pk_live_test-key' });
  await client.devices.register({ pushToken: 'tok', platform: 'android' });
  const call = mockFetch.mock.calls.find(([url]: [string]) => String(url).includes('/v1/devices/register'));
  return JSON.parse((call as any)[1].body);
}

describe('the brand and the model of the device (COLL-01, COLL-02)', () => {
  it('sends the brand and the model of expo-device in the same payload as the os_version', async () => {
    const body = await registerBody({
      device: { osVersion: '14', brand: 'Samsung', modelName: 'Galaxy S23' },
      platform: { OS: 'android' },
    });

    expect(body.device_brand).toBe('Samsung');
    expect(body.device_model).toBe('Galaxy S23');
    expect(body.os_version).toBe('14');
  });

  it('uses the manufacturer of expo-device when it has no brand', async () => {
    const body = await registerBody({
      device: { osVersion: '14', manufacturer: 'Google', modelName: 'Pixel 8' },
      platform: { OS: 'android' },
    });

    expect(body.device_brand).toBe('Google');
    expect(body.device_model).toBe('Pixel 8');
  });

  it('prefers the brand of expo-device over the manufacturer of the platform constants', async () => {
    const body = await registerBody({
      device: { osVersion: '14', brand: 'Samsung', manufacturer: 'samsung', modelName: 'Galaxy S23' },
      platform: { OS: 'android', Manufacturer: 'samsung', Model: 'SM-S911B' },
    });

    expect(body.device_brand).toBe('Samsung');
    expect(body.device_model).toBe('Galaxy S23');
  });

  it('without expo-device it falls back to the platform constants of Android', async () => {
    const body = await registerBody({
      device: null,
      platform: { OS: 'android', Manufacturer: 'samsung', Model: 'SM-S911B' },
    });

    expect(body.device_brand).toBe('samsung');
    expect(body.device_model).toBe('SM-S911B');
  });

  it('without expo-device on iOS it sends neither: the platform constants expose no model there', async () => {
    const body = await registerBody({ device: null, platform: { OS: 'ios' } });

    expect(body).not.toHaveProperty('device_brand');
    expect(body).not.toHaveProperty('device_model');
  });

  it('sends neither field when nothing reports them', async () => {
    const body = await registerBody({ device: { osVersion: '14' }, platform: { OS: 'android' } });

    expect(body).not.toHaveProperty('device_brand');
    expect(body).not.toHaveProperty('device_model');
  });

  it('never reads the personal name the person gave the device', async () => {
    let read = false;
    const device = {
      osVersion: '14',
      brand: 'Apple',
      modelName: 'iPhone 15',
      get deviceName() {
        read = true;
        return 'iPhone do João';
      },
    };

    const body = await registerBody({ device, platform: { OS: 'ios' } });

    expect(read).toBe(false);
    expect(body.device_brand).toBe('Apple');
    expect(body.device_model).toBe('iPhone 15');
    expect(JSON.stringify(body)).not.toContain('iPhone do João');
  });
});

// feature: devices.brand-model
