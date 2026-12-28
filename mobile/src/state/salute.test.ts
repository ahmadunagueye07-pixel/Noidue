// The phone's side of the app's health, wired for real: storage, state of the
// app, fatal errors and the call to the server. Only the native modules are fakes.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => ({
  os: 'android',
  state: 'active',
  kept: new Map<string, string>(),
  listeners: [] as ((state: string) => void)[],
  write: null as null | (() => Promise<void>),
}));
vi.mock('react-native', () => ({
  Platform: {
    get OS() {
      return phone.os;
    },
  },
  AppState: {
    get currentState() {
      return phone.state;
    },
    addEventListener: (_event: string, listener: (state: string) => void) => {
      phone.listeners.push(listener);
      return { remove: () => undefined };
    },
  },
}));
vi.mock('expo-crypto', () => ({ randomUUID: () => crypto.randomUUID() }));
vi.mock('expo-device', () => ({ osVersion: '15', getUptimeAsync: async () => 1_000 }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { version: '1.0.0' } } }));
vi.mock('../lib/config', () => ({ API_URL: 'https://server.test/' }));
vi.mock('../lib/storage', () => ({
  prefs: {
    get: async (key: string, fallback: unknown) =>
      phone.kept.has(key) ? JSON.parse(phone.kept.get(key)!) : fallback,
    set: async (key: string, value: unknown) => {
      await phone.write?.();
      phone.kept.set(key, JSON.stringify(value));
    },
  },
}));

type Handler = (error: unknown, fatal?: boolean) => void;
const closed = vi.fn<Handler>();
let handler: Handler = closed;
const calls: { url: string; init: RequestInit }[] = [];
const bodies = () => calls.map((c) => JSON.parse(String(c.init.body)) as Record<string, unknown>);
const rest = () => new Promise((r) => setTimeout(r, 20));

/** A new process of the app, on the same phone. */
async function start() {
  vi.resetModules();
  phone.listeners.length = 0;
  handler = closed;
  const health = await import('./salute');
  health.watchHealth();
  return health;
}

beforeEach(() => {
  phone.os = 'android';
  phone.state = 'active';
  phone.kept.clear();
  phone.write = null;
  closed.mockReset();
  calls.length = 0;
  vi.stubGlobal('__DEV__', false);
  vi.stubGlobal('ErrorUtils', {
    getGlobalHandler: () => handler,
    setGlobalHandler: (h: Handler) => void (handler = h),
  });
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response('{"ok":true}', { status: 200 });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('watchHealth', () => {
  it('tells the server about this opening, and nothing about whose phone it is', async () => {
    await start();
    await rest();
    expect(calls.map((c) => c.url)).toEqual(['https://server.test/api/app/health']);
    expect(calls[0]!.init.headers).toEqual({
      accept: 'application/json',
      'content-type': 'application/json',
      'x-csrf-token': 'mobile',
      'x-noidue-app': 'android 15; 1.0.0',
    });
    expect(bodies()[0]).toEqual({
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      platform: 'android',
      sessions: 1,
      crashes: [],
    });
  });

  it('left, then opened again later: no crash', async () => {
    await start();
    phone.listeners.forEach((l) => l('background'));
    await rest();
    await start();
    await rest();
    expect(bodies().map((b) => [b.sessions, b.crashes])).toEqual([
      [1, []],
      [1, []],
    ]);
  });

  it('a fatal error: its name is written, then the app closes as it would have', async () => {
    const health = await start();
    health.salute?.at(['(tabs)', 'giochi']);
    await rest();
    const error = new TypeError('Giulia ha scritto…');
    handler(error, true);
    expect(closed).not.toHaveBeenCalled();
    await rest();
    expect(closed).toHaveBeenCalledExactlyOnceWith(error, true);
    expect(phone.kept.get('salute')).toContain('giochi.TypeError');
    await start();
    await rest();
    expect(bodies()[1]).toMatchObject({
      sessions: 1,
      crashes: [{ app: '1.0.0', os: '15', error: 'giochi.TypeError' }],
    });
    expect(JSON.stringify(calls)).not.toContain('Giulia');
  });

  it('a storage that hangs never holds a broken app open', async () => {
    await start();
    await rest();
    vi.useFakeTimers();
    phone.write = () => new Promise(() => undefined);
    handler(new Error('x'), true);
    await vi.advanceTimersByTimeAsync(900);
    expect(closed).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(closed).toHaveBeenCalledOnce();
  });

  it('an error that closes nothing goes its way at once, uncounted', async () => {
    await start();
    await rest();
    handler(new Error('x'), false);
    expect(closed).toHaveBeenCalledOnce();
    await rest();
    expect(phone.kept.get('salute')).not.toContain('Error');
  });

  it('nothing at all in development, nor in the web preview', async () => {
    vi.stubGlobal('__DEV__', true);
    expect((await start()).salute).toBeNull();
    vi.stubGlobal('__DEV__', false);
    phone.os = 'web';
    const web = await start();
    expect([web.salute, web.PHONE_LINE]).toEqual([null, undefined]);
    await rest();
    expect([calls, phone.listeners, handler, phone.kept.size]).toEqual([[], [], closed, 0]);
  });
});
