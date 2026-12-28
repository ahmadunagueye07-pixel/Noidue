import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, createApi, type TokenStorage } from './client';
import type { Tokens } from './types';

function memoryStorage(initial: Tokens | null): TokenStorage & { value: Tokens | null } {
  const s = {
    value: initial,
    get: async () => s.value,
    set: async (t: Tokens) => {
      s.value = t;
    },
    clear: vi.fn(async () => {
      s.value = null;
    }),
  };
  return s;
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const OLD = { accessToken: 'old', refreshToken: 'r1' };

/** The server never answers; only giving up (abort) ends the call. */
const never = () => new Promise<never>(() => undefined);

describe('createApi', () => {
  it('envoie Bearer + x-csrf-token et renvoie le JSON', async () => {
    const fetch = vi.fn(async () => json(200, { ok: 1 }));
    const api = createApi({ baseUrl: 'https://x', storage: memoryStorage(OLD), fetch });
    expect(await api.get('/api/couple')).toEqual({ ok: 1 });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://x/api/couple');
    const h = init.headers as Record<string, string>;
    expect(h.authorization).toBe('Bearer old');
    expect(h['x-csrf-token']).toBe('mobile');
  });

  it('says which version of the app is calling, when it knows', async () => {
    const line = async (app?: string) => {
      const fetch = vi.fn(async () => json(200, { ok: 1 }));
      const api = createApi({ baseUrl: 'https://x', storage: memoryStorage(OLD), fetch, app });
      await api.post('/api/couple/mood', {});
      const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
      return Object.entries(init.headers as Record<string, string>).filter(
        ([name]) => name === 'x-noidue-app',
      );
    };
    expect(await line('android 15; 1.0.0')).toEqual([['x-noidue-app', 'android 15; 1.0.0']]);
    expect(await line()).toEqual([]);
  });

  it('gives an image as it is, byte for byte, under the same session', async () => {
    const image = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0xff, 0x00, 0xc3, 0x28]);
    const storage = memoryStorage(OLD);
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/refresh')) return json(200, { accessToken: 'new', refreshToken: 'r2' });
      const auth = (init?.headers as Record<string, string>).authorization;
      return auth === 'Bearer new' ? new Response(image) : json(401, { error: 'UNAUTHORIZED' });
    });
    const api = createApi({ baseUrl: 'https://x', storage, fetch });
    expect(new Uint8Array(await api.bytes('/image'))).toEqual(image);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      'https://x/image',
      'https://x/api/mobile/auth/refresh',
      'https://x/image',
    ]);
  });

  it('an image that cannot be given says why', async () => {
    const api = createApi({
      baseUrl: 'https://x',
      storage: memoryStorage(OLD),
      fetch: async () => json(404, { error: 'NOT_FOUND' }),
    });
    await expect(api.bytes('/image')).rejects.toMatchObject({ code: 'NOT_FOUND', status: 404 });
  });

  it('DELETE peut porter un corps JSON (« Elimina il mio account »)', async () => {
    const fetch = vi.fn(async () => new Response(null, { status: 204 }));
    const api = createApi({ baseUrl: 'https://x', storage: memoryStorage(OLD), fetch });
    expect(await api.del('/api/me', { confirm: true })).toBeNull();
    const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.method).toBe('DELETE');
    expect(init.body).toBe('{"confirm":true}');
    expect((init.headers as Record<string, string>)['content-type']).toBe('application/json');
    await api.del('/api/me/push-token');
    const [, bare] = fetch.mock.calls[1] as unknown as [string, RequestInit];
    expect(bare.body).toBeUndefined();
  });

  it('sur 401 rafraîchit une fois puis rejoue la requête', async () => {
    const storage = memoryStorage(OLD);
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/refresh')) return json(200, { accessToken: 'new', refreshToken: 'r2' });
      const auth = (init?.headers as Record<string, string>).authorization;
      return auth === 'Bearer new' ? json(200, { ok: 2 }) : json(401, { error: 'UNAUTHORIZED' });
    });
    const api = createApi({ baseUrl: 'https://x', storage, fetch });
    expect(await api.get('/api/couple/today')).toEqual({ ok: 2 });
    expect(storage.value).toEqual({ accessToken: 'new', refreshToken: 'r2' });
    expect(fetch.mock.calls.filter(([u]) => String(u).endsWith('/refresh'))).toHaveLength(1);
  });

  it('deux 401 simultanés → un seul refresh', async () => {
    let refreshes = 0;
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/refresh')) {
        refreshes++;
        await new Promise((r) => setTimeout(r, 10));
        return json(200, { accessToken: 'new', refreshToken: 'r2' });
      }
      const auth = (init?.headers as Record<string, string>).authorization;
      return auth === 'Bearer new' ? json(200, {}) : json(401, { error: 'UNAUTHORIZED' });
    });
    const api = createApi({ baseUrl: 'https://x', storage: memoryStorage(OLD), fetch });
    await Promise.all([api.get('/a'), api.get('/b')]);
    expect(refreshes).toBe(1);
  });

  it('refresh refusé → storage.clear() et SESSION_EXPIRED', async () => {
    const storage = memoryStorage(OLD);
    const fetch = vi.fn(async () => json(401, { error: 'INVALID_REFRESH' }));
    const api = createApi({ baseUrl: 'https://x', storage, fetch });
    await expect(api.get('/a')).rejects.toMatchObject({ code: 'SESSION_EXPIRED', status: 401 });
    expect(storage.clear).toHaveBeenCalled();
  });

  it('an account erased since: said as such, until another one signs in', async () => {
    let known = false;
    const fetch = vi.fn(async (url: string) => {
      if (url.endsWith('/signin')) {
        known = true;
        return json(200, { ...OLD, user: { id: 'u2', firstName: 'Sara' } });
      }
      if (url.endsWith('/refresh'))
        return json(401, { error: known ? 'INVALID_REFRESH' : 'ACCOUNT_GONE' });
      return json(401, { error: 'Account not found' });
    });
    const api = createApi({ baseUrl: 'https://x', storage: memoryStorage(OLD), fetch });
    await expect(api.get('/a')).rejects.toMatchObject({ code: 'ACCOUNT_GONE', status: 401 });
    // The tokens are gone by then: a later call still knows why.
    await expect(api.del('/b')).rejects.toMatchObject({ code: 'ACCOUNT_GONE' });
    await api.signIn('/signin', {});
    await expect(api.get('/a')).rejects.toMatchObject({ code: 'SESSION_EXPIRED' });
  });

  it('refresh en erreur serveur → jetons gardés, erreur réessayable', async () => {
    const storage = memoryStorage(OLD);
    const fetch = vi.fn(async (url: string) =>
      url.endsWith('/refresh') ? json(503, {}) : json(401, { error: 'UNAUTHORIZED' }),
    );
    const api = createApi({ baseUrl: 'https://x', storage, fetch });
    await expect(api.get('/a')).rejects.toMatchObject({ code: 'SERVER', status: 503 });
    expect(storage.clear).not.toHaveBeenCalled();
    expect(storage.value).toEqual(OLD);
  });

  it('refresh 409 (verrou serveur) → on réessaie puis on rejoue', async () => {
    let refreshes = 0;
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/refresh'))
        return ++refreshes === 1
          ? json(409, { error: 'CONFLICT' })
          : json(200, { accessToken: 'new', refreshToken: 'r2' });
      const auth = (init?.headers as Record<string, string>).authorization;
      return auth === 'Bearer new' ? json(200, { ok: 3 }) : json(401, { error: 'UNAUTHORIZED' });
    });
    const storage = memoryStorage(OLD);
    const api = createApi({ baseUrl: 'https://x', storage, fetch });
    expect(await api.get('/a')).toEqual({ ok: 3 });
    expect(refreshes).toBe(2);
    expect(storage.clear).not.toHaveBeenCalled();
  });

  it('erreur réseau → OFFLINE ; erreur serveur → son code', async () => {
    const offline = createApi({
      baseUrl: 'https://x',
      storage: memoryStorage(OLD),
      fetch: vi.fn(async () => {
        throw new TypeError('Network request failed');
      }),
    });
    await expect(offline.post('/a', {})).rejects.toMatchObject({ code: 'OFFLINE', status: 0 });

    const conflict = createApi({
      baseUrl: 'https://x',
      storage: memoryStorage(OLD),
      fetch: vi.fn(async () => json(409, { error: 'ALREADY_SEALED' })),
    });
    const err = await conflict.post('/a', {}).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ code: 'ALREADY_SEALED', status: 409 });
  });

  it('sans session → pas d’Authorization, et un 401 ne tente pas de refresh', async () => {
    const fetch = vi.fn(async () => json(401, { error: 'UNAUTHORIZED' }));
    const api = createApi({ baseUrl: 'https://x', storage: memoryStorage(null), fetch });
    await expect(api.get('/a')).rejects.toMatchObject({ code: 'SESSION_EXPIRED' });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe('a lost answer never keeps a screen waiting', () => {
  afterEach(() => vi.useRealTimers());

  /** What a call gives after `ms`, or 'still waiting'. */
  async function after(ms: number, call: Promise<unknown>): Promise<unknown> {
    let got: unknown = 'still waiting';
    call.then(
      (v) => (got = v),
      (e: unknown) => (got = e),
    );
    await vi.advanceTimersByTimeAsync(ms);
    return got;
  }

  it('gives up reading after 10 s, and says so', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn((_url: string, _init?: RequestInit) => never());
    const api = createApi({ baseUrl: 'https://x', storage: memoryStorage(OLD), fetch });
    const call = api.get('/api/couple/games');
    expect(await after(9_900, call)).toBe('still waiting');
    expect(await after(200, call)).toMatchObject({ code: 'OFFLINE', status: 0, timedOut: true });
    // The connection is closed too, not left open behind.
    expect(fetch.mock.calls[0]![1]!.signal!.aborted).toBe(true);
  });

  it('gives up when the answer starts but never ends', async () => {
    vi.useFakeTimers();
    const half = { ok: true, status: 200, text: never } as unknown as Response;
    const api = createApi({
      baseUrl: 'https://x',
      storage: memoryStorage(OLD),
      fetch: async () => half,
    });
    expect(await after(10_100, api.get('/a'))).toMatchObject({ code: 'OFFLINE', timedOut: true });
  });

  it('gives up on an image that never ends too', async () => {
    vi.useFakeTimers();
    const half = { ok: true, status: 200, arrayBuffer: never } as unknown as Response;
    const api = createApi({
      baseUrl: 'https://x',
      storage: memoryStorage(OLD),
      fetch: async () => half,
    });
    expect(await after(60_100, api.bytes('/image', { timeoutMs: 60_000 }))).toMatchObject({
      code: 'OFFLINE',
      timedOut: true,
    });
  });

  it('leaves a write more time, and lets one call choose its own limit', async () => {
    vi.useFakeTimers();
    const api = createApi({ baseUrl: 'https://x', storage: memoryStorage(OLD), fetch: never });
    const write = api.post('/a', {});
    const short = api.post('/b', undefined, { timeoutMs: 4_000 });
    const long = api.get('/c', { timeoutMs: 60_000 });
    expect(await after(4_100, short)).toMatchObject({ code: 'OFFLINE', timedOut: true });
    expect(await after(15_000, write)).toBe('still waiting');
    expect(await after(1_000, write)).toMatchObject({ code: 'OFFLINE', timedOut: true });
    expect(await after(1_000, long)).toBe('still waiting');
    expect(await after(40_000, long)).toMatchObject({ code: 'OFFLINE', timedOut: true });
  });

  it('a lost refresh keeps the session, and the next call starts a new one', async () => {
    vi.useFakeTimers();
    const storage = memoryStorage(OLD);
    let refreshes = 0;
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/refresh'))
        return ++refreshes === 1 ? never() : json(200, { accessToken: 'new', refreshToken: 'r2' });
      const auth = (init?.headers as Record<string, string>).authorization;
      return auth === 'Bearer new' ? json(200, { ok: 4 }) : json(401, { error: 'UNAUTHORIZED' });
    });
    const api = createApi({ baseUrl: 'https://x', storage, fetch });
    expect(await after(20_100, api.get('/a'))).toMatchObject({ code: 'OFFLINE', timedOut: true });
    expect(storage.value).toEqual(OLD);
    expect(await after(0, api.get('/a'))).toEqual({ ok: 4 });
    expect(refreshes).toBe(2);
  });

  it('leaves no clock running once the answer is there', async () => {
    vi.useFakeTimers();
    const api = createApi({
      baseUrl: 'https://x',
      storage: memoryStorage(OLD),
      fetch: async () => json(200, { ok: 1 }),
    });
    expect(await api.get('/a')).toEqual({ ok: 1 });
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('changing account while a refresh is still on its way', () => {
  const OLD: Tokens = { accessToken: 'a-old', refreshToken: 'r-old' };
  const NEW = { accessToken: 'b-new', refreshToken: 'b-r', user: { id: 'b', firstName: 'B' } };

  function slowRefresh() {
    let current: Tokens | null = OLD;
    let answer = () => undefined as void;
    const waiting = new Promise<void>((r) => (answer = r));
    const api = createApi({
      baseUrl: 'http://x',
      storage: {
        get: async () => current,
        set: async (t) => void (current = t),
        clear: async () => void (current = null),
      },
      fetch: async (url) => {
        if (url.endsWith('/refresh')) {
          await waiting;
          return new Response(JSON.stringify({ accessToken: 'a-2', refreshToken: 'r-2' }));
        }
        if (url.endsWith('/sign-in')) return new Response(JSON.stringify(NEW));
        return new Response('{}', { status: 401 });
      },
    });
    return { api, answer, tokens: () => current };
  }

  it('signed out: the late refresh does not sign back in', async () => {
    const t = slowRefresh();
    const late = t.api.get('/api/couple').catch(() => undefined);
    await new Promise((r) => setTimeout(r, 5));
    await t.api.signOut();
    t.answer();
    await late;
    expect(t.tokens()).toBeNull();
  });

  it('someone else signed in: the late refresh does not take their place', async () => {
    const t = slowRefresh();
    const late = t.api.get('/api/couple').catch(() => undefined);
    await new Promise((r) => setTimeout(r, 5));
    await t.api.signOut();
    await t.api.signIn('/sign-in', {});
    t.answer();
    await late;
    expect(t.tokens()).toEqual({ accessToken: 'b-new', refreshToken: 'b-r' });
  });
});
