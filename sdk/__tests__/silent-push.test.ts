// feature: delivery.silent-push
import { SilentPushHub, isSilentNotification, SILENT_QUEUE_MAX, SILENT_QUEUE_TTL_MS } from '../src/silent-push';
import { readFileSync } from 'fs';
import { join } from 'path';
const constants = JSON.parse(readFileSync(join(__dirname, 'fixtures', 'parity-constants.json'), 'utf8'));

describe('silent push hub', () => {
  beforeEach(() => { jest.useFakeTimers(); jest.setSystemTime(1_000_000); });
  afterEach(() => { jest.useRealTimers(); });

  it('uses the shared constants', () => {
    expect(SILENT_QUEUE_MAX).toBe(constants.constants['silent_push.queue_max'].value);
    expect(SILENT_QUEUE_TTL_MS).toBe(constants.constants['silent_push.queue_ttl_ms'].value);
    expect(SILENT_QUEUE_MAX).toBe(10);
    expect(SILENT_QUEUE_TTL_MS).toBe(60000);
  });

  it('delivers to a registered listener right away', () => {
    const hub = new SilentPushHub();
    const got: any[] = [];
    hub.subscribe((e) => got.push(e));
    hub.push({ notificationId: 'a', data: { k: 1 } });
    expect(got).toEqual([{ notificationId: 'a', data: { k: 1 } }]);
  });

  it('queues without a listener and feeds the first one in arrival order', () => {
    const hub = new SilentPushHub();
    hub.push({ notificationId: 'a', data: {} });
    hub.push({ notificationId: 'b', data: {} });
    const got: any[] = [];
    hub.subscribe((e) => got.push(e.notificationId));
    expect(got).toEqual(['a', 'b']);
    const late: any[] = [];
    hub.subscribe((e) => late.push(e.notificationId));
    expect(late).toEqual([]);
  });

  it('keeps only the newest 10', () => {
    const hub = new SilentPushHub();
    for (let i = 0; i < 12; i++) hub.push({ notificationId: `m${i}`, data: {} });
    const got: any[] = [];
    hub.subscribe((e) => got.push(e.notificationId));
    expect(got).toEqual(Array.from({ length: 10 }, (_, i) => `m${i + 2}`));
  });

  it('drops pushes older than 60 s and keeps the one at exactly 60 s', () => {
    const hub = new SilentPushHub();
    hub.push({ notificationId: 'old', data: {} });
    const atEdge: any[] = [];
    const h2 = new SilentPushHub();
    jest.setSystemTime(1_000_000);
    h2.push({ notificationId: 'exact', data: {} });
    jest.setSystemTime(1_000_000 + 60000);
    h2.subscribe((e) => atEdge.push(e.notificationId));
    expect(atEdge).toEqual(['exact']);
    jest.setSystemTime(1_000_000 + 60001);
    const got: any[] = [];
    hub.subscribe((e) => got.push(e.notificationId));
    expect(got).toEqual([]);
  });

  it('delivers one message id once', () => {
    const hub = new SilentPushHub();
    const got: any[] = [];
    hub.subscribe((e) => got.push(e));
    hub.push({ notificationId: 7, data: {} });
    hub.push({ notificationId: '7', data: {} });
    expect(got).toHaveLength(1);
  });

  it('remembers an id for 60 s: the same id at t0 and t0+60000 with no listener is queued once', () => {
    const hub = new SilentPushHub();
    hub.push({ notificationId: 'dup', data: {} });
    jest.setSystemTime(1_000_000 + 60000);
    hub.push({ notificationId: 'dup', data: {} });
    const got: any[] = [];
    hub.subscribe((e) => got.push(e.notificationId));
    expect(got).toEqual(['dup']);
  });

  it('forgets an id after 60 s: the same id at t0 and t0+60001 is delivered once to the listener that registers then', () => {
    const hub = new SilentPushHub();
    hub.push({ notificationId: 'dup', data: {} });
    jest.setSystemTime(1_000_000 + 60001);
    hub.push({ notificationId: 'dup', data: {} });
    const got: any[] = [];
    hub.subscribe((e) => got.push(e.notificationId));
    expect(got).toEqual(['dup']);
  });

  it('with a listener present the same id twice within 60 s is delivered once', () => {
    const hub = new SilentPushHub();
    const got: any[] = [];
    hub.subscribe((e) => got.push(e.notificationId));
    hub.push({ notificationId: 'dup', data: {} });
    jest.setSystemTime(1_000_000 + 59999);
    hub.push({ notificationId: 'dup', data: {} });
    expect(got).toEqual(['dup']);
  });

  it('delivers pushes without an id every time', () => {
    const hub = new SilentPushHub();
    const got: any[] = [];
    hub.subscribe((e) => got.push(e));
    hub.push({ data: {} });
    hub.push({ data: {} });
    expect(got).toHaveLength(2);
  });

  it('an app error never reaches the SDK and unsubscribe stops delivery', () => {
    const hub = new SilentPushHub();
    const got: any[] = [];
    hub.subscribe(() => { throw new Error('app'); });
    const off = hub.subscribe((e) => got.push(e));
    expect(() => hub.push({ notificationId: 'x', data: {} })).not.toThrow();
    expect(got).toHaveLength(1);
    off();
    hub.push({ notificationId: 'y', data: {} });
    expect(got).toHaveLength(1);
  });
});

describe('isSilentNotification', () => {
  const n = (content: any, trigger: any) => ({ request: { content, trigger } });
  it('android data-only push is silent', () => {
    expect(isSilentNotification(n({}, { type: 'push', remoteMessage: {} }))).toBe(true);
  });
  it('android push with a notification block is not silent', () => {
    expect(isSilentNotification(n({}, { type: 'push', remoteMessage: { notification: { title: 't' } } }))).toBe(false);
  });
  it('ios content-available without alert is silent', () => {
    expect(isSilentNotification(n({}, { type: 'push', payload: { aps: { 'content-available': 1 } } }))).toBe(true);
    expect(isSilentNotification(n({}, { type: 'push', payload: { aps: { 'content-available': 1, alert: 'x' } } }))).toBe(false);
  });
  it('a title or body, or no trigger information, is never silent', () => {
    expect(isSilentNotification(n({ title: 't' }, { type: 'push', remoteMessage: {} }))).toBe(false);
    expect(isSilentNotification(n({ body: 'b' }, { type: 'push', remoteMessage: {} }))).toBe(false);
    expect(isSilentNotification(n({}, undefined))).toBe(false);
    expect(isSilentNotification(n({}, { type: 'push' }))).toBe(false);
    expect(isSilentNotification(undefined)).toBe(false);
  });
});
