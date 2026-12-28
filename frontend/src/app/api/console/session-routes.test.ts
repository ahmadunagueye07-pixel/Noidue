import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { NextResponse } from 'next/server';
import { describeDb, testDb } from '@/test-utils/noidue-db';
import { fromBrowser, OWNER, signedInOwner } from '@/test-utils/noidue-console';
import { ADMIN_COOKIE, LANG_COOKIE, TRIP_COOKIE, VIEW_COOKIE } from '@/lib/admin/cookies';
import { admit, proposedSecret, readSession } from '@/lib/server/noidue/admin/session';
import { stepOf, totpAt } from '@/lib/server/noidue/admin/totp';
import { DELETE as signOut } from './session/route';
import { POST as touch } from './session/touch/route';
import { POST as testSignIn } from './session/test/route';
import { POST as verify } from './session/verify/route';
import { GET as googleStart } from './google/start/route';
import { GET as googleBack } from './google/callback/route';
import { POST as setView } from './view/route';

const CODE = 'PROVA-ADMIN-2026';
const finish = vi.hoisted(() => vi.fn());
vi.mock('@/lib/server/noidue/admin/google', async (real) => ({
  ...(await real<typeof import('@/lib/server/noidue/admin/google')>()),
  finishGoogle: finish,
}));

beforeEach(() => {
  vi.stubEnv('NOIDUE_ADMIN_EMAILS', OWNER);
  vi.stubEnv('NOIDUE_DATA_KEY', Buffer.alloc(32, 7).toString('base64'));
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('VERCEL_ENV', 'preview');
  vi.stubEnv('NOIDUE_ADMIN_TEST_CODE', CODE);
  vi.stubEnv('APP_URL', 'https://noidue.example');
});
afterEach(() => vi.unstubAllEnvs());

const cookieOf = (res: NextResponse, name = ADMIN_COOKIE) => res.cookies.get(name);
const errorOf = async (res: NextResponse) => ((await res.json()) as { error: string }).error;

describeDb('POST /api/console/session/test', () => {
  const enter = (code?: string, headers = {}) =>
    testSignIn(
      fromBrowser('POST', '/api/console/session/test', code === undefined ? {} : { code }, {
        headers: { 'x-forwarded-for': `10.0.0.${Math.floor(Math.random() * 250)}`, ...headers },
      }),
    );

  it('the right code opens the first step, in a cookie no script can read', async () => {
    const res = await enter('prova admin 2026');
    expect(res.status).toBe(200);
    expect(cookieOf(res)).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
    });
    expect(await readSession(cookieOf(res)!.value)).toMatchObject({ step: 'setup' });
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('a wrong code opens nothing, and creates nothing', async () => {
    for (const code of ['', 'PROVA-ADMIN-2027', undefined]) {
      const res = await enter(code);
      expect(res.status).toBe(403);
      expect(await errorOf(res)).toBe('WRONG_CODE');
      expect(cookieOf(res)).toBeUndefined();
    }
    expect(await testDb.user.count()).toBe(0);
  });

  it('ten wrong codes from one place, then a pause', async () => {
    const from = { 'x-forwarded-for': '203.0.113.9' };
    for (let i = 0; i < 10; i++) expect((await enter('sbagliato', from)).status).toBe(403);
    expect((await enter('sbagliato', from)).status).toBe(429);
    expect((await enter(CODE, from)).status).toBe(429);
  });

  it('does not exist on a production server', async () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    expect((await enter(CODE)).status).toBe(404);
  });

  it('does not exist without the key that protects the second step', async () => {
    vi.stubEnv('NOIDUE_DATA_KEY', '');
    expect((await enter(CODE)).status).toBe(404);
  });
});

describeDb('POST /api/console/session/verify', () => {
  const send = (token: string | undefined, code: unknown) =>
    verify(
      fromBrowser(
        'POST',
        '/api/console/session/verify',
        { code },
        token === undefined ? {} : { token },
      ),
    );

  it('the right code opens the administration, writes it down, and changes the cookie', async () => {
    const first = (await admit(OWNER))!;
    const secret = (await proposedSecret(first))!;
    const code = totpAt(secret, stepOf(new Date()));
    // Typed as the authenticator app shows it, with its space.
    const res = await send(first, `${code.slice(0, 3)} ${code.slice(3)}`);
    expect(res.status).toBe(200);
    const token = cookieOf(res)!.value;
    expect(token).not.toBe(first);
    expect(await readSession(token)).toMatchObject({ step: 'in', email: OWNER });
    expect(await readSession(first)).toBeNull();
    const actions = await testDb.adminAction.findMany();
    expect(actions.map((a) => a.action)).toEqual(['console.first_key']);
    expect(actions[0]).toMatchObject({ userAgent: 'Vitest' });
  });

  it('keeps the language of the page, for the page and for what is sent later', async () => {
    const enterIn = async (body: Record<string, string>) => {
      const first = (await admit(OWNER))!;
      const profile = await testDb.adminProfile.findFirst();
      const secret = await proposedSecret(first);
      const code = secret ? totpAt(secret, stepOf(new Date())) : 'unused';
      const res = await verify(
        fromBrowser('POST', '/api/console/session/verify', { code, ...body }, { token: first }),
      );
      return { res, before: profile?.lang };
    };
    const { res, before } = await enterIn({ lang: 'it' });
    expect([res.status, before]).toEqual([200, 'fr']);
    expect(res.cookies.get(LANG_COOKIE)?.value).toBe('it');
    expect((await testDb.adminProfile.findFirstOrThrow()).lang).toBe('it');
    expect((await enterIn({ lang: 'de' })).res.status).toBe(400);
  });

  it('a code that has served already is not called a wrong one', async () => {
    const first = (await admit(OWNER))!;
    const code = totpAt((await proposedSecret(first))!, stepOf(new Date()));
    expect((await send(first, code)).status).toBe(200);
    const again = await send((await admit(OWNER))!, code);
    expect([again.status, await errorOf(again)]).toEqual([403, 'SPENT_CODE']);
  });

  it('a wrong code, too many codes, no session: three different answers', async () => {
    const first = (await admit(OWNER))!;
    const wrong = await send(first, 'abcdef');
    expect([wrong.status, await errorOf(wrong)]).toEqual([403, 'WRONG_CODE']);
    for (let i = 0; i < 4; i++) await send(first, 'abcdef');
    const locked = await send(first, 'abcdef');
    expect([locked.status, await errorOf(locked)]).toEqual([429, 'LOCKED']);
    const nobody = await send(undefined, '123456');
    expect([nobody.status, await errorOf(nobody)]).toEqual([401, 'SIGNED_OUT']);
    expect((await send(first, 123456)).status).toBe(400);
  });
});

describeDb('writing from somewhere else', () => {
  it('is refused, with the session of the owner in the browser', async () => {
    const { token } = await signedInOwner();
    const tries: Record<string, string | null>[] = [
      { 'x-csrf-token': null },
      { 'sec-fetch-site': 'cross-site' },
      { 'sec-fetch-site': 'same-site' },
      { 'sec-fetch-site': null },
      { 'sec-fetch-site': null, origin: 'https://evil.example' },
      { 'sec-fetch-site': null, origin: 'null' },
    ];
    for (const headers of tries) {
      const req = () => fromBrowser('POST', '/api/console/session/touch', {}, { token, headers });
      expect((await touch(req())).status, JSON.stringify(headers)).toBe(403);
      const out = fromBrowser('DELETE', '/api/console/session', undefined, { token, headers });
      expect((await signOut(out)).status).toBe(403);
    }
    expect(await readSession(token)).not.toBeNull();
  });

  it('an older browser, which only says where it comes from, still works', async () => {
    const { token } = await signedInOwner();
    const headers = { 'sec-fetch-site': null, origin: 'https://noidue.example' };
    const res = await touch(
      fromBrowser('POST', '/api/console/session/touch', {}, { token, headers }),
    );
    expect(res.status).toBe(200);
  });
});

describeDb('staying and leaving', () => {
  it('a gesture keeps the session; without both steps there is nothing to keep', async () => {
    const { token } = await signedInOwner();
    await testDb.adminSession.updateMany({ data: { seenAt: new Date(Date.now() - 20 * 60_000) } });
    expect((await touch(fromBrowser('POST', '/x', {}, { token }))).status).toBe(200);
    const row = await testDb.adminSession.findFirstOrThrow();
    expect(Date.now() - row.seenAt.getTime()).toBeLessThan(60_000);

    const first = (await admit(OWNER))!;
    const res = await touch(fromBrowser('POST', '/x', {}, { token: first }));
    expect([res.status, await errorOf(res)]).toEqual([401, 'SIGNED_OUT']);
  });

  it('signing out ends the session here and on the server', async () => {
    const { token } = await signedInOwner();
    const res = await signOut(fromBrowser('DELETE', '/api/console/session', undefined, { token }));
    expect(res.status).toBe(200);
    expect(cookieOf(res)).toMatchObject({ value: '', maxAge: 0 });
    expect(await readSession(token)).toBeNull();
    // Already out: the same calm answer.
    const again = fromBrowser('DELETE', '/api/console/session', undefined, { token });
    expect((await signOut(again)).status).toBe(200);
  });
});

describeDb('by Google', () => {
  beforeEach(() => {
    vi.stubEnv('GOOGLE_CLIENT_ID', 'id');
    vi.stubEnv('GOOGLE_CLIENT_SECRET', 'secret');
  });
  const back = (query: string) =>
    googleBack(
      fromBrowser('GET', `/api/console/google/callback?${query}`, undefined, {
        headers: { 'sec-fetch-site': 'cross-site', 'x-csrf-token': null },
        cookies: { [TRIP_COOKIE]: 's.v.n' },
      }),
    );
  const where = (res: NextResponse) => {
    const url = new URL(res.headers.get('location')!);
    return url.pathname + url.search;
  };

  it('leaves with a cookie that only the way back receives', async () => {
    const res = await googleStart(fromBrowser('GET', '/api/console/google/start'));
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toContain('https://accounts.google.com/');
    expect(cookieOf(res, TRIP_COOKIE)).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/api/console/google',
    });
  });

  it('does not exist without its keys', async () => {
    vi.stubEnv('GOOGLE_CLIENT_SECRET', '');
    expect((await googleStart(fromBrowser('GET', '/api/console/google/start'))).status).toBe(404);
  });

  it('an address of the list goes on to the second step', async () => {
    finish.mockResolvedValueOnce({ ok: true, email: OWNER });
    const res = await back('code=abc&state=s');
    expect(finish).toHaveBeenLastCalledWith({ code: 'abc', state: 's', cookie: 's.v.n' });
    expect(where(res)).toBe('/admin/verification');
    expect(await readSession(cookieOf(res)!.value)).toMatchObject({ step: 'setup' });
    expect(cookieOf(res, TRIP_COOKIE)).toMatchObject({ value: '', maxAge: 0 });
  });

  it('any other address is refused, and no account is created', async () => {
    finish.mockResolvedValueOnce({ ok: true, email: 'qualcuno@example.com' });
    const res = await back('code=abc&state=s');
    expect(where(res)).toBe('/admin/connexion?motif=refus');
    expect(cookieOf(res)).toBeUndefined();
    expect(await testDb.user.count()).toBe(0);
  });

  it.each([
    ['REFUSED', 'refus'],
    ['RETRY', 'expire'],
    ['UNAVAILABLE', 'panne'],
  ])('%s leads back to the sign-in with its reason', async (reason, motif) => {
    finish.mockResolvedValueOnce({ ok: false, reason });
    expect(where(await back('code=abc&state=s'))).toBe(`/admin/connexion?motif=${motif}`);
  });

  it('« Annuler » at Google is not an error', async () => {
    finish.mockClear();
    expect(where(await back('error=access_denied&state=s'))).toBe('/admin/connexion');
    expect(finish).not.toHaveBeenCalled();
  });
});

describeDb('POST /api/console/view', () => {
  const set = (body: unknown, token?: string) =>
    setView(fromBrowser('POST', '/api/console/view', body, token ? { token } : {}));

  it('the language can be chosen before signing in', async () => {
    const res = await set({ lang: 'it' });
    expect(res.status).toBe(200);
    expect(cookieOf(res, LANG_COOKIE)).toMatchObject({ value: 'it' });
    expect(cookieOf(res, VIEW_COOKIE)).toBeUndefined();
  });

  it('once in, the language also follows the notifications and the e-mails', async () => {
    const { token } = await signedInOwner();
    await set({ lang: 'it' }, token);
    expect((await testDb.adminProfile.findFirstOrThrow()).lang).toBe('it');
  });

  it('remembers which view a test server shows', async () => {
    expect(cookieOf(await set({ stage: 'production' }), VIEW_COOKIE)).toMatchObject({
      value: 'production',
    });
  });

  it('refuses anything else', async () => {
    for (const body of [{}, { lang: 'en' }, { stage: 'x' }, [], 'it'])
      expect((await set(body)).status).toBe(400);
  });
});
