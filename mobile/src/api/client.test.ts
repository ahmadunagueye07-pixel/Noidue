import { describe, expect, it, vi } from 'vitest';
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
