import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { describeDb, testDb } from '@/test-utils/noidue-db';
import {
  admit,
  closeSession,
  proposedSecret,
  readSession,
  touchSession,
  verifyCode,
} from './session';
import { stepOf, totpAt } from './totp';

const EMAIL = 'porteur@example.com';
const NOW = new Date('2026-12-27T19:00:05Z');
const later = (minutes: number, from = NOW) => new Date(from.getTime() + minutes * 60_000);

beforeEach(() => {
  vi.stubEnv('NOIDUE_ADMIN_EMAILS', EMAIL);
  vi.stubEnv('NOIDUE_DATA_KEY', Buffer.alloc(32, 7).toString('base64'));
  vi.stubEnv('NOIDUE_ADMIN_TOTP_RESET', '');
});
afterEach(() => vi.unstubAllEnvs());

const code = (secret: string, at: Date, away = 0) => totpAt(secret, stepOf(at) + away);
const wrong = (secret: string, at: Date) => {
  const near = [-1, 0, 1].map((away) => code(secret, at, away));
  return ['000000', '111111', '222222', '333333'].find((c) => !near.includes(c))!;
};

/** First step done; returns the token of the session. */
async function firstStep(at = NOW): Promise<string> {
  const token = await admit(EMAIL, at);
  if (!token) throw new Error('refused');
  return token;
}

/** Both steps done, for the first time: the key is confirmed. */
async function enrolled(at = NOW): Promise<{ token: string; secret: string }> {
  const first = await firstStep(at);
  const secret = (await proposedSecret(first, at))!;
  const done = await verifyCode(first, code(secret, at), at);
  if (!done.ok) throw new Error(done.reason);
  return { token: done.token, secret };
}

describeDb('the first step', () => {
  it('leaves the session at the door: a code is still asked', async () => {
    const token = await firstStep();
    expect(await readSession(token, NOW)).toMatchObject({ email: EMAIL, step: 'setup' });
  });

  it('keeps only a fingerprint of the token', async () => {
    const token = await firstStep();
    const row = await testDb.adminSession.findFirstOrThrow();
    expect(token.length).toBeGreaterThanOrEqual(43);
    expect(JSON.stringify(row)).not.toContain(token);
  });

  it('waits 15 minutes for the code, no more', async () => {
    const token = await firstStep();
    expect(await readSession(token, later(14))).not.toBeNull();
    expect(await readSession(token, later(15))).toBeNull();
  });

  it('knows neither an empty nor an invented token', async () => {
    await firstStep();
    expect(await readSession('', NOW)).toBeNull();
    expect(await readSession('nothing', NOW)).toBeNull();
  });

  it('finds the account the person already has in the app, and creates it only once', async () => {
    const app = await testDb.user.create({ data: { email: EMAIL, firstName: 'Giulia' } });
    const token = await admit(' Porteur@Example.com ', NOW);
    expect(await readSession(token!, NOW)).toMatchObject({ userId: app.id });

    vi.stubEnv('NOIDUE_ADMIN_EMAILS', 'nuovo@example.com');
    const both = await Promise.all([
      admit('nuovo@example.com', NOW),
      admit('nuovo@example.com', NOW),
    ]);
    expect(both.every(Boolean)).toBe(true);
    expect(await testDb.user.count()).toBe(2);
  });

  it('refuses an address that is not in the list, and keeps nothing of it', async () => {
    expect(await admit('qualcuno@example.com', NOW)).toBeNull();
    expect(await testDb.user.count()).toBe(0);
    expect(await testDb.adminSession.count()).toBe(0);
  });

  it('refuses a suspended account, even in the list', async () => {
    await testDb.user.create({ data: { email: EMAIL, status: 'SUSPENDED' } });
    expect(await admit(EMAIL, NOW)).toBeNull();
    expect(await testDb.adminSession.count()).toBe(0);
  });
});

describeDb('the first code', () => {
  it('confirms the key, opens the administration and changes the token', async () => {
    const first = await firstStep();
    const secret = (await proposedSecret(first, NOW))!;
    const done = await verifyCode(first, code(secret, NOW), NOW);
    expect(done.ok).toBe(true);
    if (!done.ok) return;
    expect(done.token).not.toBe(first);
    expect(await readSession(first, NOW)).toBeNull();
    expect(await readSession(done.token, NOW)).toMatchObject({ step: 'in' });
    expect(await proposedSecret(done.token, NOW)).toBeNull();
  });

  it('keeps the key encrypted', async () => {
    const { secret } = await enrolled();
    const profile = await testDb.adminProfile.findFirstOrThrow();
    expect(profile.totpSecret).toBeTruthy();
    expect(profile.totpSecret).not.toContain(secret);
  });

  it('proposes the same key while the page is reloaded', async () => {
    const first = await firstStep();
    expect(await proposedSecret(first, NOW)).toBe(await proposedSecret(first, later(1)));
  });

  it('of two sessions that begin together, one key wins; the other asks for a code', async () => {
    const [a, b] = [await firstStep(), await firstStep()];
    const [keyA, keyB] = [(await proposedSecret(a, NOW))!, (await proposedSecret(b, NOW))!];
    expect(keyA).not.toBe(keyB);
    const results = await Promise.all([
      verifyCode(a, code(keyA, NOW), NOW),
      verifyCode(b, code(keyB, NOW), NOW),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const winner = results[0]!.ok ? keyA : keyB;
    const again = await firstStep(later(1));
    expect(await readSession(again, later(1))).toMatchObject({ step: 'code' });
    expect((await verifyCode(again, code(winner, later(1)), later(1))).ok).toBe(true);
  });

  it('ends the sessions opened before the key existed', async () => {
    const stolen = await firstStep();
    await enrolled();
    expect(await readSession(stolen, NOW)).toBeNull();
  });
});

describeDb('the code of the following times', () => {
  it('is asked again at each sign-in, and never shows a key', async () => {
    const { secret } = await enrolled();
    const t = later(60);
    const token = await firstStep(t);
    expect(await readSession(token, t)).toMatchObject({ step: 'code' });
    expect(await proposedSecret(token, t)).toBeNull();
    expect((await verifyCode(token, code(secret, t), t)).ok).toBe(true);
  });

  it('a code serves once, even to somebody who saw it typed', async () => {
    const { secret } = await enrolled();
    const t = later(60);
    const [a, b] = [await firstStep(t), await firstStep(t)];
    const results = await Promise.all([
      verifyCode(a, code(secret, t), t),
      verifyCode(b, code(secret, t), t),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    // Said for what it is: signed out and back in at once, the authenticator
    // app still shows the same one. Nor does the one just before it serve.
    expect(results).toContainEqual({ ok: false, reason: 'SPENT' });
    const c = await firstStep(t);
    expect(await verifyCode(c, code(secret, t, -1), t)).toEqual({ ok: false, reason: 'SPENT' });
    // The next one does.
    const soon = later(0.5, t);
    expect((await verifyCode(c, code(secret, soon), soon)).ok).toBe(true);
  });

  it('five wrong codes lock the door for a quarter of an hour, even to the right one', async () => {
    const { secret } = await enrolled();
    const t = later(60);
    const token = await firstStep(t);
    const results = await Promise.all(
      Array.from({ length: 20 }, () => verifyCode(token, wrong(secret, t), t)),
    );
    const reasons = results.map((r) => (r.ok ? 'OK' : r.reason));
    expect(reasons.filter((r) => r === 'WRONG')).toHaveLength(5);
    expect(reasons.filter((r) => r === 'LOCKED')).toHaveLength(15);
    expect(await verifyCode(token, code(secret, t), t)).toEqual({ ok: false, reason: 'LOCKED' });
    // A new first step does not give five more tries.
    const other = await firstStep(later(1, t));
    expect(await verifyCode(other, code(secret, later(1, t)), later(1, t))).toEqual({
      ok: false,
      reason: 'LOCKED',
    });
    const calm = later(15, t);
    const back = await firstStep(calm);
    expect((await verifyCode(back, code(secret, calm), calm)).ok).toBe(true);
  });

  it('a right code gives the five tries back', async () => {
    const { secret } = await enrolled();
    for (const hour of [1, 2]) {
      const t = later(hour * 5);
      const token = await firstStep(t);
      for (let i = 0; i < 4; i++) await verifyCode(token, wrong(secret, t), t);
      expect((await verifyCode(token, code(secret, t), t)).ok).toBe(true);
    }
  });

  it('means nothing without a session, or once inside', async () => {
    const { token, secret } = await enrolled();
    const t = later(2);
    expect(await verifyCode('nothing', code(secret, t), t)).toEqual({
      ok: false,
      reason: 'SIGNED_OUT',
    });
    expect(await verifyCode(token, code(secret, t), t)).toEqual({
      ok: false,
      reason: 'SIGNED_OUT',
    });
  });
});

describeDb('the open session', () => {
  it('closes after 30 minutes without a gesture', async () => {
    const { token } = await enrolled();
    expect(await readSession(token, later(29))).not.toBeNull();
    expect(await readSession(token, later(30))).toBeNull();
  });

  it('reading a page is not a gesture; touching the screen is', async () => {
    const { token } = await enrolled();
    await readSession(token, later(20));
    expect(await touchSession(token, later(20))).toBe(true);
    expect(await readSession(token, later(49))).not.toBeNull();
    expect(await readSession(token, later(50))).toBeNull();
    // Too late: a gesture does not bring a closed session back.
    expect(await touchSession(token, later(51))).toBe(false);
    expect(await readSession(token, later(51))).toBeNull();
  });

  it('closes after 12 hours, whatever the gestures', async () => {
    const { token } = await enrolled();
    for (let m = 20; m < 12 * 60; m += 20) await touchSession(token, later(m));
    expect(await readSession(token, later(12 * 60 - 1))).not.toBeNull();
    expect(await readSession(token, later(12 * 60))).toBeNull();
  });

  it('closes on sign-out, for the server too', async () => {
    const { token } = await enrolled();
    await closeSession(token);
    expect(await readSession(token, NOW)).toBeNull();
    expect(await testDb.adminSession.count()).toBe(0);
    await closeSession(token); // twice: nothing happens
  });

  it('closes when the address leaves the list', async () => {
    const { token } = await enrolled();
    vi.stubEnv('NOIDUE_ADMIN_EMAILS', 'someone@example.com');
    expect(await readSession(token, NOW)).toBeNull();
    expect(await touchSession(token, NOW)).toBe(false);
  });

  it('closes when the account is suspended, or signed out everywhere', async () => {
    const { token } = await enrolled();
    await testDb.user.updateMany({ data: { status: 'SUSPENDED' } });
    expect(await readSession(token, NOW)).toBeNull();
    await testDb.user.updateMany({ data: { status: 'ACTIVE' } });
    expect(await readSession(token, NOW)).not.toBeNull();
    await testDb.user.updateMany({ data: { tokenVersion: { increment: 1 } } });
    expect(await readSession(token, NOW)).toBeNull();
  });

  it('forgets the closed sessions of the person at the next sign-in', async () => {
    await firstStep();
    await firstStep(later(24 * 60));
    expect(await testDb.adminSession.count()).toBe(1);
  });
});

describeDb('a lost phone (NOIDUE_ADMIN_TOTP_RESET)', () => {
  it('the owner of the server voids the old key: a new one is proposed', async () => {
    const { token, secret } = await enrolled();
    const t = later(10);
    vi.stubEnv('NOIDUE_ADMIN_TOTP_RESET', later(5).toISOString());
    // Whoever holds the lost phone is out, and cannot choose the new key.
    expect(await readSession(token, t)).toBeNull();
    const first = await firstStep(t);
    expect(await readSession(first, t)).toMatchObject({ step: 'setup' });
    expect((await verifyCode(first, code(secret, t), t)).ok).toBe(false);
    const fresh = (await proposedSecret(first, t))!;
    expect(fresh).not.toBe(secret);
    expect((await verifyCode(first, code(fresh, t), t)).ok).toBe(true);
    // The new key is newer than the date: the setting can stay there.
    const again = await firstStep(later(11));
    expect(await readSession(again, later(11))).toMatchObject({ step: 'code' });
  });

  it('a date that cannot be read voids nothing', async () => {
    const { token } = await enrolled();
    vi.stubEnv('NOIDUE_ADMIN_TOTP_RESET', 'ieri');
    expect(await readSession(token, NOW)).toMatchObject({ step: 'in' });
  });

  it('a date in the future does not void the key again and again', async () => {
    vi.stubEnv('NOIDUE_ADMIN_TOTP_RESET', '2027-01-01');
    const { token } = await enrolled();
    expect(await readSession(token, NOW)).toMatchObject({ step: 'in' });
  });
});
