import { afterEach, describe, expect, it, vi } from 'vitest';
import { subscribe, thisDevice, unsubscribe } from './device';

const KEY =
  'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM';
const bytes = (key: string) => Uint8Array.from(Buffer.from(key, 'base64url')).buffer;

function subscription(key = KEY, endpoint = 'https://fcm.googleapis.com/fcm/send/a1') {
  return {
    endpoint,
    options: { applicationServerKey: bytes(key) },
    toJSON: () => ({ endpoint, keys: { p256dh: 'p1', auth: 'a1' } }),
    unsubscribe: vi.fn(async () => true),
  };
}

type Sub = ReturnType<typeof subscription>;

function browser({
  permission = 'granted',
  answer = permission,
  sub = null,
  installed = sub !== null,
  subscribing = async () => subscription(),
}: {
  permission?: NotificationPermission;
  answer?: NotificationPermission;
  sub?: Sub | null;
  installed?: boolean;
  subscribing?: () => Promise<Sub>;
} = {}) {
  const pushManager = {
    getSubscription: vi.fn(async () => sub),
    subscribe: vi.fn(async (_options: object) => subscribing()),
  };
  const worker = { pushManager };
  const serviceWorker = {
    getRegistration: vi.fn(async (_url: string) => (installed ? worker : undefined)),
    register: vi.fn(async (_url: string, _options: object) => worker),
    ready: Promise.resolve(worker),
  };
  const Notification = { permission, requestPermission: vi.fn(async () => answer) };
  vi.stubGlobal('window', { PushManager: class {}, Notification });
  vi.stubGlobal('Notification', Notification);
  vi.stubGlobal('navigator', {
    serviceWorker,
    userAgent: 'Mozilla/5.0 (Linux; Android 15)',
    platform: 'Linux armv8l',
    maxTouchPoints: 5,
  });
  return { pushManager, serviceWorker, Notification };
}

afterEach(() => vi.unstubAllGlobals());

const MINE = { endpoint: 'https://fcm.googleapis.com/fcm/send/a1', p256dh: 'p1', auth: 'a1' };

describe('what this browser already receives', () => {
  it('nothing before it is asked for', async () => {
    browser({ permission: 'default' });
    expect(await thisDevice(KEY)).toEqual({ support: 'ready', device: null });
  });

  it('the alerts, once it has said yes', async () => {
    browser({ sub: subscription() });
    expect(await thisDevice(KEY)).toEqual({ support: 'ready', device: MINE });
  });

  it('nothing any more when the permission was taken back', async () => {
    browser({ permission: 'denied', sub: subscription() });
    expect(await thisDevice(KEY)).toEqual({ support: 'blocked', device: null });
  });

  it('nothing when the server has another key: it has to be turned on again', async () => {
    browser({ sub: subscription(KEY.replace('BNc', 'BNd')) });
    expect(await thisDevice(KEY)).toEqual({ support: 'ready', device: null });
  });

  it('an iPhone is told what to do first', async () => {
    vi.stubGlobal('window', {});
    vi.stubGlobal('navigator', { userAgent: 'iPhone', platform: 'iPhone', maxTouchPoints: 5 });
    expect(await thisDevice(KEY)).toEqual({ support: 'iphone', device: null });
    // An iPad says it is a Mac; a Mac has no touch screen.
    vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel', maxTouchPoints: 5 });
    expect((await thisDevice(KEY)).support).toBe('iphone');
    vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel', maxTouchPoints: 0 });
    expect((await thisDevice(KEY)).support).toBe('unsupported');
  });

  it('a browser that refuses to answer has nothing', async () => {
    const { serviceWorker } = browser();
    serviceWorker.getRegistration.mockRejectedValue(new Error('SecurityError'));
    expect(await thisDevice(KEY)).toEqual({ support: 'ready', device: null });
  });
});

describe('turning the alerts on', () => {
  it('asks, installs the small program, and gives the address of the browser', async () => {
    const { pushManager, serviceWorker } = browser({ permission: 'default', answer: 'granted' });
    expect(await subscribe(KEY)).toEqual(MINE);
    expect(serviceWorker.register).toHaveBeenCalledWith('/admin/sw.js', {
      scope: '/admin',
      updateViaCache: 'none',
    });
    expect(pushManager.subscribe).toHaveBeenCalledWith({
      userVisibleOnly: true,
      applicationServerKey: KEY,
    });
  });

  it('forgets an older address first: a browser keeps only one', async () => {
    const old = subscription(KEY, 'https://fcm.googleapis.com/fcm/send/old');
    browser({ sub: old });
    expect(await subscribe(KEY)).toEqual(MINE);
    expect(old.unsubscribe).toHaveBeenCalled();
  });

  it('says what stopped it', async () => {
    browser({ permission: 'default', answer: 'denied' });
    expect(await subscribe(KEY)).toBe('blocked');
    // The question was closed without an answer: it can be asked again.
    browser({ permission: 'default', answer: 'default' });
    expect(await subscribe(KEY)).toBe('failed');
    browser({
      subscribing: async () => {
        throw new Error('push service error');
      },
    });
    expect(await subscribe(KEY)).toBe('failed');
  });
});

describe('turning them off', () => {
  it('stops the browser itself, and says which address is over', async () => {
    const sub = subscription();
    browser({ sub });
    expect(await unsubscribe()).toBe(MINE.endpoint);
    expect(sub.unsubscribe).toHaveBeenCalled();
  });

  it('nothing to stop', async () => {
    browser({ installed: false });
    expect(await unsubscribe()).toBeNull();
  });
});
