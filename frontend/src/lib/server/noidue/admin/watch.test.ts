import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

vi.mock('./alerts', () => ({ noteAlert: vi.fn(async () => undefined) }));
vi.mock('./counters', () => ({ bump: vi.fn(async () => undefined) }));
vi.mock('./heartbeat', () => ({ checkClocks: vi.fn(async () => undefined) }));

import { noteAlert } from './alerts';
import { bump } from './counters';
import { checkClocks } from './heartbeat';
import { deviceOf, routeOf, watched } from './watch';

afterEach(() => vi.clearAllMocks());

const req = (path: string, method = 'GET', headers: Record<string, string> = {}) =>
  new NextRequest(`https://test${path}`, { method, headers });
const answer = (status: number, error?: string) =>
  NextResponse.json(error ? { error } : { ok: true }, { status });
/** Everything noted after the answer has left. */
const noted = () => vi.waitFor(() => expect(noteAlert).toHaveBeenCalled());
const quiet = () => new Promise((r) => setTimeout(r, 20));

describe('routeOf: an address becomes a model, without any identifier', () => {
  it('names the dynamic parts, and hides what it does not know', () => {
    expect(
      routeOf('PATCH', '/api/couple/projects/cm1abc/steps/cm2def', {
        id: 'cm1abc',
        stepId: 'cm2def',
      }),
    ).toBe('PATCH /api/couple/projects/[id]/steps/[stepId]');
    expect(routeOf('GET', '/api/invite/giulia', { code: 'giulia' })).toBe('GET /api/invite/[code]');
    expect(routeOf('GET', '/api/invite/%47iulia', { code: 'Giulia' })).toBe(
      'GET /api/invite/[code]',
    );
    expect(routeOf('GET', '/api/couple/memories/cm9xyz', {})).toBe('GET /api/couple/memories/[id]');
    expect(routeOf('GET', '/api/invite/%E0%A4%A', {})).toBe('GET /api/invite/[id]');
    expect(routeOf('POST', '/api/couple/ti-penso', {})).toBe('POST /api/couple/ti-penso');
  });
});

describe('deviceOf: the header of the app, or nothing', () => {
  it('reads the system and the version, and refuses anything else', () => {
    const of = (v?: string) => deviceOf(new Headers(v === undefined ? {} : { 'x-noidue-app': v }));
    expect(of('android 15; 1.0.3')).toBe('Android 15 · v1.0.3');
    expect(of('ios 18.1.1; 1.0.3')).toBe('iOS 18.1.1 · v1.0.3');
    expect(of()).toBeUndefined();
    expect(of('android 15; Giulia')).toBeUndefined();
    expect(of('windows 11; 1.0.0')).toBeUndefined();
    expect(of('android 15; 1.0.0; ciao')).toBeUndefined();
  });
});

describe('watched', () => {
  it('a normal answer, or a refusal, is nobody’s business', async () => {
    for (const status of [200, 204, 400, 401, 403, 404, 409, 429]) {
      const res = await watched(req('/api/me'), async () =>
        status === 204 ? new NextResponse(null, { status }) : answer(status, 'X'),
      );
      expect(res.status).toBe(status);
    }
    await quiet();
    expect(noteAlert).not.toHaveBeenCalled();
    expect(bump).not.toHaveBeenCalled();
  });

  it('a 503 of the photos: counted, and noted with who met it', async () => {
    const res = await watched(
      req('/api/couple/memories/m1', 'DELETE', { 'x-noidue-app': 'android 15; 1.0.0' }),
      async (trace) => {
        trace.userId = 'u1';
        return answer(503, 'STORAGE_UNAVAILABLE');
      },
      Promise.resolve({ id: 'm1' }),
    );
    expect(await res.json()).toEqual({ error: 'STORAGE_UNAVAILABLE' }); // still readable
    await noted();
    expect(bump).toHaveBeenCalledExactlyOnceWith('error503');
    expect(noteAlert).toHaveBeenCalledExactlyOnceWith(
      'media',
      { route: 'DELETE /api/couple/memories/[id]', code: 'STORAGE_UNAVAILABLE' },
      { userId: 'u1', device: 'Android 15 · v1.0.0' },
    );
  });

  it('any other 503', async () => {
    await watched(req('/api/couple/today'), async () => answer(503, 'BUSY'));
    await noted();
    expect(noteAlert).toHaveBeenCalledWith(
      'unavailable',
      { route: 'GET /api/couple/today', code: 'BUSY' },
      {},
    );
  });

  it('a 503 whose body says something else than a code', async () => {
    await watched(req('/api/couple/today'), async () => answer(503, 'Giulia non può entrare'));
    await noted();
    expect(noteAlert).toHaveBeenCalledWith('unavailable', { route: 'GET /api/couple/today' }, {});
  });

  it('Google cannot be reached: nobody signs in', async () => {
    await watched(req('/api/mobile/auth/google', 'POST'), async () =>
      answer(503, 'PROVIDER_UNAVAILABLE'),
    );
    await noted();
    expect(noteAlert).toHaveBeenCalledWith('provider', { provider: 'google' }, {});
    expect(bump).toHaveBeenCalledWith('error503');
  });

  it('an error goes on its way; its class is kept, never its message', async () => {
    class PrismaClientKnownRequestError extends Error {
      override name = 'PrismaClientKnownRequestError';
      code = 'P2010';
    }
    const boom = new PrismaClientKnownRequestError('risposta di Giulia: «…»');
    await expect(
      watched(req('/api/couple/answers', 'POST'), async () => {
        throw boom;
      }),
    ).rejects.toBe(boom);
    await noted();
    expect(bump).toHaveBeenCalledExactlyOnceWith('error500');
    expect(noteAlert).toHaveBeenCalledExactlyOnceWith(
      'error',
      { route: 'POST /api/couple/answers', error: 'PrismaClientKnownRequestError', code: 'P2010' },
      {},
    );
    expect(JSON.stringify(vi.mocked(noteAlert).mock.calls)).not.toContain('Giulia');
  });

  it('the database does not answer: one alert, whatever the route', async () => {
    const down = Object.assign(new Error('no'), { name: 'PrismaClientInitializationError' });
    const busy = Object.assign(new Error('no'), { name: 'X', code: 'P2024' });
    for (const err of [down, busy])
      await watched(req('/api/couple/today'), async () => {
        throw err;
      }).catch(() => undefined);
    await vi.waitFor(() => expect(noteAlert).toHaveBeenCalledTimes(2));
    expect(vi.mocked(noteAlert).mock.calls.map((c) => [c[0], c[1]])).toEqual([
      ['database', {}],
      ['database', {}],
    ]);
  });

  it('something thrown that is not an error', async () => {
    await expect(
      watched(req('/api/me'), async () => {
        throw 'Giulia';
      }),
    ).rejects.toBe('Giulia');
    await noted();
    expect(noteAlert).toHaveBeenCalledWith('error', { route: 'GET /api/me' }, {});
  });

  it('the traffic of the app looks at the clocks, every five minutes at most', async () => {
    vi.useFakeTimers({ now: new Date('2027-01-01T10:00:00Z'), toFake: ['Date'] });
    const visit = () => watched(req('/api/me'), async () => answer(200));
    for (let i = 0; i < 5; i++) await visit();
    expect(checkClocks).toHaveBeenCalledTimes(1);
    vi.setSystemTime(new Date('2027-01-01T10:04:59Z'));
    await visit();
    expect(checkClocks).toHaveBeenCalledTimes(1);
    vi.setSystemTime(new Date('2027-01-01T10:05:01Z'));
    await visit();
    expect(checkClocks).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it('noting fails too: the person gets the same answer', async () => {
    vi.mocked(bump).mockRejectedValueOnce(new Error('db down'));
    const res = await watched(req('/api/couple/today'), async () => answer(503, 'BUSY'));
    expect(res.status).toBe(503);
    await noted(); // the counter failed, the alert did not
  });
});
